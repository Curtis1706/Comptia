import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, handleServiceError } from "@/lib/api-response";
import {
  computeEffectiveBillingState,
  getOrCreateApiSubscription,
  getPaymentInstructions,
} from "@/lib/services/api-access.service";
import {
  countSandboxInvoicesToday,
  getCurrentMonthUsage,
} from "@/lib/services/api-usage.service";

/**
 * GET /api/settings/api-access
 * Etat complet Sandbox, Production, contrat, consommation du mois,
 * coordonnees de paiement officielles et historique des justificatifs.
 */
export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const companyId = user.company_id;

    const [sub, company, sandbox, pendingRequest, paymentInstructions, paymentProofs] =
      await Promise.all([
        getOrCreateApiSubscription(companyId),
        prisma.company.findUnique({
          where: { id: companyId },
          select: { id: true, name: true, ifu: true, mecef_verified_at: true },
        }),
        prisma.company.findUnique({
          where: { parent_company_id: companyId },
          select: { id: true, updated_at: true },
        }),
        prisma.apiAccessRequest.findFirst({
          where: { company_id: companyId, status: "pending" },
          orderBy: { created_at: "desc" },
          select: {
            id: true,
            use_case: true,
            estimated_monthly_volume: true,
            preferred_billing_mode: true,
            preferred_frequency: true,
            notes: true,
            status: true,
            created_at: true,
          },
        }),
        getPaymentInstructions(),
        prisma.apiPaymentProof.findMany({
          where: { company_id: companyId },
          orderBy: { created_at: "desc" },
          take: 25,
          select: {
            id: true,
            billing_frequency: true,
            months_covered: true,
            expected_amount_xof: true,
            payment_method: true,
            transaction_ref: true,
            status: true,
            rejection_reason: true,
            reviewed_at: true,
            created_at: true,
          },
        }),
      ]);

    const [usedToday, usageCurrentMonth, liveKeysCount, testKeysCount] = await Promise.all([
      sandbox ? countSandboxInvoicesToday(sandbox.id) : Promise.resolve(0),
      getCurrentMonthUsage(companyId, sub),
      prisma.apiKey.count({
        where: { company_id: companyId, environment: "live", revoked_at: null },
      }),
      prisma.apiKey.count({
        where: { company_id: companyId, environment: "test", revoked_at: null },
      }),
    ]);

    const effective = computeEffectiveBillingState(sub);

    return successJson({
      sandbox: {
        available: !sub.sandbox_blocked_at,
        blocked: Boolean(sub.sandbox_blocked_at),
        blocked_at: sub.sandbox_blocked_at,
        daily_limit: sub.sandbox_daily_limit,
        used_today: usedToday,
        active_keys_count: testKeysCount,
      },
      production: {
        access_status: sub.access_status,
        billing_status: effective.effectiveStatus,
        raw_billing_status: sub.billing_status,
        decision_reason: sub.decision_reason,
        production_enabled_at: sub.production_enabled_at,
        trial_started_at: sub.trial_started_at,
        trial_ends_at: sub.trial_ends_at,
        grace_ends_at: effective.graceEndsAt,
        current_period_start: sub.current_period_start,
        current_period_end: sub.current_period_end,
        payment_review_since: sub.payment_review_since,
        days_remaining: effective.daysRemaining,
        active_keys_count: liveKeysCount,
        prerequisites: {
          ifu_valid: Boolean(company?.ifu && /^\d{13}$/.test(company.ifu)),
          mecef_verified: Boolean(company?.mecef_verified_at),
        },
      },
      contract: {
        billing_mode: sub.billing_mode,
        partner_app_id: sub.partner_app_id,
        billing_frequency: sub.billing_frequency,
        monthly_fee_xof: Math.round(Number(sub.monthly_fee_xof)),
        annual_fee_xof: Math.round(Number(sub.annual_fee_xof)),
        included_monthly_invoices: sub.included_monthly_invoices,
        overage_unit_fee_xof: Math.round(Number(sub.overage_unit_fee_xof)),
      },
      usage_current_month: usageCurrentMonth,
      pending_request: pendingRequest,
      payment_instructions: paymentInstructions,
      payment_proofs: paymentProofs.map((p) => ({
        ...p,
        expected_amount_xof: Math.round(Number(p.expected_amount_xof)),
      })),
    });
  } catch (err) {
    return handleServiceError(err);
  }
}
