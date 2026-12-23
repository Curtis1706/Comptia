import { NextResponse } from "next/server";
import type { BillingFrequency, Subscription, SubscriptionPlan } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logAction } from "@/lib/audit";
import { logger } from "@/lib/observability/logger";
import {
  PLAN_CAPABILITIES,
  PRO_MODULE_LABELS,
  PRO_ONLY_MODULES,
  getPlanLabel,
  type PlanGatedModule,
  type QuotaMetric,
} from "@/constants/subscription-plans";

const BENIN_OFFSET_MS = 60 * 60 * 1000; // UTC+1 fixe (Benin)

export type ModuleAccessState = "full" | "read_only" | "locked";

export interface PlanLimitMetadata {
  metric: QuotaMetric | "module_access";
  module?: string;
  current_plan: SubscriptionPlan;
  used: number;
  limit: number | null;
  trial_eligible: boolean;
  upgrade_url: string;
  reset_at?: string;
}

export interface CompanyPlanCapabilities {
  company_id: string;
  company_ifu: string;
  is_sandbox_tenant: boolean;
  effective_plan: SubscriptionPlan;
  plan_label: string;
  status: string;
  billing_frequency: BillingFrequency;
  current_period_start: Date;
  current_period_end: Date;
  trial_ends_at: Date | null;
  trial_days_remaining: number | null;
  trial_eligible: boolean;
  amount_xof: number;
  is_custom_price: boolean;
  can_manage_billing: boolean;
  limits: {
    max_invoices_per_month: number | null;
    max_users: number | null;
    max_employees: number | null;
    max_ocr_per_month: number | null;
  };
  usage: {
    certified_invoices_this_month: number;
    collaborators: number;
    active_employees: number;
    ocr_scans_this_month: number;
    documents: number;
    storage_bytes: number;
  };
  modules: Record<
    PlanGatedModule | "invoicing",
    {
      access: ModuleAccessState;
      has_history?: boolean;
    }
  >;
  month_window: {
    start_utc: string;
    reset_utc: string;
  };
}

/**
 * Calcule la fenetre mensuelle calendaire exacte a l'heure du Benin (UTC+1).
 */
export function getBeninMonthWindow(now = new Date()): {
  startUtc: Date;
  endUtc: Date;
  label: string;
} {
  const beninClock = new Date(now.getTime() + BENIN_OFFSET_MS);
  const year = beninClock.getUTCFullYear();
  const month = beninClock.getUTCMonth();

  const startUtc = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0) - BENIN_OFFSET_MS);
  const endUtc = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0, 0) - BENIN_OFFSET_MS);
  const label = `${year}-${String(month + 1).padStart(2, "0")}`;

  return { startUtc, endUtc, label };
}

function resolveOverrideLimit(customVal: number | null | undefined, defaultVal: number | null): number | null {
  if (customVal === null || customVal === undefined) return defaultVal;
  if (customVal < 0) return null; // -1 = illimite
  return customVal;
}

export async function isSaasTrialEligibleByIfu(ifu: string | null | undefined): Promise<boolean> {
  const cleanIfu = (ifu || "").replace(/\s+/g, "").trim();
  if (!cleanIfu) return false;
  const existing = await prisma.saasIfuTrialRegistry.findUnique({
    where: { ifu: cleanIfu },
    select: { id: true },
  });
  return !existing;
}

/**
 * Resout l'abonnement SaaS effectif de l'entreprise.
 * Si un essai Pro de 14 jours ou un abonnement paye est arrive a echeance sans renouvellement valide,
 * bascule automatiquement et de facon atomique vers le Plan Gratuit sans aucune perte de donnees.
 */
export async function resolveEffectiveSubscription(
  companyId: string,
  now = new Date()
): Promise<{
  company: { id: string; name: string; ifu: string; is_sandbox_tenant: boolean };
  subscription: Subscription | null;
  downgradedNow: boolean;
}> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      name: true,
      ifu: true,
      is_sandbox_tenant: true,
      subscription: true,
    },
  });

  if (!company) {
    throw new Error("Entreprise introuvable");
  }

  let sub = company.subscription;
  let downgradedNow = false;

  if (sub && sub.plan !== "gratuit") {
    const trialExpired =
      sub.status === "trialing" &&
      sub.trial_ends_at !== null &&
      sub.trial_ends_at.getTime() <= now.getTime();

    const paidPeriodExpired =
      (sub.status === "active" || sub.status === "past_due") &&
      sub.current_period_end.getTime() <= now.getTime();

    const canceledExpired = sub.status === "canceled";

    if (trialExpired || paidPeriodExpired || canceledExpired) {
      const previousPlan = sub.plan;
      const previousStatus = sub.status;
      const nextPeriodEnd = new Date(now);
      nextPeriodEnd.setFullYear(nextPeriodEnd.getFullYear() + 10);

      sub = await prisma.subscription.update({
        where: { id: sub.id },
        data: {
          plan: "gratuit",
          status: "active",
          billing_frequency: "monthly",
          amount_xof: 0,
          is_custom_price: false,
          current_period_start: now,
          current_period_end: nextPeriodEnd,
          first_overdue_date: null,
          trial_expired_notified_at: sub.trial_expired_notified_at ?? now,
        },
      });
      downgradedNow = true;

      logger.info("subscription.auto_downgraded_to_gratuit", {
        company_id: companyId,
        previous_plan: previousPlan,
        previous_status: previousStatus,
        reason: trialExpired ? "trial_expired" : paidPeriodExpired ? "period_expired" : "canceled",
      });

      await logAction({
        company_id: companyId,
        actor_type: "system",
        action: "UPDATE",
        resource: "Subscription",
        resource_id: sub.id,
        old_data: { plan: previousPlan, status: previousStatus },
        new_data: { plan: "gratuit", status: "active" },
      });
    }
  }

  return {
    company: {
      id: company.id,
      name: company.name,
      ifu: company.ifu,
      is_sandbox_tenant: company.is_sandbox_tenant,
    },
    subscription: sub,
    downgradedNow,
  };
}

/**
 * Retourne l'etat complet du forfait, les compteurs reels du mois UTC+1 et l'acces aux modules.
 */
export async function getCompanyPlanCapabilities(
  companyId: string,
  userRole?: string
): Promise<CompanyPlanCapabilities> {
  const now = new Date();
  const { startUtc, endUtc } = getBeninMonthWindow(now);
  const { company, subscription } = await resolveEffectiveSubscription(companyId, now);

  const effectivePlan: SubscriptionPlan = company.is_sandbox_tenant
    ? "entreprise"
    : subscription?.plan ?? "gratuit";

  const status = subscription?.status ?? "active";
  const baseDef = PLAN_CAPABILITIES[effectivePlan];

  const limits = {
    max_invoices_per_month: resolveOverrideLimit(
      subscription?.custom_max_invoices_per_month,
      baseDef.maxInvoicesPerMonth
    ),
    max_users: resolveOverrideLimit(subscription?.custom_max_users, baseDef.maxUsers),
    max_employees: resolveOverrideLimit(subscription?.custom_max_employees, baseDef.maxEmployees),
    max_ocr_per_month: resolveOverrideLimit(
      subscription?.custom_max_ocr_per_month,
      baseDef.maxOcrPerMonth
    ),
  };

  const [
    certifiedInvoicesThisMonth,
    collaborators,
    activeEmployees,
    docOcrThisMonth,
    bankOcrThisMonth,
    totalDocuments,
    storageAgg,
    trialEligible,
    hasPayrollHistory,
    hasEmployeeHistory,
    hasBankStmtHistory,
    hasBankTxHistory,
    hasVatHistory,
    hasAccountingHistory,
  ] = await Promise.all([
    prisma.invoice.count({
      where: {
        company_id: companyId,
        mecef_state: "confirmed",
        type: { not: "quote" },
        api_key_id: null,
        partner_app_id: null,
        fiscal_profile_id: null,
        OR: [
          { mecef_confirmed_at: { gte: startUtc, lt: endUtc } },
          { mecef_confirmed_at: null, issue_date: { gte: startUtc, lt: endUtc } },
        ],
      },
    }),
    prisma.user.count({
      where: { company_id: companyId, is_active: true },
    }),
    prisma.employee.count({
      where: { company_id: companyId, status: "active" },
    }),
    prisma.document.count({
      where: {
        company_id: companyId,
        ocr_triggered_at: { gte: startUtc, lt: endUtc },
      },
    }),
    prisma.auditLog.count({
      where: {
        company_id: companyId,
        resource: "BankOcrScan",
        created_at: { gte: startUtc, lt: endUtc },
      },
    }),
    prisma.document.count({ where: { company_id: companyId } }),
    prisma.document.aggregate({
      where: { company_id: companyId },
      _sum: { file_size: true },
    }),
    effectivePlan === "gratuit" ? isSaasTrialEligibleByIfu(company.ifu) : Promise.resolve(false),
    prisma.payroll.findFirst({ where: { company_id: companyId }, select: { id: true } }),
    prisma.employee.findFirst({ where: { company_id: companyId }, select: { id: true } }),
    prisma.bankStatement.findFirst({ where: { company_id: companyId }, select: { id: true } }),
    prisma.bankTransaction.findFirst({ where: { statement: { company_id: companyId } }, select: { id: true } }),
    prisma.vatDeclaration.findFirst({ where: { company_id: companyId }, select: { id: true } }),
    prisma.journalEntry.findFirst({ where: { company_id: companyId }, select: { id: true } }),
  ]);

  const isProOrAbove = effectivePlan !== "gratuit";
  const historyMap: Record<PlanGatedModule, boolean> = {
    payroll: Boolean(hasPayrollHistory || hasEmployeeHistory),
    bank_reconciliation: Boolean(hasBankStmtHistory || hasBankTxHistory),
    vat_declarations: Boolean(hasVatHistory),
    accounting_entries: Boolean(hasAccountingHistory),
    reporting: Boolean(hasAccountingHistory),
  };

  const modules = {
    invoicing: { access: "full" as ModuleAccessState },
  } as CompanyPlanCapabilities["modules"];

  for (const mod of PRO_ONLY_MODULES) {
    const hasHistory = historyMap[mod];
    modules[mod] = {
      access: isProOrAbove ? "full" : hasHistory ? "read_only" : "locked",
      has_history: hasHistory,
    };
  }

  let trialDaysRemaining: number | null = null;
  if (status === "trialing" && subscription?.trial_ends_at) {
    const diffMs = subscription.trial_ends_at.getTime() - now.getTime();
    trialDaysRemaining = Math.max(0, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
  }

  const periodEnd =
    subscription?.current_period_end ?? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  return {
    company_id: companyId,
    company_ifu: company.ifu,
    is_sandbox_tenant: company.is_sandbox_tenant,
    effective_plan: effectivePlan,
    plan_label: getPlanLabel(effectivePlan),
    status,
    billing_frequency: subscription?.billing_frequency ?? "monthly",
    current_period_start: subscription?.current_period_start ?? now,
    current_period_end: periodEnd,
    trial_ends_at: subscription?.trial_ends_at ?? null,
    trial_days_remaining: trialDaysRemaining,
    trial_eligible: trialEligible,
    amount_xof: Math.round(Number(subscription?.amount_xof ?? baseDef.monthlyPriceXof)),
    is_custom_price: Boolean(subscription?.is_custom_price),
    can_manage_billing: userRole === "owner" || userRole === "admin",
    limits,
    usage: {
      certified_invoices_this_month: certifiedInvoicesThisMonth,
      collaborators,
      active_employees: activeEmployees,
      ocr_scans_this_month: docOcrThisMonth + bankOcrThisMonth,
      documents: totalDocuments,
      storage_bytes: Number(storageAgg._sum.file_size ?? 0),
    },
    modules,
    month_window: {
      start_utc: startUtc.toISOString(),
      reset_utc: endUtc.toISOString(),
    },
  };
}

export function buildPlanLimitErrorResponse(params: {
  code: "PLAN_LIMIT_REACHED" | "PLAN_MODULE_LOCKED";
  error: string;
  plan_limit: PlanLimitMetadata;
}): NextResponse {
  return NextResponse.json(
    {
      success: false,
      data: null,
      code: params.code,
      error: params.error,
      plan_limit: params.plan_limit,
    },
    { status: 403 }
  );
}

export type PlanCheckResult =
  | { ok: true; capabilities: CompanyPlanCapabilities; response?: undefined }
  | { ok: false; capabilities: CompanyPlanCapabilities; response: NextResponse };

/**
 * Verifie si un quota chiffre du forfait actif autorise une nouvelle operation.
 */
export async function assertPlanQuotaAvailable(
  companyId: string,
  metric: QuotaMetric,
  options?: { userId?: string; userRole?: string; increment?: number; module?: string }
): Promise<PlanCheckResult> {
  const cap = await getCompanyPlanCapabilities(companyId, options?.userRole);
  if (cap.is_sandbox_tenant) {
    return { ok: true, capabilities: cap };
  }

  const inc = Math.max(1, options?.increment ?? 1);
  let used = 0;
  let limit: number | null = null;
  let errorMsg = "";

  if (metric === "certified_invoices_per_month") {
    used = cap.usage.certified_invoices_this_month;
    limit = cap.limits.max_invoices_per_month;
    errorMsg = `Limite du ${cap.plan_label} atteinte : ${used}/${limit} factures certifiees DGI ce mois-ci. Passez au Plan Pro pour continuer a certifier vos factures sans limite (vos factures deja emises restent consultables et vos devis restent possibles).`;
  } else if (metric === "active_users") {
    used = cap.usage.collaborators;
    limit = cap.limits.max_users;
    errorMsg = `Limite du ${cap.plan_label} atteinte : ${used}/${limit} utilisateur(s) actif(s). Passez au forfait superieur pour inviter d'autres collaborateurs.`;
  } else if (metric === "active_employees") {
    used = cap.usage.active_employees;
    limit = cap.limits.max_employees;
    errorMsg =
      limit === 0
        ? `La gestion des salaries et de la paie est disponible a partir du Plan Pro.`
        : `Limite du ${cap.plan_label} atteinte : ${used}/${limit} salaries actifs. Passez a la formule Entreprise pour gerer davantage de salaries.`;
  } else if (metric === "ocr_scans_per_month") {
    used = cap.usage.ocr_scans_this_month;
    limit = cap.limits.max_ocr_per_month;
    errorMsg = `Limite du ${cap.plan_label} atteinte : ${used}/${limit} scans OCR utilises ce mois-ci. Vous pouvez toujours archiver vos pieces manuellement sans OCR, ou passer au forfait superieur.`;
  }

  if (limit !== null && used + inc > limit) {
    logger.warn("plan.quota_limit_blocked", {
      company_id: companyId,
      user_id: options?.userId ?? null,
      plan: cap.effective_plan,
      metric,
      used,
      limit,
    });

    await logAction({
      company_id: companyId,
      user_id: options?.userId ?? null,
      action: "VALIDATE",
      resource: "PlanQuotaBlock",
      resource_id: `${cap.effective_plan}:${metric}`,
      details: { metric, used, limit, plan: cap.effective_plan },
    });

    return {
      ok: false,
      capabilities: cap,
      response: buildPlanLimitErrorResponse({
        code: "PLAN_LIMIT_REACHED",
        error: errorMsg,
        plan_limit: {
          metric,
          module: options?.module,
          current_plan: cap.effective_plan,
          used,
          limit,
          trial_eligible: cap.trial_eligible,
          upgrade_url: "/parametres?tab=billing",
          reset_at:
            metric === "certified_invoices_per_month" || metric === "ocr_scans_this_month"
              ? cap.month_window.reset_utc
              : undefined,
        },
      }),
    };
  }

  return { ok: true, capabilities: cap };
}

/**
 * Verifie si le forfait autorise les operations d'ecriture/validation sur un module Pro.
 * Les routes GET et exports PDF/Excel restent ouvertes pour l'historique (Q1 Option A).
 */
export async function assertPlanModuleWriteAllowed(
  companyId: string,
  module: PlanGatedModule,
  options?: { userId?: string; userRole?: string }
): Promise<PlanCheckResult> {
  const cap = await getCompanyPlanCapabilities(companyId, options?.userRole);
  if (cap.is_sandbox_tenant) {
    return { ok: true, capabilities: cap };
  }

  if (cap.effective_plan === "gratuit") {
    const modLabel = PRO_MODULE_LABELS[module];
    logger.warn("plan.module_write_blocked", {
      company_id: companyId,
      user_id: options?.userId ?? null,
      plan: cap.effective_plan,
      module,
    });

    await logAction({
      company_id: companyId,
      user_id: options?.userId ?? null,
      action: "VALIDATE",
      resource: "PlanModuleBlock",
      resource_id: `${cap.effective_plan}:${module}`,
      details: { module, plan: cap.effective_plan },
    });

    return {
      ok: false,
      capabilities: cap,
      response: buildPlanLimitErrorResponse({
        code: "PLAN_MODULE_LOCKED",
        error: `Le module "${modLabel}" en creation et validation est reserve a partir du Plan Pro. Votre historique et vos exports restent accessibles.`,
        plan_limit: {
          metric: "module_access",
          module,
          current_plan: cap.effective_plan,
          used: 0,
          limit: 0,
          trial_eligible: cap.trial_eligible,
          upgrade_url: "/parametres?tab=billing",
        },
      }),
    };
  }

  return { ok: true, capabilities: cap };
}
