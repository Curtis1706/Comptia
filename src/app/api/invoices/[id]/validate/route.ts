import { requirePermission } from "@/lib/require-permission";
import { successJson, handleServiceError } from "@/lib/api-response";
import { InvoiceService } from "@/lib/services/invoice.service";

export const maxDuration = 60;

/**
 * POST /api/invoices/[id]/validate
 * Finalizes an invoice, its associated journal entry, and triggers e-MECeF normalization.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const permCheck = await requirePermission(req, "invoices", "validate");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const outcome = await InvoiceService.validateAndNormalize(
      {
        companyId: user.company_id,
        environment: "live",
        actorType: "user",
        userId: user.id,
      },
      id,
      {
        mode: "sync",
        requireCompanyTokenInLive: false,
      }
    );

    return successJson(
      outcome.invoice,
      "Facture validée avec succès. L'écriture comptable a été figée."
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
