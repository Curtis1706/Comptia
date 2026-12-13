import type { ApiAccessSubscription } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/observability/logger";
import {
  computeEffectiveBillingState,
  computeProfileBillingState,
  getOrCreateApiSubscription,
  resolveRealCompanyId,
} from "@/lib/services/api-access.service";

const BENIN_OFFSET_MS = 60 * 60 * 1000; // UTC+1 (Africa/Porto-Novo)

/**
 * Retourne le mois calendaire courant au format YYYY-MM en heure du Benin (UTC+1).
 */
export function getBeninBillingMonth(date = new Date()): string {
  const benin = new Date(date.getTime() + BENIN_OFFSET_MS);
  const year = benin.getUTCFullYear();
  const month = String(benin.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/**
 * Retourne les bornes UTC exactes d'un mois YYYY-MM en heure du Benin (UTC+1).
 */
export function getBeninMonthBounds(billingMonth: string): {
  start: Date;
  end: Date;
} {
  const match = /^(\d{4})-(\d{2})$/.exec(billingMonth.trim());
  if (!match) {
    const fallback = getBeninBillingMonth();
    return getBeninMonthBounds(fallback);
  }
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const startUtcMs = Date.UTC(year, monthIndex, 1, 0, 0, 0) - BENIN_OFFSET_MS;
  const endUtcMs = Date.UTC(year, monthIndex + 1, 1, 0, 0, 0) - BENIN_OFFSET_MS;
  return {
    start: new Date(startUtcMs),
    end: new Date(endUtcMs),
  };
}

/**
 * Debut de la journee courante au Benin (UTC+1).
 */
export function getBeninDayStart(date = new Date()): Date {
  const benin = new Date(date.getTime() + BENIN_OFFSET_MS);
  const startMs =
    Date.UTC(benin.getUTCFullYear(), benin.getUTCMonth(), benin.getUTCDate(), 0, 0, 0) -
    BENIN_OFFSET_MS;
  return new Date(startMs);
}

/**
 * Compte les factures et avoirs certifiees e-MECeF via API en environnement live sur un mois donne.
 */
export async function countCertifiedApiInvoicesForMonth(
  companyId: string,
  billingMonth: string
): Promise<number> {
  const realCompanyId = await resolveRealCompanyId(companyId);
  const { start, end } = getBeninMonthBounds(billingMonth);

  return prisma.invoice.count({
    where: {
      company_id: realCompanyId,
      company: { is_sandbox_tenant: false },
      mecef_state: "confirmed",
      OR: [{ api_key_id: { not: null } }, { partner_app_id: { not: null } }],
      AND: [
        {
          OR: [
            { mecef_confirmed_at: { gte: start, lt: end } },
            {
              mecef_confirmed_at: null,
              updated_at: { gte: start, lt: end },
            },
          ],
        },
      ],
    },
  });
}

/**
 * Compte les factures creees aujourd'hui dans l'espace Sandbox d'une entreprise.
 */
export async function countSandboxInvoicesToday(
  sandboxCompanyId: string,
  now = new Date()
): Promise<number> {
  const dayStart = getBeninDayStart(now);
  return prisma.invoice.count({
    where: {
      company_id: sandboxCompanyId,
      created_at: { gte: dayStart },
    },
  });
}

export interface ComputedMonthlyCharges {
  certifiedInvoices: number;
  includedQuota: number;
  overageInvoices: number;
  baseFeeXof: number;
  overageFeeXof: number;
  totalDueXof: number;
  isBillable: boolean;
}

export function computeMonthlyCharges(
  sub: Pick<
    ApiAccessSubscription,
    | "access_status"
    | "billing_status"
    | "billing_frequency"
    | "monthly_fee_xof"
    | "annual_fee_xof"
    | "included_monthly_invoices"
    | "overage_unit_fee_xof"
    | "trial_ends_at"
    | "grace_ends_at"
    | "current_period_end"
  >,
  certifiedInvoices: number,
  now = new Date()
): ComputedMonthlyCharges {
  const includedQuota = Math.max(0, sub.included_monthly_invoices);
  const overageInvoices = Math.max(0, certifiedInvoices - includedQuota);
  const effective = computeEffectiveBillingState(sub, now);

  // Exclut les comptes en attente / non approuves / Sandbox seul / en periode d'essai
  const isBillable =
    sub.access_status === "approved" &&
    (effective.effectiveStatus === "active" ||
      effective.effectiveStatus === "grace" ||
      effective.effectiveStatus === "payment_review" ||
      effective.effectiveStatus === "suspended");

  const monthlyEquivalent =
    sub.billing_frequency === "yearly"
      ? Math.round(Number(sub.annual_fee_xof) / 12)
      : Math.round(Number(sub.monthly_fee_xof));

  const baseFeeXof = isBillable ? monthlyEquivalent : 0;
  const overageFeeXof = isBillable
    ? Math.round(overageInvoices * Number(sub.overage_unit_fee_xof))
    : 0;

  return {
    certifiedInvoices,
    includedQuota,
    overageInvoices,
    baseFeeXof,
    overageFeeXof,
    totalDueXof: baseFeeXof + overageFeeXof,
    isBillable,
  };
}

/**
 * Recalcule et persiste le snapshot mensuel exact d'une entreprise depuis la table Invoice.
 */
export async function recomputeSnapshotForCompany(
  companyId: string,
  billingMonth = getBeninBillingMonth()
) {
  const realCompanyId = await resolveRealCompanyId(companyId);
  const [sub, certifiedCount] = await Promise.all([
    getOrCreateApiSubscription(realCompanyId),
    countCertifiedApiInvoicesForMonth(realCompanyId, billingMonth),
  ]);

  const charges = computeMonthlyCharges(sub, certifiedCount);
  const now = new Date();

  return prisma.apiMonthlyUsageSnapshot.upsert({
    where: {
      company_id_billing_month: {
        company_id: realCompanyId,
        billing_month: billingMonth,
      },
    },
    create: {
      company_id: realCompanyId,
      billing_month: billingMonth,
      certified_invoices: charges.certifiedInvoices,
      included_quota: charges.includedQuota,
      overage_invoices: charges.overageInvoices,
      base_fee_xof: charges.baseFeeXof,
      overage_fee_xof: charges.overageFeeXof,
      total_due_xof: charges.totalDueXof,
      is_billable: charges.isBillable,
      recomputed_at: now,
    },
    update: {
      certified_invoices: charges.certifiedInvoices,
      included_quota: charges.includedQuota,
      overage_invoices: charges.overageInvoices,
      base_fee_xof: charges.baseFeeXof,
      overage_fee_xof: charges.overageFeeXof,
      total_due_xof: charges.totalDueXof,
      is_billable: charges.isBillable,
      recomputed_at: now,
    },
  });
}

/**
 * Incremente le snapshot lors de la confirmation DGI d'une facture live creee via API.
 * Ne jette jamais d'erreur pour ne pas perturber la certification e-MECeF.
 */
export async function recordCertifiedApiInvoice(
  companyId: string,
  confirmedAt = new Date()
): Promise<void> {
  try {
    const realCompanyId = await resolveRealCompanyId(companyId);
    const billingMonth = getBeninBillingMonth(confirmedAt);
    const sub = await getOrCreateApiSubscription(realCompanyId);

    const existing = await prisma.apiMonthlyUsageSnapshot.findUnique({
      where: {
        company_id_billing_month: {
          company_id: realCompanyId,
          billing_month: billingMonth,
        },
      },
    });

    if (!existing) {
      await recomputeSnapshotForCompany(realCompanyId, billingMonth);
      return;
    }

    const nextCertified = existing.certified_invoices + 1;
    const charges = computeMonthlyCharges(sub, nextCertified, confirmedAt);

    await prisma.apiMonthlyUsageSnapshot.update({
      where: { id: existing.id },
      data: {
        certified_invoices: nextCertified,
        included_quota: charges.includedQuota,
        overage_invoices: charges.overageInvoices,
        base_fee_xof: charges.baseFeeXof,
        overage_fee_xof: charges.overageFeeXof,
        total_due_xof: charges.totalDueXof,
        is_billable: charges.isBillable,
        recomputed_at: new Date(),
      },
    });
  } catch (err) {
    logger.warn("api_usage.record_certified_failed", {
      company_id: companyId,
      reason: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function getCurrentMonthUsage(
  companyId: string,
  sub?: ApiAccessSubscription
) {
  const realCompanyId = await resolveRealCompanyId(companyId);
  const billingMonth = getBeninBillingMonth();
  const resolvedSub = sub ?? (await getOrCreateApiSubscription(realCompanyId));

  const snapshot = await prisma.apiMonthlyUsageSnapshot.findUnique({
    where: {
      company_id_billing_month: {
        company_id: realCompanyId,
        billing_month: billingMonth,
      },
    },
  });

  if (snapshot) {
    return {
      billing_month: billingMonth,
      certified_invoices: snapshot.certified_invoices,
      included_quota: resolvedSub.included_monthly_invoices,
      overage_invoices: Math.max(
        0,
        snapshot.certified_invoices - resolvedSub.included_monthly_invoices
      ),
      estimated_total_due_xof: Number(snapshot.total_due_xof),
      overage_fee_xof: Number(snapshot.overage_fee_xof),
      base_fee_xof: Number(snapshot.base_fee_xof),
      is_billable: snapshot.is_billable,
    };
  }

  const certified = await countCertifiedApiInvoicesForMonth(
    realCompanyId,
    billingMonth
  );
  const charges = computeMonthlyCharges(resolvedSub, certified);

  return {
    billing_month: billingMonth,
    certified_invoices: charges.certifiedInvoices,
    included_quota: charges.includedQuota,
    overage_invoices: charges.overageInvoices,
    estimated_total_due_xof: charges.totalDueXof,
    overage_fee_xof: charges.overageFeeXof,
    base_fee_xof: charges.baseFeeXof,
    is_billable: charges.isBillable,
  };
}

/**
 * Incremente le compteur mensuel (UTC+1) propre a un profil fiscal / filiale lors de la certification DGI.
 * Ne jette jamais d'erreur bloquante.
 */
export async function recordProfileCertifiedInvoice(
  fiscalProfileId: string,
  ownerCompanyId: string,
  confirmedAt = new Date()
): Promise<void> {
  try {
    const profile = await prisma.apiFiscalProfile.findUnique({
      where: { id: fiscalProfileId },
      select: {
        id: true,
        billing_status: true,
        billing_frequency: true,
        monthly_fee_xof: true,
        annual_fee_xof: true,
        included_monthly_invoices: true,
        overage_unit_fee_xof: true,
        trial_ends_at: true,
        grace_ends_at: true,
        current_period_end: true,
      },
    });
    if (!profile) return;

    const billingMonth = getBeninBillingMonth(confirmedAt);
    const { start, end } = getBeninMonthBounds(billingMonth);

    const exactCount = await prisma.invoice.count({
      where: {
        fiscal_profile_id: fiscalProfileId,
        mecef_state: "confirmed",
        company: { is_sandbox_tenant: false },
        OR: [
          { mecef_confirmed_at: { gte: start, lt: end } },
          { mecef_confirmed_at: null, updated_at: { gte: start, lt: end } },
        ],
      },
    });

    const charges = computeMonthlyCharges(
      {
        access_status: "approved",
        billing_status: profile.billing_status,
        billing_frequency: profile.billing_frequency,
        monthly_fee_xof: profile.monthly_fee_xof,
        annual_fee_xof: profile.annual_fee_xof,
        included_monthly_invoices: profile.included_monthly_invoices,
        overage_unit_fee_xof: profile.overage_unit_fee_xof,
        trial_ends_at: profile.trial_ends_at,
        grace_ends_at: profile.grace_ends_at,
        current_period_end: profile.current_period_end,
      },
      exactCount,
      confirmedAt
    );

    await prisma.apiProfileMonthlyUsage.upsert({
      where: {
        fiscal_profile_id_billing_month: {
          fiscal_profile_id: fiscalProfileId,
          billing_month: billingMonth,
        },
      },
      create: {
        fiscal_profile_id: fiscalProfileId,
        owner_company_id: ownerCompanyId,
        billing_month: billingMonth,
        certified_invoices: charges.certifiedInvoices,
        included_quota: charges.includedQuota,
        overage_invoices: charges.overageInvoices,
        base_fee_xof: charges.baseFeeXof,
        overage_fee_xof: charges.overageFeeXof,
        total_due_xof: charges.totalDueXof,
        recomputed_at: new Date(),
      },
      update: {
        certified_invoices: charges.certifiedInvoices,
        included_quota: charges.includedQuota,
        overage_invoices: charges.overageInvoices,
        base_fee_xof: charges.baseFeeXof,
        overage_fee_xof: charges.overageFeeXof,
        total_due_xof: charges.totalDueXof,
        recomputed_at: new Date(),
      },
    });
  } catch (err) {
    logger.warn("api_usage.record_profile_certified_failed", {
      fiscal_profile_id: fiscalProfileId,
      reason: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function getApiUsageSummary(params: {
  ownerCompanyId: string;
  targetCompanyId: string;
  fiscalProfileId?: string | null;
  environment: "test" | "live";
}) {
  const billingMonth = getBeninBillingMonth();
  const [sub, sandboxCompany] = await Promise.all([
    getOrCreateApiSubscription(params.ownerCompanyId),
    params.environment === "test"
      ? Promise.resolve({ id: params.targetCompanyId })
      : prisma.company.findUnique({
          where: { parent_company_id: params.ownerCompanyId },
          select: { id: true },
        }),
  ]);

  const sandboxDailyUsed = sandboxCompany
    ? await countSandboxInvoicesToday(sandboxCompany.id)
    : 0;

  if (params.fiscalProfileId) {
    const [profile, profileSnap] = await Promise.all([
      prisma.apiFiscalProfile.findFirst({
        where: {
          id: params.fiscalProfileId,
          owner_company_id: params.ownerCompanyId,
        },
      }),
      prisma.apiProfileMonthlyUsage.findUnique({
        where: {
          fiscal_profile_id_billing_month: {
            fiscal_profile_id: params.fiscalProfileId,
            billing_month: billingMonth,
          },
        },
      }),
    ]);

    if (profile) {
      const eff = computeProfileBillingState(profile);
      const certified = profileSnap?.certified_invoices ?? 0;
      const quota = profile.included_monthly_invoices;
      const overage = Math.max(0, certified - quota);
      const overageUnit = Math.round(Number(profile.overage_unit_fee_xof));

      return {
        environment: params.environment,
        fiscal_profile: {
          id: profile.id,
          name: profile.name,
          branch_name: profile.branch_name,
          ifu: profile.ifu,
          profile_type: profile.profile_type,
          mecef_verified: Boolean(profile.mecef_verified_at),
          mecef_nim: profile.mecef_nim,
          mecef_token_source: profile.mecef_token_source,
        },
        access_status: sub.access_status,
        billing_status: eff.effectiveStatus,
        trial_ends_at: profile.trial_ends_at?.toISOString() ?? null,
        current_period_end: profile.current_period_end?.toISOString() ?? null,
        grace_ends_at: eff.graceEndsAt?.toISOString() ?? null,
        monthly: {
          billing_month: billingMonth,
          certified_invoices: certified,
          included_quota: quota,
          remaining_included: Math.max(0, quota - certified),
          overage_invoices: overage,
          overage_unit_fee_xof: overageUnit,
          estimated_overage_fee_xof: overage * overageUnit,
        },
        sandbox: {
          daily_invoices_used: sandboxDailyUsed,
          daily_invoices_limit: sub.sandbox_daily_limit,
        },
      };
    }
  }

  const [eff, monthUsage] = await Promise.all([
    Promise.resolve(computeEffectiveBillingState(sub)),
    getCurrentMonthUsage(params.ownerCompanyId, sub),
  ]);
  const overageUnit = Math.round(Number(sub.overage_unit_fee_xof));

  return {
    environment: params.environment,
    fiscal_profile: null,
    access_status: sub.access_status,
    billing_status: eff.effectiveStatus,
    trial_ends_at: sub.trial_ends_at?.toISOString() ?? null,
    current_period_end: sub.current_period_end?.toISOString() ?? null,
    grace_ends_at: eff.graceEndsAt?.toISOString() ?? null,
    monthly: {
      billing_month: billingMonth,
      certified_invoices: monthUsage.certified_invoices,
      included_quota: monthUsage.included_quota,
      remaining_included: Math.max(
        0,
        monthUsage.included_quota - monthUsage.certified_invoices
      ),
      overage_invoices: monthUsage.overage_invoices,
      overage_unit_fee_xof: overageUnit,
      estimated_overage_fee_xof: monthUsage.overage_fee_xof,
    },
    sandbox: {
      daily_invoices_used: sandboxDailyUsed,
      daily_invoices_limit: sub.sandbox_daily_limit,
    },
  };
}
