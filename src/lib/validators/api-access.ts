import { z } from "zod";

export const API_USE_CASES = [
  "pos",
  "erp",
  "ecommerce",
  "partenaire",
  "autre",
] as const;

export const API_PAYMENT_METHODS = [
  "mtn_momo",
  "moov_money",
  "celtiis_cash",
  "bank_transfer",
] as const;

export const ApiAccessRequestCreateSchema = z.object({
  use_case: z.enum(API_USE_CASES, {
    message: "Selectionnez un usage principal valide",
  }),
  estimated_monthly_volume: z
    .coerce
    .number()
    .int()
    .min(1, "Indiquez un volume mensuel estime d'au moins 1 facture")
    .max(5_000_000, "Volume mensuel trop eleve"),
  preferred_billing_mode: z.enum(["direct", "partner"]).default("direct"),
  preferred_frequency: z.enum(["monthly", "yearly"]).default("monthly"),
  notes: z
    .string()
    .trim()
    .max(1500, "Commentaire limite a 1500 caracteres")
    .optional(),
});

export const ApiPaymentProofMetaSchema = z.object({
  transaction_ref: z
    .string()
    .trim()
    .min(3, "Indiquez la reference de la transaction (min. 3 caracteres)")
    .max(120, "Reference de transaction trop longue"),
  payment_method: z.enum(API_PAYMENT_METHODS, {
    message: "Choisissez un moyen de paiement valide",
  }),
  billing_frequency: z.enum(["monthly", "yearly"]),
  notes: z
    .string()
    .trim()
    .max(1000, "Note limitee a 1000 caracteres")
    .optional(),
});

export const AdminApiRequestApproveSchema = z.object({
  action: z.literal("approve"),
  access_level: z.enum(["full", "invoicing", "read_only"]).optional(),
  billing_mode: z.enum(["direct", "partner"]).default("direct"),
  partner_app_id: z.string().trim().min(1).nullable().optional(),
  billing_frequency: z.enum(["monthly", "yearly"]).default("monthly"),
  monthly_fee_xof: z.coerce.number().min(0).max(100_000_000).default(13000),
  annual_fee_xof: z.coerce.number().min(0).max(1_000_000_000).default(130000),
  included_monthly_invoices: z.coerce.number().int().min(0).max(10_000_000).default(5000),
  overage_unit_fee_xof: z.coerce.number().min(0).max(10_000).default(3),
  sandbox_daily_limit: z.coerce.number().int().min(1).max(1_000_000).default(500),
  reason: z
    .string()
    .trim()
    .min(10, "Motif d'audit obligatoire (au moins 10 caracteres)"),
});

export const AdminApiRequestRejectSchema = z.object({
  action: z.literal("reject"),
  reason: z
    .string()
    .trim()
    .min(10, "Indiquez le motif du refus au client (au moins 10 caracteres)"),
});

export const AdminApiRequestDecisionSchema = z.discriminatedUnion("action", [
  AdminApiRequestApproveSchema,
  AdminApiRequestRejectSchema,
]);

export const AdminApiSubscriptionPatchSchema = z.object({
  action: z
    .enum([
      "configure",
      "revoke_production",
      "reinstate_production",
      "block_sandbox",
      "unblock_sandbox",
      "extend_trial",
      "waive_payment",
    ])
    .default("configure"),
  billing_mode: z.enum(["direct", "partner"]).optional(),
  partner_app_id: z.string().trim().min(1).nullable().optional(),
  billing_frequency: z.enum(["monthly", "yearly"]).optional(),
  monthly_fee_xof: z.coerce.number().min(0).max(100_000_000).optional(),
  annual_fee_xof: z.coerce.number().min(0).max(1_000_000_000).optional(),
  included_monthly_invoices: z.coerce.number().int().min(0).max(10_000_000).optional(),
  overage_unit_fee_xof: z.coerce.number().min(0).max(10_000).optional(),
  sandbox_daily_limit: z.coerce.number().int().min(1).max(1_000_000).optional(),
  extend_days: z.coerce.number().int().min(1).max(90).optional(),
  reason: z
    .string()
    .trim()
    .min(10, "Motif d'audit obligatoire (au moins 10 caracteres)"),
});

export const AdminApiPaymentDecisionSchema = z.object({
  action: z.enum(["approve", "reject"]),
  reason: z
    .string()
    .trim()
    .min(10, "Motif obligatoire (au moins 10 caracteres)"),
});

export const AdminApiPaymentConfigSchema = z.object({
  mobile_number: z
    .string()
    .trim()
    .min(4, "Numero de paiement requis")
    .max(60),
  holder_name: z
    .string()
    .trim()
    .min(2, "Nom du titulaire requis")
    .max(120),
  networks: z
    .array(z.string().trim().min(1))
    .min(1, "Indiquez au moins un reseau Mobile Money"),
  bank_details: z.string().trim().max(1000).nullable().optional(),
  instructions: z.string().trim().max(1500).nullable().optional(),
  reason: z
    .string()
    .trim()
    .min(10, "Motif d'audit obligatoire (au moins 10 caracteres)"),
});

export type ApiAccessRequestCreateInput = z.infer<typeof ApiAccessRequestCreateSchema>;
export type ApiPaymentProofMetaInput = z.infer<typeof ApiPaymentProofMetaSchema>;
export type AdminApiRequestDecisionInput = z.infer<typeof AdminApiRequestDecisionSchema>;
export type AdminApiSubscriptionPatchInput = z.infer<typeof AdminApiSubscriptionPatchSchema>;
export type AdminApiPaymentDecisionInput = z.infer<typeof AdminApiPaymentDecisionSchema>;
export type AdminApiPaymentConfigInput = z.infer<typeof AdminApiPaymentConfigSchema>;
