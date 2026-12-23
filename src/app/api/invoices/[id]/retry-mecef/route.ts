import { requirePermission } from "@/lib/require-permission";
import { successJson, errorResponse, handleServiceError } from "@/lib/api-response";
import { MecefStateMachineService } from "@/lib/services/mecef-state-machine.service";
import { assertPlanQuotaAvailable } from "@/lib/services/plan-entitlements.service";

export const maxDuration = 60;

/**
 * POST /api/invoices/[id]/retry-mecef
 * Relance la normalisation e-MECeF (sans jamais recréer POST /invoice si mecef_uid existe).
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const permCheck = await requirePermission(req, "invoices", "write");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const quotaCheck = await assertPlanQuotaAvailable(
      user.company_id,
      "certified_invoices_per_month",
      { userId: user.id, userRole: user.role, module: "invoices" }
    );
    if (!quotaCheck.ok) return quotaCheck.response;

    const outcome = await MecefStateMachineService.normalizeInvoiceWithStateMachine({
      companyId: user.company_id,
      invoiceId: id,
      environment: "live",
      mode: "sync",
      requireCompanyTokenInLive: true,
    });

    if (outcome.state === "failed") {
      return errorResponse(
        outcome.invoice?.mecef_last_error || "Échec de la relance e-MECeF",
        502
      );
    }

    return successJson(
      {
        invoice_id: id,
        codeMECeFDGI: outcome.invoice?.mecef_dgi_code,
        qrCode: outcome.invoice?.mecef_qr_code,
        nim: outcome.invoice?.mecef_nim,
        counters: outcome.invoice?.mecef_counters,
        status: outcome.invoice?.mecef_status || "normalized",
        state: outcome.state,
      },
      outcome.state === "confirmed"
        ? "Facture certifiée et normalisée avec succès par la DGI"
        : "Reconciliation e-MECeF en cours aupres de la DGI"
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
