import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { SuspendCompanySchema } from "@/lib/admin/company-validators";
import { invalidateCompanySuspensionCache } from "@/lib/company-suspension";
import { AdminAuditAction } from "@prisma/client";

/**
 * POST /api/admin/companies/[id]/suspend
 * Suspend l'accès d'une entreprise immédiatement.
 * Permission requise : companies:suspend
 */
export const POST = withAdmin(
  "companies:suspend",
  async (req: NextRequest, { admin, params }) => {
    const id = params?.id;
    if (!id) return adminErrorResponse("Identifiant entreprise manquant", 400);

    const body = await req.json().catch(() => null);
    const parsed = SuspendCompanySchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        "Données de suspension invalides : " + parsed.error.errors.map((e) => e.message).join(", "),
        400
      );
    }

    const { reason, category } = parsed.data;

    const existing = await prisma.company.findUnique({
      where: { id },
      select: { id: true, name: true, is_suspended: true, suspension_reason: true },
    });

    if (!existing) {
      return adminErrorResponse("Entreprise introuvable", 404);
    }

    // Idempotence : refuser si déjà suspendue (409) sans double audit
    if (existing.is_suspended) {
      return adminErrorResponse("L'entreprise est déjà suspendue", 409);
    }

    const formattedReason = `[${category}] ${reason.trim()}`;

    const updated = await runAdminMutation(
      admin.id,
      AdminAuditAction.COMPANY_SUSPEND,
      "company",
      id,
      async (tx) => {
        return tx.company.update({
          where: { id },
          data: {
            is_suspended: true,
            suspension_reason: formattedReason,
          },
          select: {
            id: true,
            name: true,
            is_suspended: true,
            suspension_reason: true,
          },
        });
      },
      {
        previous_state: {
          is_suspended: existing.is_suspended,
          suspension_reason: existing.suspension_reason,
        },
        new_state: {
          is_suspended: true,
          suspension_reason: formattedReason,
          category,
        },
        reason,
        req,
      }
    );

    // Invalidation immédiate du cache de suspension locataire
    invalidateCompanySuspensionCache(id);

    return adminSuccessResponse(
      updated,
      `L'entreprise ${existing.name} a été suspendue avec succès.`
    );
  }
);
