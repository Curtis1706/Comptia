import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { TrialExtendSchema } from "@/lib/admin/company-validators";
import { AdminAuditAction } from "@prisma/client";

/**
 * POST /api/admin/companies/[id]/trial-extend
 * Prolonge la période d'essai d'une entreprise (7, 14 ou 30 jours).
 * Permission requise : companies:trial_extend
 */
export const POST = withAdmin(
  "companies:trial_extend",
  async (req: NextRequest, { admin, params }) => {
    const id = params?.id;
    if (!id) return adminErrorResponse("Identifiant entreprise manquant", 400);

    const body = await req.json().catch(() => null);
    const parsed = TrialExtendSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        "Paramètres invalides : " + parsed.error.errors.map((e) => e.message).join(", "),
        400
      );
    }

    const { days, reason } = parsed.data;

    const company = await prisma.company.findUnique({
      where: { id },
      include: { subscription: true },
    });

    if (!company) {
      return adminErrorResponse("Entreprise introuvable", 404);
    }

    const sub = company.subscription;

    // Refuser si l'entreprise n'est pas en période d'essai
    if (sub && sub.status !== "trialing") {
      return adminErrorResponse(
        `Impossible de prolonger l'essai : l'entreprise a actuellement le statut "${sub.status}"`,
        409
      );
    }

    const now = new Date();
    const currentTrialEnds = sub?.trial_ends_at
      ? new Date(sub.trial_ends_at)
      : new Date(now);

    const baseDate = currentTrialEnds > now ? currentTrialEnds : now;
    const newTrialEnds = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);

    const previousState = {
      trial_ends_at: sub?.trial_ends_at ? sub.trial_ends_at.toISOString() : null,
      status: sub?.status || "trialing",
    };

    const newState = {
      trial_ends_at: newTrialEnds.toISOString(),
      extended_by_days: days,
      status: "trialing",
    };

    const updated = await runAdminMutation(
      admin.id,
      AdminAuditAction.COMPANY_TRIAL_EXTEND,
      "company",
      id,
      async (tx) => {
        return tx.subscription.upsert({
          where: { company_id: id },
          create: {
            company_id: id,
            plan: "gratuit",
            status: "trialing",
            amount_xof: 0,
            current_period_start: now,
            current_period_end: newTrialEnds,
            trial_ends_at: newTrialEnds,
          },
          update: {
            status: "trialing",
            trial_ends_at: newTrialEnds,
            current_period_end: newTrialEnds,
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
        trial_ends_at: updated.trial_ends_at?.toISOString(),
        days_added: days,
      },
      `La période d'essai a été prolongée de ${days} jours jusqu'au ${newTrialEnds.toLocaleDateString("fr-FR")}.`
    );
  }
);
