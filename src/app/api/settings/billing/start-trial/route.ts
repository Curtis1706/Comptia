import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { errorResponse, handleServiceError, successJson, zodErrorResponse } from "@/lib/api-response";
import { logAction } from "@/lib/audit";
import { PLAN_CAPABILITIES, SAAS_TRIAL_DAYS } from "@/constants/subscription-plans";
import {
  isSaasTrialEligibleByIfu,
  resolveEffectiveSubscription,
} from "@/lib/services/plan-entitlements.service";

const StartTrialSchema = z
  .object({
    billing_frequency: z.enum(["monthly", "yearly"]).default("monthly"),
  })
  .optional();

/**
 * POST /api/settings/billing/start-trial
 * Active en 1 clic l'essai gratuit Pro de 14 jours pour un compte Plan Gratuit
 * dont l'IFU n'a jamais consomme son essai unique (Q4 Option A).
 */
export async function POST(req: Request) {
  const permCheck = await requirePermission(req, "company_settings", "write");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  if (user.role !== "owner" && user.role !== "admin") {
    return errorResponse(
      "Seul le propriétaire ou l'administrateur du dossier peut activer l'essai Pro.",
      403
    );
  }

  try {
    const rawBody = await req.json().catch(() => ({}));
    const parsed = StartTrialSchema.safeParse(rawBody);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const frequency = parsed.data?.billing_frequency ?? "monthly";
    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + SAAS_TRIAL_DAYS * 24 * 60 * 60 * 1000);

    const { company, subscription } = await resolveEffectiveSubscription(user.company_id, now);

    if (subscription && subscription.plan !== "gratuit") {
      return errorResponse(
        "Votre dossier bénéficie déjà d'un forfait Pro ou supérieur actif.",
        409
      );
    }

    const cleanIfu = (company.ifu || "").replace(/\s+/g, "").trim();
    const eligible = await isSaasTrialEligibleByIfu(cleanIfu);
    if (!eligible) {
      return errorResponse(
        "Cet IFU a déjà bénéficié de son essai gratuit Pro de 14 jours. Déposez un justificatif Mobile Money pour activer le Plan Pro.",
        409
      );
    }

    const amountXof =
      frequency === "yearly"
        ? PLAN_CAPABILITIES.pro.yearlyPriceXof
        : PLAN_CAPABILITIES.pro.monthlyPriceXof;

    const updatedSub = await prisma.$transaction(async (tx) => {
      const stillExists = await tx.saasIfuTrialRegistry.findUnique({
        where: { ifu: cleanIfu },
        select: { id: true },
      });
      if (stillExists) {
        throw new Error("TRIAL_ALREADY_USED");
      }

      const sub = await tx.subscription.upsert({
        where: { company_id: user.company_id },
        create: {
          company_id: user.company_id,
          plan: "pro",
          status: "trialing",
          billing_frequency: frequency,
          current_period_start: now,
          current_period_end: trialEndsAt,
          trial_ends_at: trialEndsAt,
          amount_xof: amountXof,
          is_custom_price: false,
        },
        update: {
          plan: "pro",
          status: "trialing",
          billing_frequency: frequency,
          current_period_start: now,
          current_period_end: trialEndsAt,
          trial_ends_at: trialEndsAt,
          amount_xof: amountXof,
          is_custom_price: false,
          trial_reminder_j3_sent_at: null,
          trial_reminder_j1_sent_at: null,
          trial_expired_notified_at: null,
        },
      });

      await tx.saasIfuTrialRegistry.create({
        data: {
          ifu: cleanIfu,
          first_company_id: user.company_id,
          first_subscription_id: sub.id,
          trial_started_at: now,
          trial_ends_at: trialEndsAt,
        },
      });

      return sub;
    });

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "UPDATE",
      resource: "Subscription",
      resource_id: updatedSub.id,
      details: {
        action: "START_PRO_TRIAL_14D",
        billing_frequency: frequency,
        trial_ends_at: trialEndsAt.toISOString(),
      },
    });

    return successJson(
      {
        plan: updatedSub.plan,
        status: updatedSub.status,
        billing_frequency: updatedSub.billing_frequency,
        trial_ends_at: updatedSub.trial_ends_at,
        trial_days_remaining: SAAS_TRIAL_DAYS,
      },
      "Essai gratuit Pro de 14 jours activé avec succès."
    );
  } catch (err) {
    if (err instanceof Error && err.message === "TRIAL_ALREADY_USED") {
      return errorResponse(
        "Cet IFU a déjà bénéficié de son essai gratuit Pro de 14 jours.",
        409
      );
    }
    return handleServiceError(err);
  }
}
