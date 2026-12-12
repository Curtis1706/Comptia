import { SubscriptionPlan } from "@prisma/client";

export interface PlanConfig {
  name: string;
  priceMonthlyXof: number;
  priceYearlyXof: number;
  maxInvoicesPerMonth: number;
  ocrQuota: number;
  maxUsers: number;
  hasDsf: boolean;
  hasBankReconciliation: boolean;
}

/**
 * Grille tarifaire et quotas par plan d'abonnement Ceilow.
 *
 * Ordre de priorité pour l'application des quotas et limites :
 * 1. Surcharges individuelles spécifiques par entreprise (Company / RolePermissionOverride / tarif sur-mesure)
 * 2. Limites du plan d'abonnement actif (PLAN_LIMITS)
 * 3. Paramètres système globaux par défaut (SystemConfig)
 */
export const PLAN_LIMITS: Record<SubscriptionPlan, PlanConfig> = {
  gratuit: {
    name: "Gratuit",
    priceMonthlyXof: 0,
    priceYearlyXof: 0,
    maxInvoicesPerMonth: 20,
    ocrQuota: 5,
    maxUsers: 1,
    hasDsf: false,
    hasBankReconciliation: false,
  },
  pro: {
    name: "Professionnel",
    priceMonthlyXof: 15000,
    priceYearlyXof: 150000, // 2 mois offerts
    maxInvoicesPerMonth: 500,
    ocrQuota: 100,
    maxUsers: 5,
    hasDsf: true,
    hasBankReconciliation: true,
  },
  entreprise: {
    name: "Entreprise",
    priceMonthlyXof: 35000,
    priceYearlyXof: 350000,
    maxInvoicesPerMonth: 5000,
    ocrQuota: 500,
    maxUsers: 20,
    hasDsf: true,
    hasBankReconciliation: true,
  },
  cabinet: {
    name: "Cabinet d'Expertise",
    priceMonthlyXof: 75000,
    priceYearlyXof: 750000,
    maxInvoicesPerMonth: 50000,
    ocrQuota: 2000,
    maxUsers: 100,
    hasDsf: true,
    hasBankReconciliation: true,
  },
};

/**
 * Calcule les limites effectives d'une entreprise selon son plan et la configuration système.
 */
export function getEffectivePlanLimits(
  plan: SubscriptionPlan,
  systemConfig?: { default_ocr_quota?: number; max_invoice_per_month?: number } | null
) {
  const planDefaults = PLAN_LIMITS[plan] || PLAN_LIMITS.gratuit;

  return {
    ...planDefaults,
    ocrQuota: systemConfig?.default_ocr_quota ?? planDefaults.ocrQuota,
    maxInvoicesPerMonth:
      systemConfig?.max_invoice_per_month ?? planDefaults.maxInvoicesPerMonth,
  };
}
