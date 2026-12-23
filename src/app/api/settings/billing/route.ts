import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { successJson, handleServiceError } from "@/lib/api-response";
import { getCompanyPlanCapabilities } from "@/lib/services/plan-entitlements.service";
import { PLAN_CAPABILITIES } from "@/constants/subscription-plans";

/**
 * GET /api/settings/billing
 * Abonnement comptable Ceilow reel de l'entreprise : formule effective, plafonds,
 * compteurs du mois UTC+1, etat des modules et historique des reglements.
 */
export async function GET(req: Request) {
  const permCheck = await requirePermission(req, "company_settings", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const companyId = user.company_id;

    const [capabilities, subscription, config] = await Promise.all([
      getCompanyPlanCapabilities(companyId, user.role),
      prisma.subscription.findUnique({
        where: { company_id: companyId },
        include: {
          payments: {
            orderBy: { created_at: "desc" },
            take: 15,
          },
        },
      }),
      prisma.systemConfig.findUnique({
        where: { id: "singleton" },
        select: {
          api_pay_mobile_number: true,
          api_pay_holder_name: true,
          api_pay_mobile_networks: true,
          api_pay_instructions: true,
        },
      }),
    ]);

    const mappedPayments = (subscription?.payments ?? []).map((p) => ({
      id: p.id,
      amount_xof: Math.round(Number(p.amount_xof)),
      payment_method: p.payment_method,
      status: p.status,
      external_ref: p.external_ref,
      target_plan: p.target_plan,
      target_frequency: p.target_frequency,
      rejection_reason: p.rejection_reason,
      notes: p.notes,
      has_proof: Boolean(p.proof_storage_key),
      paid_at: p.paid_at,
      reviewed_at: p.reviewed_at,
      created_at: p.created_at,
    }));

    const pendingProof = mappedPayments.find((p) => p.status === "pending") ?? null;

    return successJson({
      subscription: {
        plan: capabilities.effective_plan,
        effective_plan: capabilities.effective_plan,
        plan_label: capabilities.plan_label,
        status: capabilities.status,
        billing_frequency: capabilities.billing_frequency,
        current_period_start: capabilities.current_period_start,
        current_period_end: capabilities.current_period_end,
        trial_ends_at: capabilities.trial_ends_at,
        trial_days_remaining: capabilities.trial_days_remaining,
        trial_eligible: capabilities.trial_eligible,
        canceled_at: subscription?.canceled_at ?? null,
        amount_xof: capabilities.amount_xof,
        is_custom_price: capabilities.is_custom_price,
      },
      limits: capabilities.limits,
      usage: capabilities.usage,
      modules: capabilities.modules,
      month_window: capabilities.month_window,
      can_manage_billing: capabilities.can_manage_billing,
      payments: mappedPayments,
      pending_payment_proof: pendingProof,
      payment_instructions: {
        mobile_number: config?.api_pay_mobile_number ?? null,
        holder_name: config?.api_pay_holder_name ?? null,
        networks: config?.api_pay_mobile_networks ?? [],
        instructions: config?.api_pay_instructions ?? null,
      },
      pricing_catalog: {
        pro: {
          monthly_xof: PLAN_CAPABILITIES.pro.monthlyPriceXof,
          yearly_xof: PLAN_CAPABILITIES.pro.yearlyPriceXof,
        },
        entreprise: {
          monthly_xof: PLAN_CAPABILITIES.entreprise.monthlyPriceXof,
          yearly_xof: PLAN_CAPABILITIES.entreprise.yearlyPriceXof,
        },
        cabinet: {
          monthly_xof: PLAN_CAPABILITIES.cabinet.monthlyPriceXof,
          yearly_xof: PLAN_CAPABILITIES.cabinet.yearlyPriceXof,
        },
      },
    });
  } catch (err) {
    return handleServiceError(err);
  }
}
