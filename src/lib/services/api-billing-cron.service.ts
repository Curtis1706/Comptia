import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/observability/logger";
import {
  API_GRACE_DAYS,
  addDays,
  computeEffectiveBillingState,
} from "@/lib/services/api-access.service";
import {
  getBeninBillingMonth,
  recomputeSnapshotForCompany,
} from "@/lib/services/api-usage.service";
import {
  sendApiQuotaAlertEmail,
  sendApiTrialReminderEmail,
} from "@/lib/email";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ApiBillingCronStats {
  scanned: number;
  trial_j2_sent: number;
  trial_j1_sent: number;
  moved_to_grace: number;
  moved_to_suspended: number;
  snapshots_recomputed: number;
  quota_alerts_sent: number;
}

async function resolveCompanyOwnerEmail(companyId: string): Promise<{
  email: string | null;
  companyName: string;
}> {
  const comp = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      name: true,
      email: true,
      users: {
        where: { is_active: true, role: { in: ["owner", "admin"] } },
        orderBy: { created_at: "asc" },
        take: 1,
        select: { email: true },
      },
    },
  });
  return {
    email: comp?.users[0]?.email || comp?.email || null,
    companyName: comp?.name || "Entreprise",
  };
}

/**
 * Execute les transitions essai -> grace -> suspension, les relances J-2 / J-1,
 * le recalcul des snapshots mensuels et les alertes quota 80% / 100%.
 */
export async function processApiBillingCron(
  now = new Date()
): Promise<ApiBillingCronStats> {
  const stats: ApiBillingCronStats = {
    scanned: 0,
    trial_j2_sent: 0,
    trial_j1_sent: 0,
    moved_to_grace: 0,
    moved_to_suspended: 0,
    snapshots_recomputed: 0,
    quota_alerts_sent: 0,
  };

  const billingMonth = getBeninBillingMonth(now);

  const subscriptions = await prisma.apiAccessSubscription.findMany({
    where: {
      access_status: "approved",
      company: { is_sandbox_tenant: false },
    },
  });

  stats.scanned = subscriptions.length;

  for (const sub of subscriptions) {
    try {
      const effective = computeEffectiveBillingState(sub, now);

      // 1. Transitions persistees et relances de cycle de vie
      if (sub.billing_status === "trialing" && sub.trial_ends_at) {
        const remainingMs = sub.trial_ends_at.getTime() - now.getTime();
        if (remainingMs > 0) {
          if (
            remainingMs <= DAY_MS &&
            sub.reminder_stage !== "trial_j1"
          ) {
            await prisma.apiAccessSubscription.update({
              where: { id: sub.id },
              data: { reminder_stage: "trial_j1" },
            });
            const rec = await resolveCompanyOwnerEmail(sub.company_id);
            if (rec.email) {
              void sendApiTrialReminderEmail({
                to: rec.email,
                companyName: rec.companyName,
                stage: "trial_j1",
                deadline: sub.trial_ends_at,
              }).catch(() => {});
            }
            stats.trial_j1_sent++;
          } else if (
            remainingMs <= 2 * DAY_MS &&
            remainingMs > DAY_MS &&
            sub.reminder_stage !== "trial_j2" &&
            sub.reminder_stage !== "trial_j1"
          ) {
            await prisma.apiAccessSubscription.update({
              where: { id: sub.id },
              data: { reminder_stage: "trial_j2" },
            });
            const rec = await resolveCompanyOwnerEmail(sub.company_id);
            if (rec.email) {
              void sendApiTrialReminderEmail({
                to: rec.email,
                companyName: rec.companyName,
                stage: "trial_j2",
                deadline: sub.trial_ends_at,
              }).catch(() => {});
            }
            stats.trial_j2_sent++;
          }
        }
      }

      if (effective.effectiveStatus === "grace" && sub.billing_status !== "grace") {
        const graceEndsAt =
          effective.graceEndsAt ?? addDays(now, API_GRACE_DAYS);
        await prisma.apiAccessSubscription.update({
          where: { id: sub.id },
          data: {
            billing_status: "grace",
            grace_ends_at: graceEndsAt,
            reminder_stage: "grace",
          },
        });
        const rec = await resolveCompanyOwnerEmail(sub.company_id);
        if (rec.email) {
          void sendApiTrialReminderEmail({
            to: rec.email,
            companyName: rec.companyName,
            stage: "grace",
            deadline: graceEndsAt,
          }).catch(() => {});
        }
        stats.moved_to_grace++;
      } else if (
        effective.effectiveStatus === "suspended" &&
        sub.billing_status !== "suspended"
      ) {
        await prisma.apiAccessSubscription.update({
          where: { id: sub.id },
          data: {
            billing_status: "suspended",
            grace_ends_at: effective.graceEndsAt ?? sub.grace_ends_at ?? now,
            reminder_stage: "suspended",
          },
        });
        const rec = await resolveCompanyOwnerEmail(sub.company_id);
        if (rec.email) {
          void sendApiTrialReminderEmail({
            to: rec.email,
            companyName: rec.companyName,
            stage: "suspended",
            deadline: null,
          }).catch(() => {});
        }
        stats.moved_to_suspended++;
      }

      // 2. Recalcul snapshot mensuel et alertes quota 80% / 100%
      if (sub.billing_status !== "not_started") {
        const snap = await recomputeSnapshotForCompany(
          sub.company_id,
          billingMonth
        );
        stats.snapshots_recomputed++;

        const quota = Math.max(0, sub.included_monthly_invoices);
        if (quota > 0) {
          const pct = (snap.certified_invoices / quota) * 100;
          const alreadyMonth = sub.last_quota_alert_month === billingMonth;
          const lastLevel = alreadyMonth ? sub.last_quota_alert_level ?? 0 : 0;

          if (pct >= 100 && lastLevel < 100) {
            await prisma.apiAccessSubscription.update({
              where: { id: sub.id },
              data: {
                last_quota_alert_month: billingMonth,
                last_quota_alert_level: 100,
              },
            });
            const rec = await resolveCompanyOwnerEmail(sub.company_id);
            if (rec.email) {
              void sendApiQuotaAlertEmail({
                to: rec.email,
                companyName: rec.companyName,
                level: 100,
                certifiedInvoices: snap.certified_invoices,
                includedQuota: quota,
                overageUnitFeeXof: Math.round(Number(sub.overage_unit_fee_xof)),
              }).catch(() => {});
            }
            stats.quota_alerts_sent++;
          } else if (pct >= 80 && pct < 100 && lastLevel < 80) {
            await prisma.apiAccessSubscription.update({
              where: { id: sub.id },
              data: {
                last_quota_alert_month: billingMonth,
                last_quota_alert_level: 80,
              },
            });
            const rec = await resolveCompanyOwnerEmail(sub.company_id);
            if (rec.email) {
              void sendApiQuotaAlertEmail({
                to: rec.email,
                companyName: rec.companyName,
                level: 80,
                certifiedInvoices: snap.certified_invoices,
                includedQuota: quota,
                overageUnitFeeXof: Math.round(Number(sub.overage_unit_fee_xof)),
              }).catch(() => {});
            }
            stats.quota_alerts_sent++;
          }
        }
      }
    } catch (err) {
      logger.warn("cron.api_billing_company_error", {
        company_id: sub.company_id,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return stats;
}
