import type { BillingFrequency, SubscriptionPlan, TaxRegime } from "@prisma/client";

export type PlanGatedModule =
  | "payroll"
  | "bank_reconciliation"
  | "vat_declarations"
  | "accounting_entries"
  | "reporting";

export type QuotaMetric =
  | "certified_invoices_per_month"
  | "active_users"
  | "active_employees"
  | "ocr_scans_per_month";

export interface PlanCapabilityDefinition {
  plan: SubscriptionPlan;
  label: string;
  tagline: string;
  monthlyPriceXof: number;
  yearlyPriceXof: number;
  maxInvoicesPerMonth: number | null;
  maxUsers: number | null;
  maxEmployees: number | null;
  maxOcrPerMonth: number | null;
  allowedProModules: ReadonlyArray<PlanGatedModule>;
}

export const PRO_ONLY_MODULES: ReadonlyArray<PlanGatedModule> = [
  "payroll",
  "bank_reconciliation",
  "vat_declarations",
  "accounting_entries",
  "reporting",
];

export const PRO_MODULE_LABELS: Record<PlanGatedModule, string> = {
  payroll: "Paie et Salaries",
  bank_reconciliation: "Rapprochement bancaire et Mobile Money",
  vat_declarations: "Declarations et TVA DGI",
  accounting_entries: "Comptabilite SYSCOHADA complete et Lettrage",
  reporting: "Reporting financier et DSF",
};

export const PRO_MODULE_HIGHLIGHTS: Record<PlanGatedModule, string[]> = {
  payroll: [
    "Fiches salaries et calcul automatique CNSS / IPTS",
    "Generation et validation des bulletins de paie PDF",
    "Exports declaratifs CNSS et IPTS prets a deposer",
  ],
  bank_reconciliation: [
    "Import de releves bancaires et Mobile Money",
    "Extraction OCR et rapprochement automatique",
    "Suivi precis des ecarts de tresorerie",
  ],
  vat_declarations: [
    "Calcul automatique de la TVA collectee et deductible",
    "Preparation des declarations mensuelles ou trimestrielles",
    "Imprime DGI PDF et export justificatif",
  ],
  accounting_entries: [
    "Saisie et validation d'ecritures SYSCOHADA multi-journaux",
    "Lettrage automatique et manuel des comptes clients et fournisseurs",
    "Import et extourne d'ecritures comptables",
  ],
  reporting: [
    "Bilan comptable, Compte de resultat, SIG et TAFIRE en temps reel",
    "Suivi dynamique de la tresorerie",
    "Export officiel DSF au format PDF et Excel",
  ],
};

export const PLAN_CAPABILITIES: Record<SubscriptionPlan, PlanCapabilityDefinition> = {
  gratuit: {
    plan: "gratuit",
    label: "Plan Gratuit",
    tagline: "Facturation DGI essentielle pour demarrer",
    monthlyPriceXof: 0,
    yearlyPriceXof: 0,
    maxInvoicesPerMonth: 10,
    maxUsers: 1,
    maxEmployees: 0,
    maxOcrPerMonth: 10,
    allowedProModules: [],
  },
  pro: {
    plan: "pro",
    label: "Plan Pro",
    tagline: "Gestion PME complete, Paie, TVA et comptabilite SYSCOHADA",
    monthlyPriceXof: 15000,
    yearlyPriceXof: 150000,
    maxInvoicesPerMonth: null,
    maxUsers: 5,
    maxEmployees: 10,
    maxOcrPerMonth: 150,
    allowedProModules: PRO_ONLY_MODULES,
  },
  entreprise: {
    plan: "entreprise",
    label: "Entreprise",
    tagline: "Equipes etendues, multi-etablissements et volumes illimites",
    monthlyPriceXof: 45000,
    yearlyPriceXof: 450000,
    maxInvoicesPerMonth: null,
    maxUsers: null,
    maxEmployees: null,
    maxOcrPerMonth: null,
    allowedProModules: PRO_ONLY_MODULES,
  },
  cabinet: {
    plan: "cabinet",
    label: "Cabinet",
    tagline: "Expertise comptable multi-dossiers sans limite",
    monthlyPriceXof: 45000,
    yearlyPriceXof: 450000,
    maxInvoicesPerMonth: null,
    maxUsers: null,
    maxEmployees: null,
    maxOcrPerMonth: null,
    allowedProModules: PRO_ONLY_MODULES,
  },
};

export function getPlanAmountXof(
  plan: SubscriptionPlan,
  frequency: BillingFrequency = "monthly"
): number {
  const def = PLAN_CAPABILITIES[plan];
  return frequency === "yearly" ? def.yearlyPriceXof : def.monthlyPriceXof;
}

export const ONBOARDING_TEAM_SIZES = [
  { value: "1", label: "1 personne (independant)" },
  { value: "2-5", label: "2 a 5 personnes" },
  { value: "6-15", label: "6 a 15 personnes" },
  { value: "16+", label: "16 personnes et plus" },
] as const;

export const ONBOARDING_PRIMARY_GOALS = [
  {
    value: "invoicing",
    label: "Facturation normalisee e-MECeF DGI",
    description: "Emettre des factures et tickets conformes rapidement",
  },
  {
    value: "accounting",
    label: "Comptabilite SYSCOHADA & TVA",
    description: "Suivre mes journaux, rapprochements et declarations",
  },
  {
    value: "payroll",
    label: "Paie des salaries & CNSS / IPTS",
    description: "Gerer les bulletins de paie et cotisations sociales",
  },
  {
    value: "all_in_one",
    label: "Pilotage complet (Factures, Compta & Paie)",
    description: "Centraliser toute la gestion financiere de l'entreprise",
  },
] as const;

export const TAX_REGIME_OPTIONS: ReadonlyArray<{
  value: Extract<TaxRegime, "reel" | "simplifie" | "tps">;
  label: string;
  description: string;
}> = [
  {
    value: "reel",
    label: "Regime du Reel Normal",
    description: "Assujetti TVA avec comptabilite d'exercice complete",
  },
  {
    value: "simplifie",
    label: "Regime du Reel Simplifie",
    description: "PME a obligations comptables allegees",
  },
  {
    value: "tps",
    label: "Taxe Professionnelle Synthetique (TPS)",
    description: "Micro et petites entreprises non assujetties a la TVA",
  },
];

export const SAAS_TRIAL_DAYS = 14;

export const ADMIN_ALERT_RECIPIENTS = [
  "alhtdharry7@gmail.com",
  "firinzegbenitodossou@gmail.com",
] as const;

export function getPlanLabel(plan: SubscriptionPlan): string {
  return PLAN_CAPABILITIES[plan]?.label ?? plan;
}

export function getSubscriptionStatusLabel(status: string, plan: SubscriptionPlan): string {
  if (plan === "gratuit") return "Actif (Gratuit)";
  switch (status) {
    case "trialing":
      return "Essai gratuit 14 jours";
    case "active":
      return "Actif";
    case "past_due":
      return "Echeance depassee";
    case "canceled":
      return "Resilie";
    case "incomplete":
      return "En attente";
    default:
      return status;
  }
}

export function getPaymentProofStatusLabel(status: string): string {
  switch (status.toLowerCase()) {
    case "pending":
      return "En cours de verification";
    case "successful":
    case "paid":
    case "succeeded":
      return "Valide";
    case "rejected":
      return "Refuse";
    case "failed":
      return "Echoue";
    default:
      return status;
  }
}
