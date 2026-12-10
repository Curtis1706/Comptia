import { requirePermission } from "@/lib/require-permission";
import {
  successJson,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { RecordPaymentSchema } from "@/lib/validators";
import { InvoiceService } from "@/lib/services/invoice.service";

/**
 * POST /api/invoices/[id]/pay
 * Records a payment for an invoice and generates automatic accounting entries. Requires 'write' on invoices.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const permCheck = await requirePermission(req, "invoices", "write");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const body = await req.json();
    const parsed = RecordPaymentSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const payment = await InvoiceService.recordPayment(
      {
        companyId: user.company_id,
        environment: "live",
        actorType: "user",
        userId: user.id,
      },
      id,
      {
        amount: Math.round(parsed.data.amount),
        payment_date: parsed.data.payment_date,
        payment_method: parsed.data.payment_method,
        reference: parsed.data.reference,
      }
    );

    return successJson(payment, "Paiement enregistré et écritures comptables générées", 201);
  } catch (err) {
    return handleServiceError(err);
  }
}
