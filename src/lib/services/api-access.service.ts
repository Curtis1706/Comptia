import type {
  ApiAccessStatus,
  ApiAccessSubscription,
  ApiBillingFrequency,
  ApiBillingMode,
  ApiBillingStatus,
  Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ApiV1ErrorCode } from "@/lib/api-v1-response";

export const DEFAULT_MONTHLY_FEE_XOF = 13000;
export const DEFAULT_ANNUAL_FEE_XOF = 130000;
export const DEFAULT_INCLUDED_MONTHLY_INVOICES = 5000;
export const DEFAULT_OVERAGE_UNIT_FEE_XOF = 3;
export const DEFAULT_SANDBOX_DAILY_LIMIT = 500;
export const API_TRIAL_DAYS = 7;
export const API_GRACE_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

type PrismaDb = Prisma.TransactionClient | typeof prisma;

export interface EffectiveBillingState {
  effectiveStatus: ApiBillingStatus;
  graceEndsAt: Date | null;
  isSuspended: boolean;
  daysRemaining: number | null;
}

export interface PaymentInstructionsData {
  mobile_number: string | null;
  holder_name: string | null;
  networks: string[];
  bank_details: string | null;
  instructions: string | null;
  is_configured: boolean;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date.getTime());
  next.setMonth(next.getMonth() + months);
  return next;
}

/**
 * Retourne toujours l'identifiant de l'entreprise reelle (jamais le tenant Sandbox).
 */
export async function resolveRealCompanyId(
  companyId: string,
  db: PrismaDb = prisma
): Promise<string> {
  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { id: true, is_sandbox_tenant: true, parent_company_id: true },
  });
  if (company?.is_sandbox_tenant && company.parent_company_id) {
    return company.parent_company_id;
  }
  return company?.id ?? companyId;
}

/**
 * Lit ou cree paresseusement la fiche ApiAccessSubscription d'une entreprise reelle.
 */
export async function getOrCreateApiSubscription(
  companyId: string,
  db: PrismaDb = prisma
): Promise<ApiAccessSubscription> {
  const realCompanyId = await resolveRealCompanyId(companyId, db);
  const existing = await db.apiAccessSubscription.findUnique({
    where: { company_id: realCompanyId },
  });
  if (existing) return existing;

  return db.apiAccessSubscription.upsert({
    where: { company_id: realCompanyId },
    create: {
      company_id: realCompanyId,
      access_status: "none",
      billing_status: "not_started",
      billing_mode: "direct",
      billing_frequency: "monthly",
      monthly_fee_xof: DEFAULT_MONTHLY_FEE_XOF,
      annual_fee_xof: DEFAULT_ANNUAL_FEE_XOF,
      included_monthly_invoices: DEFAULT_INCLUDED_MONTHLY_INVOICES,
      overage_unit_fee_xof: DEFAULT_OVERAGE_UNIT_FEE_XOF,
      sandbox_daily_limit: DEFAULT_SANDBOX_DAILY_LIMIT,
    },
    update: {},
  });
}

/**
 * Evalue l'etat de facturation reel a la volée selon les echeances
 * (sans dependre exclusivement de la frequence d'execution du cron).
 */
export function computeEffectiveBillingState(
  sub: Pick<
    ApiAccessSubscription,
    | "billing_status"
    | "trial_ends_at"
    | "grace_ends_at"
    | "current_period_end"
    | "monthly_fee_xof"
    | "annual_fee_xof"
  >,
  now = new Date()
): EffectiveBillingState {
  const nowMs = now.getTime();
  const isExempt = Number(sub.monthly_fee_xof) === 0 && Number(sub.annual_fee_xof) === 0;

  if (sub.billing_status === "suspended") {
    return {
      effectiveStatus: "suspended",
      graceEndsAt: sub.grace_ends_at,
      isSuspended: true,
      daysRemaining: 0,
    };
  }

  if (sub.billing_status === "not_started") {
    return {
      effectiveStatus: "not_started",
      graceEndsAt: null,
      isSuspended: false,
      daysRemaining: null,
    };
  }

  if (sub.billing_status === "payment_review") {
    return {
      effectiveStatus: "payment_review",
      graceEndsAt: null,
      isSuspended: false,
      daysRemaining: null,
    };
  }

  if (sub.billing_status === "trialing") {
    if (!sub.trial_ends_at) {
      return {
        effectiveStatus: "trialing",
        graceEndsAt: null,
        isSuspended: false,
        daysRemaining: API_TRIAL_DAYS,
      };
    }
    const trialEndMs = sub.trial_ends_at.getTime();
    if (nowMs <= trialEndMs) {
      return {
        effectiveStatus: "trialing",
        graceEndsAt: null,
        isSuspended: false,
        daysRemaining: Math.max(0, Math.ceil((trialEndMs - nowMs) / DAY_MS)),
      };
    }

    const graceEnd = sub.grace_ends_at ?? addDays(sub.trial_ends_at, API_TRIAL_DAYS ? API_GRACE_DAYS : 3);
    if (nowMs <= graceEnd.getTime()) {
      return {
        effectiveStatus: "grace",
        graceEndsAt: graceEnd,
        isSuspended: false,
        daysRemaining: Math.max(0, Math.ceil((graceEnd.getTime() - nowMs) / DAY_MS)),
      };
    }
    return {
      effectiveStatus: "suspended",
      graceEndsAt: graceEnd,
      isSuspended: true,
      daysRemaining: 0,
    };
  }

  if (sub.billing_status === "active") {
    if (isExempt || !sub.current_period_end) {
      return {
        effectiveStatus: "active",
        graceEndsAt: null,
        isSuspended: false,
        daysRemaining: sub.current_period_end
          ? Math.max(0, Math.ceil((sub.current_period_end.getTime() - nowMs) / DAY_MS))
          : null,
      };
    }

    const periodEndMs = sub.current_period_end.getTime();
    if (nowMs <= periodEndMs) {
      return {
        effectiveStatus: "active",
        graceEndsAt: null,
        isSuspended: false,
        daysRemaining: Math.max(0, Math.ceil((periodEndMs - nowMs) / DAY_MS)),
      };
    }

    const graceEnd = sub.grace_ends_at ?? addDays(sub.current_period_end, API_GRACE_DAYS);
    if (nowMs <= graceEnd.getTime()) {
      return {
        effectiveStatus: "grace",
        graceEndsAt: graceEnd,
        isSuspended: false,
        daysRemaining: Math.max(0, Math.ceil((graceEnd.getTime() - nowMs) / DAY_MS)),
      };
    }

    return {
      effectiveStatus: "suspended",
      graceEndsAt: graceEnd,
      isSuspended: true,
      daysRemaining: 0,
    };
  }

  // grace explicite
  const graceEnd = sub.grace_ends_at ?? addDays(now, API_GRACE_DAYS);
  if (nowMs <= graceEnd.getTime()) {
    return {
      effectiveStatus: "grace",
      graceEndsAt: graceEnd,
      isSuspended: false,
      daysRemaining: Math.max(0, Math.ceil((graceEnd.getTime() - nowMs) / DAY_MS)),
    };
  }

  return {
    effectiveStatus: "suspended",
    graceEndsAt: graceEnd,
    isSuspended: true,
    daysRemaining: 0,
  };
}

export type ProfileBillingInput = {
  id: string;
  name: string;
  branch_name: string | null;
  is_active: boolean;
  revoked_at: Date | null;
  revoked_reason: string | null;
  billing_status: ApiBillingStatus;
  trial_ends_at: Date | null;
  grace_ends_at: Date | null;
  current_period_end: Date | null;
  monthly_fee_xof: Prisma.Decimal | number;
  annual_fee_xof: Prisma.Decimal | number;
};

export function computeProfileBillingState(
  profile: ProfileBillingInput,
  now = new Date()
): EffectiveBillingState {
  if (profile.revoked_at || !profile.is_active) {
    return {
      effectiveStatus: "suspended",
      graceEndsAt: profile.grace_ends_at,
      isSuspended: true,
      daysRemaining: 0,
    };
  }
  return computeEffectiveBillingState(
    {
      billing_status: profile.billing_status,
      trial_ends_at: profile.trial_ends_at,
      grace_ends_at: profile.grace_ends_at,
      current_period_end: profile.current_period_end,
      monthly_fee_xof: profile.monthly_fee_xof as Prisma.Decimal,
      annual_fee_xof: profile.annual_fee_xof as Prisma.Decimal,
    },
    now
  );
}

export type ProfileProductionAccessCheck =
  | {
      allowed: true;
      profile: ProfileBillingInput & { owner_company_id: string; ifu: string };
      effective: EffectiveBillingState;
    }
  | {
      allowed: false;
      code: ApiV1ErrorCode;
      status: number;
      message: string;
    };

/**
 * Controle l'acces Production d'un etablissement ou d'une filiale specifique (FR-012).
 * Les routes de lecture/PDF sur factures certifiees restent accessibles sauf revocation ciblee.
 */
export async function assertProfileProductionAllowed(
  fiscalProfileId: string,
  options?: { isCertifiedInvoiceRead?: boolean }
): Promise<ProfileProductionAccessCheck> {
  const profile = await prisma.apiFiscalProfile.findUnique({
    where: { id: fiscalProfileId },
    select: {
      id: true,
      owner_company_id: true,
      name: true,
      branch_name: true,
      ifu: true,
      is_active: true,
      revoked_at: true,
      revoked_reason: true,
      billing_status: true,
      trial_ends_at: true,
      grace_ends_at: true,
      current_period_end: true,
      monthly_fee_xof: true,
      annual_fee_xof: true,
    },
  });

  if (!profile) {
    return {
      allowed: false,
      code: "API_PROFILE_REVOKED",
      status: 403,
      message: "Ce profil fiscal ou cette filiale n'existe plus ou a ete desactive.",
    };
  }

  if (profile.revoked_at || !profile.is_active) {
    return {
      allowed: false,
      code: "API_PROFILE_REVOKED",
      status: 403,
      message: profile.revoked_reason
        ? `Acces revoque pour ce profil/filiale : ${profile.revoked_reason}`
        : "Acces revoque pour ce profil ou cette filiale. Les autres filiales actives ne sont pas affectees.",
    };
  }

  const effective = computeProfileBillingState(profile);
  if (effective.isSuspended && !options?.isCertifiedInvoiceRead) {
    return {
      allowed: false,
      code: "API_PROFILE_SUSPENDED",
      status: 403,
      message: `L'acces API de "${profile.branch_name || profile.name}" est suspendu en attente de reglement. Deposez votre justificatif dans Parametres > Integrations.`,
    };
  }

  return {
    allowed: true,
    profile,
    effective,
  };
}

export type ProductionAccessCheck =
  | {
      allowed: true;
      subscription: ApiAccessSubscription;
      effective: EffectiveBillingState;
    }
  | {
      allowed: false;
      code: ApiV1ErrorCode;
      status: number;
      message: string;
    };

/**
 * Controle l'acces Production (cle live ou jeton partenaire live).
 * Aucun refus n'est lie au volume mensuel certifie.
 * Les routes de lecture des factures deja certifiees restent autorisees meme en suspension.
 */
export async function assertProductionAllowed(
  companyId: string,
  options?: { isCertifiedInvoiceRead?: boolean }
): Promise<ProductionAccessCheck> {
  const sub = await getOrCreateApiSubscription(companyId);

  if (sub.access_status !== "approved") {
    const messageByStatus: Record<ApiAccessStatus, string> = {
      none: "L'acces API Production n'est pas encore autorise pour cette entreprise. Demandez l'activation dans Parametres > Integrations.",
      pending:
        "Votre demande d'acces API Production est en cours de verification par l'equipe Ceilow.",
      rejected:
        "Votre demande d'acces API Production a ete refusee. Consultez Parametres > Integrations pour voir le motif.",
      revoked:
        "L'acces API Production de cette entreprise a ete revoque. Contactez le support Ceilow.",
      approved: "",
    };

    return {
      allowed: false,
      code: "API_PRODUCTION_NOT_APPROVED",
      status: 403,
      message: messageByStatus[sub.access_status],
    };
  }

  const effective = computeEffectiveBillingState(sub);

  if (effective.isSuspended && !options?.isCertifiedInvoiceRead) {
    return {
      allowed: false,
      code: "API_SUBSCRIPTION_SUSPENDED",
      status: 403,
      message:
        "L'acces API Production est suspendu en attente de reglement. Rendez-vous dans Parametres > Integrations pour soumettre votre preuve de paiement.",
    };
  }

  return {
    allowed: true,
    subscription: sub,
    effective,
  };
}

export type SandboxAccessCheck =
  | { allowed: true; dailyLimit: number }
  | { allowed: false; code: ApiV1ErrorCode; status: number; message: string };

/**
 * Verifie si le Sandbox d'une entreprise est bloque par le Super-Admin et retourne son plafond journalier.
 */
export async function assertSandboxAllowed(companyId: string): Promise<SandboxAccessCheck> {
  const realCompanyId = await resolveRealCompanyId(companyId);
  const sub = await prisma.apiAccessSubscription.findUnique({
    where: { company_id: realCompanyId },
    select: { sandbox_blocked_at: true, sandbox_daily_limit: true },
  });

  if (sub?.sandbox_blocked_at) {
    return {
      allowed: false,
      code: "API_SANDBOX_BLOCKED",
      status: 403,
      message:
        "L'acces Sandbox est temporairement bloque pour cette entreprise. Contactez le support Ceilow.",
    };
  }

  return {
    allowed: true,
    dailyLimit: sub?.sandbox_daily_limit ?? DEFAULT_SANDBOX_DAILY_LIMIT,
  };
}

export async function getSandboxDailyLimit(companyId: string): Promise<number> {
  const realCompanyId = await resolveRealCompanyId(companyId);
  const sub = await prisma.apiAccessSubscription.findUnique({
    where: { company_id: realCompanyId },
    select: { sandbox_daily_limit: true },
  });
  return sub?.sandbox_daily_limit ?? DEFAULT_SANDBOX_DAILY_LIMIT;
}

/**
 * Lit les coordonnees officielles de paiement API depuis SystemConfig (jamais en dur).
 */
export async function getPaymentInstructions(): Promise<PaymentInstructionsData> {
  const cfg = await prisma.systemConfig.findUnique({
    where: { id: "singleton" },
    select: {
      api_pay_mobile_number: true,
      api_pay_holder_name: true,
      api_pay_mobile_networks: true,
      api_pay_bank_details: true,
      api_pay_instructions: true,
    },
  });

  const mobileNumber = cfg?.api_pay_mobile_number?.trim() || null;
  const holderName = cfg?.api_pay_holder_name?.trim() || null;

  return {
    mobile_number: mobileNumber,
    holder_name: holderName,
    networks:
      cfg?.api_pay_mobile_networks && cfg.api_pay_mobile_networks.length > 0
        ? cfg.api_pay_mobile_networks
        : ["MTN MoMo", "Moov Money", "Celtiis Cash"],
    bank_details: cfg?.api_pay_bank_details?.trim() || null,
    instructions:
      cfg?.api_pay_instructions?.trim() ||
      "Effectuez le paiement vers le numero indique puis deposez la capture et la reference de transaction ci-dessous.",
    is_configured: Boolean(mobileNumber && holderName),
  };
}

export function getSubscriptionExpectedAmount(
  sub: Pick<ApiAccessSubscription, "monthly_fee_xof" | "annual_fee_xof">,
  frequency: ApiBillingFrequency
): { expectedAmountXof: number; monthsCovered: number } {
  if (frequency === "yearly") {
    return {
      expectedAmountXof: Math.round(Number(sub.annual_fee_xof)),
      monthsCovered: 12,
    };
  }
  return {
    expectedAmountXof: Math.round(Number(sub.monthly_fee_xof)),
    monthsCovered: 1,
  };
}

/**
 * Regle partenaire Option A (FR-021) + essai unique de 7 jours par IFU (FR-008/010)
 * lors de la creation de la premiere cle live d'une entreprise.
 */
export async function activateLiveAccessAndTrialTx(
  tx: Prisma.TransactionClient,
  params: {
    companyId: string;
    ifu: string;
    partnerAppId?: string | null;
    now?: Date;
  }
): Promise<ApiAccessSubscription> {
  const now = params.now ?? new Date();
  let sub = await getOrCreateApiSubscription(params.companyId, tx);

  const effectivePartnerId =
    params.partnerAppId ??
    (sub.billing_mode === "partner" ? sub.partner_app_id : null);

  // Cas 1 : Etablissement rattache a un partenaire Option A
  if (effectivePartnerId) {
    const partnerWindow = await findPartnerTrialWindowTx(tx, effectivePartnerId);

    // Si deja actif, en essai, en grace ou en attente de verif -> conserver l'etat
    if (
      sub.billing_status === "active" ||
      sub.billing_status === "trialing" ||
      sub.billing_status === "grace" ||
      sub.billing_status === "payment_review"
    ) {
      return sub;
    }

    if (!partnerWindow) {
      // Premiere activation Production du partenaire : ouvre la fenetre de 7 jours
      const trialEndsAt = addDays(now, API_TRIAL_DAYS);
      await ensureIfuRegistryTx(tx, {
        ifu: params.ifu,
        companyId: params.companyId,
        partnerAppId: effectivePartnerId,
        trialStartedAt: now,
        trialEndsAt,
      });

      sub = await tx.apiAccessSubscription.update({
        where: { id: sub.id },
        data: {
          billing_mode: "partner",
          partner_app_id: effectivePartnerId,
          billing_status: "trialing",
          trial_started_at: now,
          trial_ends_at: trialEndsAt,
          grace_ends_at: null,
          reminder_stage: null,
        },
      });
      return sub;
    }

    if (now.getTime() <= partnerWindow.trialEndsAt.getTime()) {
      // Dans la fenetre de 7 jours du partenaire : herite de la fin d'essai du partenaire
      await ensureIfuRegistryTx(tx, {
        ifu: params.ifu,
        companyId: params.companyId,
        partnerAppId: effectivePartnerId,
        trialStartedAt: partnerWindow.trialStartedAt,
        trialEndsAt: partnerWindow.trialEndsAt,
      });

      sub = await tx.apiAccessSubscription.update({
        where: { id: sub.id },
        data: {
          billing_mode: "partner",
          partner_app_id: effectivePartnerId,
          billing_status: "trialing",
          trial_started_at: partnerWindow.trialStartedAt,
          trial_ends_at: partnerWindow.trialEndsAt,
          grace_ends_at: null,
        },
      });
      return sub;
    }

    // Hors fenetre d'essai du partenaire : aucun nouvel essai, cle immediate, paiement a verifier
    sub = await tx.apiAccessSubscription.update({
      where: { id: sub.id },
      data: {
        billing_mode: "partner",
        partner_app_id: effectivePartnerId,
        billing_status: "payment_review",
        payment_review_since: now,
        grace_ends_at: null,
      },
    });
    return sub;
  }

  // Cas 2 : Entreprise directe (Option B)
  if (sub.billing_status !== "not_started") {
    return sub;
  }

  const existingIfuTrial = await tx.apiIfuTrialRegistry.findUnique({
    where: { ifu: params.ifu },
  });

  if (existingIfuTrial) {
    throw new ApiAccessTrialConflictError(
      "Cet IFU a deja beneficie de son essai gratuit de 7 jours. Deposez votre justificatif de paiement dans Parametres > Integrations pour activer l'API Production."
    );
  }

  const trialEndsAt = addDays(now, API_TRIAL_DAYS);
  await tx.apiIfuTrialRegistry.create({
    data: {
      ifu: params.ifu,
      first_company_id: params.companyId,
      partner_app_id: null,
      trial_started_at: now,
      trial_ends_at: trialEndsAt,
    },
  });

  return tx.apiAccessSubscription.update({
    where: { id: sub.id },
    data: {
      billing_status: "trialing",
      trial_started_at: now,
      trial_ends_at: trialEndsAt,
      grace_ends_at: null,
      reminder_stage: null,
    },
  });
}

/**
 * Provisionne l'acces API d'un etablissement cree/rattache par un partenaire verifie (Option A, FR-021).
 * Si le partenaire a deja un essai ouvert ou termine, le nouvel etablissement obtient la cle sans attente d'approbation.
 */
export async function provisionPartnerSubscriptionTx(
  tx: Prisma.TransactionClient,
  params: {
    companyId: string;
    ifu: string;
    partnerAppId: string;
    now?: Date;
  }
): Promise<ApiAccessSubscription> {
  const now = params.now ?? new Date();
  const partner = await tx.partnerApp.findUnique({
    where: { id: params.partnerAppId },
    select: {
      id: true,
      default_monthly_fee_xof: true,
      default_annual_fee_xof: true,
      default_included_invoices: true,
      default_overage_fee_xof: true,
    },
  });

  const existing = await tx.apiAccessSubscription.findUnique({
    where: { company_id: params.companyId },
  });

  const sub = existing
    ? await tx.apiAccessSubscription.update({
        where: { id: existing.id },
        data: {
          access_status: "approved",
          billing_mode: "partner",
          partner_app_id: params.partnerAppId,
          production_enabled_at: existing.production_enabled_at ?? now,
          decision_reason: null,
        },
      })
    : await tx.apiAccessSubscription.create({
        data: {
          company_id: params.companyId,
          access_status: "approved",
          billing_status: "not_started",
          billing_mode: "partner",
          partner_app_id: params.partnerAppId,
          production_enabled_at: now,
          monthly_fee_xof:
            partner?.default_monthly_fee_xof ?? DEFAULT_MONTHLY_FEE_XOF,
          annual_fee_xof:
            partner?.default_annual_fee_xof ?? DEFAULT_ANNUAL_FEE_XOF,
          included_monthly_invoices:
            partner?.default_included_invoices ?? DEFAULT_INCLUDED_MONTHLY_INVOICES,
          overage_unit_fee_xof:
            partner?.default_overage_fee_xof ?? DEFAULT_OVERAGE_UNIT_FEE_XOF,
          sandbox_daily_limit: DEFAULT_SANDBOX_DAILY_LIMIT,
        },
      });

  return activateLiveAccessAndTrialTx(tx, {
    companyId: params.companyId,
    ifu: params.ifu,
    partnerAppId: params.partnerAppId,
    now,
  });
}

async function findPartnerTrialWindowTx(
  tx: Prisma.TransactionClient,
  partnerAppId: string
): Promise<{ trialStartedAt: Date; trialEndsAt: Date } | null> {
  const earliestSub = await tx.apiAccessSubscription.findFirst({
    where: {
      partner_app_id: partnerAppId,
      trial_started_at: { not: null },
      trial_ends_at: { not: null },
    },
    orderBy: { trial_started_at: "asc" },
    select: { trial_started_at: true, trial_ends_at: true },
  });

  if (earliestSub?.trial_started_at && earliestSub.trial_ends_at) {
    return {
      trialStartedAt: earliestSub.trial_started_at,
      trialEndsAt: earliestSub.trial_ends_at,
    };
  }

  const registryEntry = await tx.apiIfuTrialRegistry.findFirst({
    where: { partner_app_id: partnerAppId },
    orderBy: { trial_started_at: "asc" },
    select: { trial_started_at: true, trial_ends_at: true },
  });

  if (registryEntry) {
    return {
      trialStartedAt: registryEntry.trial_started_at,
      trialEndsAt: registryEntry.trial_ends_at,
    };
  }

  return null;
}

async function ensureIfuRegistryTx(
  tx: Prisma.TransactionClient,
  params: {
    ifu: string;
    companyId: string;
    partnerAppId: string | null;
    trialStartedAt: Date;
    trialEndsAt: Date;
  }
): Promise<void> {
  if (!/^\d{13}$/.test(params.ifu)) return;
  const existing = await tx.apiIfuTrialRegistry.findUnique({
    where: { ifu: params.ifu },
  });
  if (existing) return;

  await tx.apiIfuTrialRegistry.create({
    data: {
      ifu: params.ifu,
      first_company_id: params.companyId,
      partner_app_id: params.partnerAppId,
      trial_started_at: params.trialStartedAt,
      trial_ends_at: params.trialEndsAt,
    },
  });
}

export class ApiAccessTrialConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiAccessTrialConflictError";
  }
}

export const API_ACCESS_STATUS_LABELS: Record<ApiAccessStatus, string> = {
  none: "Non active",
  pending: "En attente de validation",
  approved: "Autorisee",
  rejected: "Refusee",
  revoked: "Revoquee",
};

export const API_BILLING_STATUS_LABELS: Record<ApiBillingStatus, string> = {
  not_started: "Non demarre",
  trialing: "Essai gratuit (7 jours)",
  active: "Actif",
  grace: "Delai de grace (3 jours)",
  suspended: "Suspendu",
  payment_review: "Paiement a verifier",
};

export const API_BILLING_MODE_LABELS: Record<ApiBillingMode, string> = {
  direct: "Direct par etablissement",
  partner: "Centralise partenaire",
};
