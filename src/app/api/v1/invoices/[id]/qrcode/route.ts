import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { InvoiceService } from "@/lib/services/invoice.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:read"], routeName: "/api/v1/invoices/[id]/qrcode" },
    async (ctx) => {
      const qr = await InvoiceService.getQrCodePayload(ctx.companyId, id);
      return apiV1Success(qr, { requestId: ctx.requestId });
    }
  );
}
