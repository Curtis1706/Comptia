import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminErrorResponse, adminSuccessResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { AdminAuditAction } from "@prisma/client";

const quotaOverrideValue = z
  .number()
  .int()
  .min(-1, "Utilisez -1 pour illimite ou un entier >= 0")
  .nullable();

const QuotaOverrideSchema = z.object({
  custom_max_invoices_per_month: quotaOverrideValue.optional(),
  custom_max_users: quotaOverrideValue.optional(),
  custom_max_employees: quotaOverrideValue.optional(),
  custom_max_ocr_per_month: quotaOverrideValue.optional(),
  reason: z
    .string({ required_error: "Motif obligatoire" })
    .trim()
    .min(5, "Le motif doit comporter au moins 5 caracteres"),
});

/**
 * PATCH /api/admin/subscriptions/[companyId]/quotas
 * Surcharge les plafonds SaaS d'une entreprise (null = defaut forfait, -1 = illimite, >= 0 = plafond exact).
 */
export const PATCH = withAdmin(
  "subscriptions:write",
  async (req: NextRequest, { admin, params }) => {
    const companyId = params?.companyId;
    if (!companyId) return adminErrorResponse("Identifiant entreprise manquant", 400);

    const body = await req.json().catch(() => null);
    const parsed = QuotaOverrideSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        parsed.error.errors[0]?.message || "Parametres de quota invalides.",
        400
      );
    }

    const sub = await prisma.subscription.findUnique({
      where: { company_id: companyId },
    });
    if (!sub) {
      return adminErrorResponse("Aucun abonnement trouve pour cette entreprise.", 404);
    }

    const {
      custom_max_invoices_per_month,
      custom_max_users,
      custom_max_employees,
      custom_max_ocr_per_month,
      reason,
    } = parsed.data;

    const previousState = {
      custom_max_invoices_per_month: sub.custom_max_invoices_per_month,
      custom_max_users: sub.custom_max_users,
      custom_max_employees: sub.custom_max_employees,
      custom_max_ocr_per_month: sub.custom_max_ocr_per_month,
    };

    const nextData = {
      custom_max_invoices_per_month:
        custom_max_invoices_per_month !== undefined
          ? custom_max_invoices_per_month
          : sub.custom_max_invoices_per_month,
      custom_max_users:
        custom_max_users !== undefined ? custom_max_users : sub.custom_max_users,
      custom_max_employees:
        custom_max_employees !== undefined
          ? custom_max_employees
          : sub.custom_max_employees,
      custom_max_ocr_per_month:
        custom_max_ocr_per_month !== undefined
          ? custom_max_ocr_per_month
          : sub.custom_max_ocr_per_month,
    };

    const updated = await runAdminMutation(
      admin.id,
      AdminAuditAction.SUBSCRIPTION_QUOTA_OVERRIDE,
      "Subscription",
      sub.id,
      async (tx) => {
        return tx.subscription.update({
          where: { id: sub.id },
          data: nextData,
        });
      },
      {
        previous_state: previousState,
        new_state: nextData,
        reason,
        req,
      }
    );

    return adminSuccessResponse(
      {
        id: updated.id,
        company_id: updated.company_id,
        custom_max_invoices_per_month: updated.custom_max_invoices_per_month,
        custom_max_users: updated.custom_max_users,
        custom_max_employees: updated.custom_max_employees,
        custom_max_ocr_per_month: updated.custom_max_ocr_per_month,
      },
      "Quotas personnalises mis a jour."
    );
  }
);
