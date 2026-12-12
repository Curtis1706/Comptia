import { z } from "zod";

export const UserListQuerySchema = z.object({
  q: z.string().optional(),
  role: z.enum(["owner", "admin", "accountant", "cashier", "hr", "expert", "viewer"]).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  companyId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["created_at", "name", "email", "last_login_at"]).default("created_at"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});

export const ResetPasswordSchema = z.object({
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
});

export const ForceLogoutSchema = z.object({
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
});

export const DeactivateUserSchema = z.object({
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
});

export const ChangeUserRoleSchema = z.object({
  role: z.enum(["owner", "admin", "accountant", "cashier", "hr", "expert", "viewer"], {
    errorMap: () => ({ message: "Rôle utilisateur invalide" }),
  }),
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
});
