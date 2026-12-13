import { getCurrentUser } from "@/lib/auth-guard";
import { errorResponse, handleServiceError, successJson } from "@/lib/api-response";
import { isCompanySuspended } from "@/lib/company-suspension";
import { getCompanyPlanCapabilities } from "@/lib/services/plan-entitlements.service";

/**
 * GET /api/settings/billing/capabilities
 * Retourne l'etat du forfait, des quotas et de l'acces aux modules pour tout membre authentifie
 * de l'entreprise (sans exposer l'historique financier ni les captures de paiement).
 */
export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return errorResponse("Session invalide ou compte suspendu", 401);
  }

  const { suspended } = await isCompanySuspended(user.company_id);
  if (suspended) {
    return errorResponse(
      "Compte entreprise suspendu. Veuillez contacter le support Ceilow.",
      403
    );
  }

  try {
    const capabilities = await getCompanyPlanCapabilities(user.company_id, user.role);

    return successJson({
      effective_plan: capabilities.effective_plan,
      plan_label: capabilities.plan_label,
      status: capabilities.status,
      billing_frequency: capabilities.billing_frequency,
      current_period_end: capabilities.current_period_end,
      trial_ends_at: capabilities.trial_ends_at,
      trial_days_remaining: capabilities.trial_days_remaining,
      trial_eligible: capabilities.trial_eligible,
      can_manage_billing: capabilities.can_manage_billing,
      limits: capabilities.limits,
      usage: capabilities.usage,
      modules: capabilities.modules,
      month_window: capabilities.month_window,
    });
  } catch (err) {
    return handleServiceError(err);
  }
}
