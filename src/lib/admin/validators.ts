import { z } from "zod";

export const adminLoginSchema = z.object({
  email: z
    .string({ required_error: "L'adresse email est requise." })
    .email("Format d'adresse email invalide.")
    .transform((val) => val.trim().toLowerCase()),
  password: z
    .string({ required_error: "Le mot de passe est requis." })
    .min(1, "Le mot de passe ne peut être vide."),
});

export const admin2faVerifySchema = z
  .object({
    code: z.string().trim().optional(),
    recoveryCode: z.string().trim().optional(),
  })
  .refine((data) => Boolean(data.code || data.recoveryCode), {
    message: "Un code TOTP ou un code de récupération est obligatoire.",
  });

export const admin2faEnrollSchema = z.object({
  code: z
    .string({ required_error: "Le code TOTP est obligatoire." })
    .trim()
    .regex(/^\d{6}$/, "Le code TOTP doit comporter exactement 6 chiffres."),
});

export const adminActionReasonSchema = z.object({
  reason: z
    .string({ required_error: "Un motif formel est obligatoire." })
    .trim()
    .min(10, "Le motif doit comporter au moins 10 caractères explicatifs."),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().optional(),
  sortBy: z.string().trim().optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});
