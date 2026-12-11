import { requirePermission } from "@/lib/require-permission";
import { successJson, handleServiceError } from "@/lib/api-response";
import { InvoiceService } from "@/lib/services/invoice.service";

export const maxDuration = 60;

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const permCheck = await requirePermission(req, "invoices", "write");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const result = await InvoiceService.convertQuoteToInvoice(
      {
        companyId: user.company_id,
        environment: "live",
        actorType: "user",
        userId: user.id,
      },
      id,
      {
        auto_normalize: true,
        normalization_mode: "sync",
        requireCompanyMecefTokenInLive: false,
      }
    );

    return successJson(
      result.invoice,
      `Devis converti en facture ${result.invoice?.reference || ""} avec succes.`,
      201
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
