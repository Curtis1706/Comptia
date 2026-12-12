import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { MecefResetSchema } from "@/lib/admin/company-validators";
import { AdminAuditAction } from "@prisma/client";

/**
 * POST /api/admin/companies/[id]/mecef-reset
 * Réinitialise ou met à jour le NIM e-MECeF configuré pour une entreprise.
 * Permission requise : companies:mecef_reset
 */
export const POST = withAdmin(
  "companies:mecef_reset",
  async (req: NextRequest, { admin, params }) => {
    const id = params?.id;
    if (!id) return adminErrorResponse("Identifiant entreprise manquant", 400);

    const body = await req.json().catch(() => null);
    const parsed = MecefResetSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        "Paramètres invalides : " + parsed.error.errors.map((e) => e.message).join(", "),
        400
      );
    }

    const { reason, newNim } = parsed.data;

    const company = await prisma.company.findUnique({
      where: { id },
      select: { id: true, name: true, mecef_nim_configured: true },
    });

    if (!company) {
      return adminErrorResponse("Entreprise introuvable", 404);
    }

    const cleanedNim = newNim && newNim.trim().length > 0 ? newNim.trim() : null;

    // Helper pour masquer le NIM dans les états et réponses d'audit
    const maskNim = (nim: string | null) => {
      if (!nim) return null;
      return nim.length > 4 ? `****${nim.slice(-4)}` : "****";
    };

    const previousState = {
      mecef_nim_configured: maskNim(company.mecef_nim_configured),
      was_configured: Boolean(company.mecef_nim_configured),
    };

    const newState = {
      mecef_nim_configured: maskNim(cleanedNim),
      is_configured: Boolean(cleanedNim),
      action: cleanedNim ? "UPDATED" : "CLEARED",
    };

    const updated = await runAdminMutation(
      admin.id,
      AdminAuditAction.COMPANY_MECEF_RESET,
      "company",
      id,
      async (tx) => {
        return tx.company.update({
          where: { id },
          data: {
            mecef_nim_configured: cleanedNim,
          },
          select: {
            id: true,
            name: true,
            mecef_nim_configured: true,
          },
        });
      },
      {
        previous_state: previousState,
        new_state: newState,
        reason,
        req,
      }
    );

    return adminSuccessResponse(
      {
        id: updated.id,
        name: updated.name,
        mecef_nim_configured: maskNim(updated.mecef_nim_configured),
        is_configured: Boolean(updated.mecef_nim_configured),
      },
      cleanedNim
        ? `NIM mis à jour avec succès : ${maskNim(cleanedNim)}`
        : "NIM réinitialisé et désactivé avec succès pour l'entreprise."
    );
  }
);
