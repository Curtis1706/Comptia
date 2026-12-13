import { z } from "zod";

export const TaxRegimeSchema = z.enum([
  "auto_entrepreneur",
  "micro",
  "simplifie",
  "reel",
  "tps",
]);

export const ApiProfileMecefTestSchema = z.object({
  mecef_token: z.string().trim().min(10, "Jeton e-MECeF invalide").max(4000).optional(),
  mecef_mode: z.enum(["sandbox", "production"]).optional(),
  ifu: z
    .string()
    .trim()
    .regex(/^\d{13}$/, "L'IFU doit contenir exactement 13 chiffres")
    .optional(),
});

export const ApiProfilePreSaveMecefTestSchema = z.object({
  ifu: z
    .string()
    .trim()
    .regex(/^\d{13}$/, "L'IFU doit contenir exactement 13 chiffres"),
  mecef_token: z.string().trim().min(10, "Jeton e-MECeF obligatoire (min 10 caracteres)").max(4000),
  mecef_mode: z.enum(["sandbox", "production"]).default("production"),
});

export const ApiProfilePaymentProofInlineSchema = z.object({
  billing_frequency: z.enum(["monthly", "yearly"]).default("monthly"),
  months_covered: z.coerce.number().int().min(1).max(36).default(1),
  payment_method: z.enum([
    "mtn_momo",
    "moov_money",
    "celtiis_cash",
    "bank_transfer",
    "other",
  ]),
  transaction_ref: z
    .string()
    .trim()
    .min(3, "Reference de transaction obligatoire")
    .max(120),
  proof_storage_key: z.string().trim().min(1, "Capture ou justificatif obligatoire").max(500),
  proof_mime_type: z.string().trim().min(3).max(120),
  notes: z.string().trim().max(500).optional(),
});

export const ApiProfileCreateSchema = z
  .object({
    profile_type: z.enum(["establishment", "branch"]).default("establishment"),
    parent_profile_id: z.string().trim().min(1).optional().nullable(),
    name: z.string().trim().min(2, "Nom commercial obligatoire").max(200),
    branch_name: z.string().trim().max(120).optional().nullable(),
    ifu: z
      .string()
      .trim()
      .regex(/^\d{13}$/, "L'IFU doit contenir exactement 13 chiffres")
      .optional(),
    rccm: z.string().trim().max(80).optional().nullable(),
    address: z.string().trim().max(300).optional().nullable(),
    city: z.string().trim().max(100).optional().nullable(),
    country: z.string().trim().max(100).default("Benin"),
    phone: z.string().trim().max(40).optional().nullable(),
    email: z
      .string()
      .trim()
      .email("Adresse e-mail invalide")
      .optional()
      .nullable()
      .or(z.literal("").transform(() => null)),
    website: z.string().trim().max(200).optional().nullable(),
    logo_url: z.string().trim().max(500).optional().nullable(),
    tax_regime: TaxRegimeSchema.default("reel"),
    mecef_token_source: z
      .enum(["dedicated", "copied_from_web", "inherited_from_parent"])
      .default("dedicated"),
    mecef_token: z.string().trim().min(10).max(4000).optional().nullable(),
    mecef_mode: z.enum(["sandbox", "production"]).default("production"),
    sync_to_web_accounting: z.boolean().default(false),
    payment_proof: ApiProfilePaymentProofInlineSchema.optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.profile_type === "establishment" && !data.ifu) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "L'IFU a 13 chiffres est obligatoire pour un nouvel etablissement",
        path: ["ifu"],
      });
    }
    if (data.profile_type === "branch" && !data.parent_profile_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Selectionnez l'etablissement parent de cette filiale",
        path: ["parent_profile_id"],
      });
    }
    if (data.profile_type === "branch" && !data.branch_name?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Le libelle de la filiale est obligatoire",
        path: ["branch_name"],
      });
    }
    if (data.mecef_token_source === "dedicated" && !data.mecef_token?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Collez le jeton e-MECeF DGI de cet etablissement",
        path: ["mecef_token"],
      });
    }
  });

export const ApiProfileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  branch_name: z.string().trim().max(120).optional().nullable(),
  ifu: z
    .string()
    .trim()
    .regex(/^\d{13}$/, "L'IFU doit contenir exactement 13 chiffres")
    .optional(),
  rccm: z.string().trim().max(80).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  city: z.string().trim().max(100).optional().nullable(),
  country: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z
    .string()
    .trim()
    .email("Adresse e-mail invalide")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  website: z.string().trim().max(200).optional().nullable(),
  logo_url: z.string().trim().max(500).optional().nullable(),
  tax_regime: TaxRegimeSchema.optional(),
  mecef_token_source: z
    .enum(["dedicated", "copied_from_web", "inherited_from_parent"])
    .optional(),
  mecef_token: z.string().trim().min(10).max(4000).optional(),
  mecef_mode: z.enum(["sandbox", "production"]).optional(),
  sync_to_web_accounting: z.boolean().optional(),
  is_active: z.boolean().optional(),
});

export const ApiInvoicesHistoryQuerySchema = z.object({
  environment: z.enum(["all", "test", "live"]).default("all"),
  fiscal_profile_id: z.string().trim().optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const SandboxTestInvoiceSchema = z.object({
  branch_name: z.string().trim().min(1).max(120).default("Caisse Test Principale"),
  operator_name: z.string().trim().min(1).max(100).default("Caissier Demo"),
  client_name: z.string().trim().min(1).max(200).default("Client Passage Demo"),
  description: z.string().trim().min(1).max(300).default("Article de demonstration TTC"),
  unit_price_ttc: z.coerce.number().finite().positive("Montant positif requis").max(100000000).default(11800),
  quantity: z.coerce.number().finite().positive().max(1000).default(1),
  tax_group: z.enum(["A", "B", "C", "D", "E", "F"]).default("B"),
});

export const AdminApiProfileActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_pricing"),
    monthly_fee_xof: z.coerce.number().min(0).max(5000000),
    annual_fee_xof: z.coerce.number().min(0).max(50000000),
    included_monthly_invoices: z.coerce.number().int().min(0).max(1000000),
    overage_unit_fee_xof: z.coerce.number().min(0).max(10000),
    billing_frequency: z.enum(["monthly", "yearly"]).optional(),
  }),
  z.object({
    action: z.literal("revoke"),
    reason: z.string().trim().min(3, "Motif de revocation obligatoire").max(500),
  }),
  z.object({
    action: z.literal("reactivate"),
  }),
]);
