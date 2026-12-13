import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/observability/logger";
import { sendSaasTrialReminderEmail } from "@/lib/email";
import { resolveEffectiveSubscription } from "@/lib/services/plan-entitlements.service";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SaasBillingCronStats {
  scanned: number;
  trial_j3_sent: number;
  trial_j1_sent: number;
  renewal_j3_sent: number;
  downgraded_to_gratuit: number;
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
 * Traite les relances J-3, J-1, renouvellement et la bascule automatique vers le Plan Gratuit
 * des essais de 14 jours ou abonnements SaaS arrives a echeance.
 */
export async function processSaasBillingCron(
  now = new Date()
): Promise<SaasBillingCronStats> {
  const stats: SaasBillingCronStats = {
    scanned: 0,
    trial_j3_sent: 0,
    trial_j1_sent: 0,
    renewal_j3_sent: 0,
    downgraded_to_gratuit: 0,
  };

  const subscriptions = await prisma.subscription.findMany({
    where: {
      plan: { not: "gratuit" },
      company: { is_sandbox_tenant: false },
    },
    include: {
      company: { select: { name: true } },
    },
  });

  stats.scanned = subscriptions.length;

  for (const sub of subscriptions) {
    try {
      const deadline =
        sub.status === "trialing" && sub.trial_ends_at
          ? sub.trial_ends_at
          : sub.current_period_end;
      const remainingMs = deadline.getTime() - now.getTime();

      if (remainingMs <= 0 || sub.status === "canceled") {
        const res = await resolveEffectiveSubscription(sub.company_id, now);
        if (res.downgradedNow) {
          stats.downgraded_to_gratuit++;
          if (!sub.trial_expired_notified_at) {
            const rec = await resolveCompanyOwnerEmail(sub.company_id);
            if (rec.email) {
              void sendSaasTrialReminderEmail({
                to: rec.email,
                companyName: rec.companyName,
                stage: "trial_j0_downgraded",
                deadline,
              }).catch(() => {});
            }
          }
        }
        continue;
      }

      if (sub.status === "trialing" && sub.trial_ends_at) {
        if (remainingMs <= DAY_MS && !sub.trial_reminder_j1_sent_at) {
          await prisma.subscription.update({
            where: { id: sub.id },
            data: { trial_reminder_j1_sent_at: now },
          });
          const rec = await resolveCompanyOwnerEmail(sub.company_id);
          if (rec.email) {
            void sendSaasTrialReminderEmail({
              to: rec.email,
              companyName: rec.companyName,
              stage: "trial_j1",
              deadline: sub.trial_ends_at,
            }).catch(() => {});
          }
          stats.trial_j1_sent++;
        } else if (
          remainingMs <= 3 * DAY_MS &&
          remainingMs > DAY_MS &&
          !sub.trial_reminder_j3_sent_at
        ) {
          await prisma.subscription.update({
            where: { id: sub.id },
            data: { trial_reminder_j3_sent_at: now },
          });
          const rec = await resolveCompanyOwnerEmail(sub.company_id);
          if (rec.email) {
            void sendSaasTrialReminderEmail({
              to: rec.email,
              companyName: rec.companyName,
              stage: "trial_j3",
              deadline: sub.trial_ends_at,
            }).catch(() => {});
          }
          stats.trial_j3_sent++;
        }
      } else if (
        (sub.status === "active" || sub.status === "past_due") &&
        remainingMs <= 3 * DAY_MS &&
        !sub.renewal_reminder_sent_at
      ) {
        await prisma.subscription.update({
          where: { id: sub.id },
          data: { renewal_reminder_sent_at: now },
        });
        const rec = await resolveCompanyOwnerEmail(sub.company_id);
        if (rec.email) {
          void sendSaasTrialReminderEmail({
            to: rec.email,
            companyName: rec.companyName,
            stage: "renewal_j3",
            deadline,
          }).catch(() => {});
        }
        stats.renewal_j3_sent++;
      }
    } catch (err) {
      logger.error("cron.saas_billing_item_failed", {
        subscription_id: sub.id,
        company_id: sub.company_id,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return stats;
}
