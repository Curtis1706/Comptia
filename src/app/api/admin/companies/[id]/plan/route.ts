import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { PlanOverrideSchema } from "@/lib/admin/company-validators";
import { AdminAuditAction, SubscriptionPlan, BillingFrequency } from "@prisma/client";

const DEFAULT_PLAN_PRICES: Record<SubscriptionPlan, { monthly: number; yearly: number }> = {
  gratuit: { monthly: 0, yearly: 0 },
  pro: { monthly: 15000, yearly: 150000 },
  entreprise: { monthly: 45000, yearly: 450000 },
  cabinet: { monthly: 45000, yearly: 450000 },
};

/**
 * POST /api/admin/companies/[id]/plan
 * Force ou modifie le plan d'abonnement d'une entreprise.
 * Permission requise : companies:plan_override
 */
export const POST = withAdmin(
  "companies:plan_override",
  async (req: NextRequest, { admin, params }) => {
    const id = params?.id;
    if (!id) return adminErrorResponse("Identifiant entreprise manquant", 400);

    const body = await req.json().catch(() => null);
    const parsed = PlanOverrideSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        "Paramètres invalides : " + parsed.error.errors.map((e) => e.message).join(", "),
        400
      );
    }

    const { plan, reason, customAmountXof, billingFrequency } = parsed.data;

    const company = await prisma.company.findUnique({
      where: { id },
      include: { subscription: true },
    });

    if (!company) {
      return adminErrorResponse("Entreprise introuvable", 404);
    }

    const currentSub = company.subscription;

    // Vérifier si le plan est identique sans changement tarifaire
    if (
      currentSub &&
      currentSub.plan === plan &&
      customAmountXof === undefined &&
      currentSub.billing_frequency === billingFrequency
    ) {
      return adminErrorResponse(
        "Le plan demandé est identique au plan actuel de l'entreprise",
        409
      );
    }

    const isCustom = customAmountXof !== undefined;
    const finalAmount = isCustom
      ? customAmountXof
      : billingFrequency === "yearly"
      ? DEFAULT_PLAN_PRICES[plan].yearly
      : DEFAULT_PLAN_PRICES[plan].monthly;
    const now = new Date();
    const periodEnd = new Date(now);
    if (billingFrequency === "yearly") {
      periodEnd.setFullYear(periodEnd.getFullYear() + 1);
    } else {
      periodEnd.setMonth(periodEnd.getMonth() + 1);
    }

    const previousState = currentSub
      ? {
          plan: currentSub.plan,
          status: currentSub.status,
          amount_xof: Number(currentSub.amount_xof),
          is_custom_price: currentSub.is_custom_price,
          billing_frequency: currentSub.billing_frequency,
        }
      : null;

    const newState = {
      plan,
      status: "active",
      amount_xof: finalAmount,
      is_custom_price: isCustom,
      billing_frequency: billingFrequency,
    };

    const updated = await runAdminMutation(
      admin.id,
      AdminAuditAction.COMPANY_PLAN_OVERRIDE,
      "company",
      id,
      async (tx) => {
        return tx.subscription.upsert({
          where: { company_id: id },
          create: {
            company_id: id,
            plan,
            status: "active",
            billing_frequency: billingFrequency as BillingFrequency,
            amount_xof: finalAmount,
            is_custom_price: isCustom,
            current_period_start: now,
            current_period_end: periodEnd,
          },
          update: {
            plan,
            status: "active",
            billing_frequency: billingFrequency as BillingFrequency,
            amount_xof: finalAmount,
            is_custom_price: isCustom,
            current_period_end: periodEnd,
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
      updated,
      `Le plan de l'entreprise a été mis à jour vers "${plan}".`
    );
  }
);
