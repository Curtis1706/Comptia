import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { InvoiceService } from "@/lib/services/invoice.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:read"], routeName: "/api/v1/invoices/[id]/mecef-logs" },
    async (ctx) => {
      const logs = await InvoiceService.listMecefLogs(ctx.companyId, id, ctx.fiscalProfileId);
      return apiV1Success(logs, { requestId: ctx.requestId });
    }
  );
}
