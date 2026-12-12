import { z } from "zod";

export const CompanyListQuerySchema = z.object({
  q: z.string().optional(),
  plan: z.enum(["gratuit", "pro", "entreprise", "cabinet"]).optional(),
  sector: z.string().optional(),
  taxRegime: z.string().optional(),
  status: z.enum(["active", "suspended", "trialing"]).optional(),
  createdFrom: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)).optional(),
  createdTo: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["created_at", "name", "ifu", "last_activity_at"]).default("created_at"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});

export const SuspendCompanySchema = z.object({
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
  category: z.enum(["impaye", "fraude", "demande_client", "conformite"], {
    errorMap: () => ({ message: "Catégorie invalide (impaye, fraude, demande_client, conformite)" }),
  }),
});

export const ActivateCompanySchema = z.object({
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
});

export const PlanOverrideSchema = z.object({
  plan: z.enum(["gratuit", "pro", "entreprise", "cabinet"]),
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
  customAmountXof: z.number().min(0).optional(),
  billingFrequency: z.enum(["monthly", "yearly"]).default("monthly"),
});

export const TrialExtendSchema = z.object({
  days: z.union([z.literal(7), z.literal(14), z.literal(30)]),
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
});

export const MecefResetSchema = z.object({
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
  newNim: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{8,16}$/, "Format de NIM invalide (8 à 16 caractères alphanumériques)")
    .optional()
    .or(z.literal("")),
});

export const UpdateCompanySupportSchema = z.object({
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
  name: z.string().min(2).max(120).optional(),
  rccm: z.string().max(50).nullable().optional(),
  address: z.string().max(255).optional(),
  phone: z.string().max(30).nullable().optional(),
  email: z.string().email().optional(),
  website: z.string().url().nullable().or(z.literal("")).optional(),
  sector: z.enum(["commerce", "services", "industrie", "btp", "agriculture", "autre"]).optional(),
  tax_regime: z.enum(["reel", "simplifie", "micro"]).optional(),
});
