import { z } from "zod";

export const API_V1_SCOPES = [
  "company:read",
  "company:mecef_test",
  "company:mecef_write",
  "third_parties:read",
  "third_parties:write",
  "invoices:read",
  "invoices:write",
  "invoices:validate",
  "accounts:read",
  "accounts:write",
  "accounting:read",
  "accounting:write",
  "accounting:validate",
  "reporting:read",
  "webhooks:read",
  "webhooks:write",
] as const;

export type ApiScope = (typeof API_V1_SCOPES)[number];

export const API_V1_PRESETS = {
  pos: [
    "company:read",
    "third_parties:read",
    "third_parties:write",
    "invoices:read",
    "invoices:write",
    "invoices:validate",
    "webhooks:read",
  ] as ApiScope[],
  erp_full: [
    "company:read",
    "company:mecef_test",
    "company:mecef_write",
    "third_parties:read",
    "third_parties:write",
    "invoices:read",
    "invoices:write",
    "invoices:validate",
    "accounts:read",
    "accounts:write",
    "accounting:read",
    "accounting:write",
    "accounting:validate",
    "reporting:read",
    "webhooks:read",
    "webhooks:write",
  ] as ApiScope[],
  invoicing_only: [
    "company:read",
    "third_parties:read",
    "third_parties:write",
    "invoices:read",
    "invoices:write",
    "invoices:validate",
  ] as ApiScope[],
  read_only: [
    "company:read",
    "third_parties:read",
    "invoices:read",
    "accounts:read",
    "accounting:read",
    "reporting:read",
  ] as ApiScope[],
} as const;

export type ApiPreset = keyof typeof API_V1_PRESETS | "custom";

export const WEBHOOK_EVENTS = [
  "invoice.normalized",
  "invoice.mecef_failed",
  "invoice.paid",
  "invoice.converted",
  "accounting_entry.validated",
  "webhook.ping",
] as const;

export type WebhookEventType = (typeof WEBHOOK_EVENTS)[number];

const hasMax4Decimals = (v: number) =>
  Math.abs(Math.round(v * 10000) - v * 10000) < 1e-6;

const positiveDecimal4 = z
  .number()
  .finite("Nombre invalide")
  .positive("Doit etre strictement positif")
  .refine(hasMax4Decimals, "Maximum 4 decimales autorises");

const nonNegDecimal4 = z
  .number()
  .finite("Nombre invalide")
  .nonnegative("Ne peut pas etre negatif")
  .refine(hasMax4Decimals, "Maximum 4 decimales autorises");
const xofInt = z
  .number()
  .int("Les montants finaux XOF doivent etre des entiers (FCFA)")
  .nonnegative();

export const PaymentMethodV1Enum = z.enum([
  "cash",
  "bank_transfer",
  "check",
  "mobile_money_mtn",
  "mobile_money_moov",
  "mobile_money_celtiis",
  "credit_card",
  "credit",
  "western_union",
  "other",
]);

export const TaxGroupV1Enum = z.enum(["A", "B", "C", "D", "E", "F"]);

export const PriceModeV1Enum = z.enum(["tax_exclusive", "tax_inclusive"]);

const optionalEmailSchema = z
  .union([
    z.string().trim().email("Adresse email invalide"),
    z.literal(""),
    z.null(),
  ])
  .optional()
  .transform((v) =>
    typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined
  );

// ─── Tiers ────────────────────────────────────────────────────────────────────

export const V1ThirdPartyCreateSchema = z.object({
  external_ref: z.string().trim().min(1).max(120).optional(),
  name: z.string().trim().min(1, "Nom obligatoire").max(200),
  type: z.enum(["client", "supplier"]),
  ifu: z
    .string()
    .trim()
    .regex(/^\d{13}$/, "L'IFU doit contenir exactement 13 chiffres")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  rccm: z.string().trim().max(80).optional(),
  address: z.string().trim().max(300).default(""),
  postal_code: z.string().trim().max(20).default(""),
  city: z.string().trim().max(100).default(""),
  country: z.string().trim().max(100).default("Bénin"),
  email: optionalEmailSchema,
  phone: z.string().trim().max(40).optional(),
  payment_terms: z.number().int().nonnegative().max(365).optional(),
});

export const V1ThirdPartyUpdateSchema = V1ThirdPartyCreateSchema.omit({
  type: true,
})
  .partial()
  .extend({
    email: z
      .union([
        z.string().trim().email("Adresse email invalide"),
        z.literal(""),
        z.null(),
      ])
      .optional(),
    is_active: z.boolean().optional(),
  });

export const V1ThirdPartyBatchSchema = z.object({
  items: z
    .array(V1ThirdPartyCreateSchema)
    .min(1, "Au moins un tiers requis")
    .max(100, "Maximum 100 tiers par lot"),
});

// ─── Factures, Proformas & Avoirs ─────────────────────────────────────────────

export const V1InvoiceLineSchema = z
  .object({
    description: z.string().trim().min(1, "Description de ligne obligatoire").max(300),
    quantity: positiveDecimal4,
    unit_price: nonNegDecimal4.optional(),
    unit_price_ttc: nonNegDecimal4.optional(),
    vat_rate: z.number().min(0).max(100).optional(),
    tax_group: TaxGroupV1Enum.default("B"),
    tax_specific: nonNegDecimal4.optional(),
    accounting_account: z.string().trim().min(2).max(20).optional(),
  })
  .superRefine((line, ctx) => {
    if (line.unit_price === undefined && line.unit_price_ttc === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Fournir unit_price (ou unit_price_ttc pour un prix TTC)",
        path: ["unit_price"],
      });
    }
    if (line.unit_price !== undefined && line.unit_price_ttc !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Fournir soit unit_price, soit unit_price_ttc, pas les deux sur la meme ligne",
        path: ["unit_price_ttc"],
      });
    }
  });

const InlineClientSchema = z.object({
  external_ref: z.string().trim().min(1).max(120).optional(),
  name: z.string().trim().min(1).max(200),
  ifu: z
    .string()
    .trim()
    .regex(/^\d{13}$/, "L'IFU doit contenir exactement 13 chiffres")
    .optional(),
  rccm: z.string().trim().max(80).optional(),
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(100).optional(),
  country: z.string().trim().max(100).optional(),
  email: optionalEmailSchema,
  phone: z.string().trim().max(40).optional(),
});

export const V1InvoiceCreateSchema = z
  .object({
    type: z.enum(["invoice", "quote", "credit_note"]).default("invoice"),
    price_mode: PriceModeV1Enum.default("tax_exclusive"),
    external_ref: z.string().trim().min(1).max(120).optional(),
    client_id: z.string().trim().min(1).optional(),
    client: InlineClientSchema.optional(),
    reference_invoice_id: z.string().trim().min(1).optional(),
    issue_date: z.coerce.date(),
    due_date: z.coerce.date(),
    lines: z.array(V1InvoiceLineSchema).min(1, "Au moins une ligne requise").max(200),
    payment_method: PaymentMethodV1Enum.optional(),
    aib_rate: z.enum(["none", "rate_1", "rate_5"]).default("none"),
    aib_amount: xofInt.optional(),
    tourist_tax_amount: xofInt.optional().default(0),
    notes: z.string().max(1000).optional(),
    additional_description: z.string().max(500).optional(),
    commercial_message: z.string().max(300).optional(),
    operator_name: z.string().trim().min(1).max(100).optional(),
    cashier_name: z.string().trim().min(1).max(100).optional(),
    branch_name: z.string().trim().min(1).max(120).optional(),
    auto_normalize: z.boolean().default(false),
    normalization_mode: z.enum(["sync", "async"]).default("sync"),
  })
  .superRefine((data, ctx) => {
    if (!data.client_id && !data.client) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Fournir client_id ou un objet client inline",
        path: ["client_id"],
      });
    }
    if (data.type === "credit_note" && !data.reference_invoice_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "reference_invoice_id est obligatoire pour un avoir (credit_note)",
        path: ["reference_invoice_id"],
      });
    }
    if (data.due_date < data.issue_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "La date d'echeance doit etre posterieure ou egale a la date d'emission",
        path: ["due_date"],
      });
    }
  });

export const V1InvoiceUpdateSchema = z.object({
  client_id: z.string().trim().min(1).optional(),
  price_mode: PriceModeV1Enum.optional(),
  issue_date: z.coerce.date().optional(),
  due_date: z.coerce.date().optional(),
  lines: z.array(V1InvoiceLineSchema).min(1).max(200).optional(),
  payment_method: PaymentMethodV1Enum.optional(),
  aib_rate: z.enum(["none", "rate_1", "rate_5"]).optional(),
  notes: z.string().max(1000).optional(),
  additional_description: z.string().max(500).optional(),
  commercial_message: z.string().max(300).optional(),
  operator_name: z.string().trim().min(1).max(100).optional(),
  cashier_name: z.string().trim().min(1).max(100).optional(),
  branch_name: z.string().trim().min(1).max(120).optional(),
});

export const V1InvoiceConvertSchema = z.object({
  auto_normalize: z.boolean().default(false),
  normalization_mode: z.enum(["sync", "async"]).default("sync"),
  issue_date: z.coerce.date().optional(),
  due_date: z.coerce.date().optional(),
});

export const V1InvoiceValidateSchema = z.object({
  normalization_mode: z.enum(["sync", "async"]).default("sync"),
});

export const V1PaymentCreateSchema = z.object({
  external_ref: z.string().trim().min(1).max(120).optional(),
  amount: z.number().int("Le montant doit etre un entier XOF (FCFA)").positive("Montant positif requis"),
  payment_date: z.coerce.date(),
  payment_method: PaymentMethodV1Enum,
  reference: z.string().trim().max(120).optional(),
});

// ─── Comptabilite SYSCOHADA ───────────────────────────────────────────────────

export const V1AccountCreateSchema = z.object({
  code: z.string().trim().regex(/^[1-8]\d{1,7}$/, "Code SYSCOHADA invalide (classes 1 a 8)"),
  name: z.string().trim().min(2).max(200),
  type: z.enum(["asset", "liability", "equity", "revenue", "expense"]),
  parent_code: z.string().trim().optional(),
  is_postable: z.boolean().optional().default(true),
});

export const V1AccountBatchSchema = z.object({
  items: z
    .array(V1AccountCreateSchema)
    .min(1)
    .max(100, "Maximum 100 comptes par lot"),
});

export const V1JournalLineSchema = z
  .object({
    account_code: z.string().trim().min(2),
    debit: nonNegDecimal4.default(0),
    credit: nonNegDecimal4.default(0),
    description: z.string().trim().max(300).optional(),
    maturity_date: z.coerce.date().optional(),
    third_party: z.string().trim().max(120).optional(),
  })
  .refine((l) => (l.debit > 0) !== (l.credit > 0), {
    message: "Chaque ligne doit avoir soit un debit > 0, soit un credit > 0 (jamais les deux)",
  });

export const V1JournalEntryCreateSchema = z
  .object({
    external_ref: z.string().trim().min(1).max(120).optional(),
    date: z.coerce.date(),
    journal: z.enum(["purchases", "sales", "bank", "cash", "payroll", "od"]).default("od"),
    reference: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().min(3).max(300),
    lines: z.array(V1JournalLineSchema).min(2, "Au moins 2 lignes requises").max(200),
    auto_validate: z.boolean().optional().default(false),
  })
  .refine(
    (d) => {
      const td = Math.round(d.lines.reduce((s, l) => s + l.debit * 100, 0));
      const tc = Math.round(d.lines.reduce((s, l) => s + l.credit * 100, 0));
      return td === tc && td > 0;
    },
    {
      message: "Ecriture desequilibree ou nulle : total debit doit egaler total credit (> 0)",
      path: ["lines"],
    }
  );

// ─── Webhooks & Parametres ────────────────────────────────────────────────────

export const V1WebhookCreateSchema = z.object({
  url: z.string().trim().url("URL de webhook invalide").max(500),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1, "Selectionner au moins un evenement"),
  description: z.string().trim().max(200).optional(),
});

export const SettingsApiKeyCreateSchema = z.object({
  name: z.string().trim().min(2, "Nom de cle requis").max(100),
  environment: z.enum(["test", "live"]).default("test"),
  fiscal_profile_id: z.string().trim().min(1).optional(),
  preset: z.enum(["pos", "erp_full", "invoicing_only", "read_only", "custom"]).default("pos"),
  scopes: z.array(z.enum(API_V1_SCOPES)).optional(),
  ip_allowlist: z.array(z.string().trim().min(3).max(64)).max(20).optional().default([]),
  expires_at: z.coerce.date().nullable().optional(),
});

export const V1MecefConfigUpdateSchema = z.object({
  mecef_token: z.string().trim().min(10, "Jeton e-MECeF invalide").max(4000),
  mode: z.enum(["sandbox", "production"]).default("production"),
  ifu: z.string().trim().regex(/^\d{13}$/, "L'IFU doit contenir exactement 13 chiffres").optional(),
  test_connection: z.boolean().default(true),
});

export const V1PublicLinkCreateSchema = z.object({
  format: z.enum(["ticket", "ticket58", "a4"]).default("ticket"),
  expires_in_minutes: z.coerce.number().int().min(15).max(43200).default(10080),
});

export const V1InvoiceSendEmailSchema = z.object({
  to: z.string().trim().email("Adresse e-mail destinataire invalide").optional(),
  subject: z.string().trim().min(1).max(200).optional(),
  message: z.string().trim().min(1).max(4000).optional(),
  format: z.enum(["a4", "ticket", "ticket58"]).default("a4"),
  cc: z.array(z.string().trim().email("Adresse e-mail CC invalide")).max(5).optional().default([]),
});

export const SettingsMecefUpdateSchema = z.object({
  token: z.string().trim().min(10, "Jeton e-MECeF invalide"),
  mode: z.enum(["sandbox", "production"]).default("production"),
  current_password: z.string().min(1, "Mot de passe requis pour modifier le jeton fiscal"),
});

export const SettingsFiscalPeriodCreateSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(0).max(12),
});

export const SettingsFiscalPeriodReopenSchema = z.object({
  reason: z.string().trim().min(5, "Motif de reouverture obligatoire (min 5 caracteres)").max(300),
});

export const V1OAuthTokenSchema = z.object({
  grant_type: z.enum(["authorization_code", "refresh_token"]),
  client_id: z.string().trim().min(1),
  client_secret: z.string().trim().min(1),
  code: z.string().trim().optional(),
  redirect_uri: z.string().trim().optional(),
  code_verifier: z.string().trim().optional(),
  refresh_token: z.string().trim().optional(),
});

export const V1PartnerCompanyCreateSchema = z.object({
  name: z.string().trim().min(2).max(200),
  ifu: z.string().trim().regex(/^\d{13}$/, "IFU 13 chiffres requis"),
  rccm: z.string().trim().max(80).optional(),
  email: z.string().trim().email(),
  tax_regime: z.enum(["auto_entrepreneur", "micro", "simplifie", "reel", "tps"]).default("reel"),
  environment: z.enum(["test", "live"]).default("live"),
  scopes: z.array(z.enum(API_V1_SCOPES)).min(1),
});
