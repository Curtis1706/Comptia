import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { AccountingService } from "@/lib/services/accounting.service";

export async function GET(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["reporting:read"], routeName: "/api/v1/vat/preview" },
    async (ctx) => {
      const { searchParams } = new URL(req.url);
      const now = new Date();
      const start = searchParams.get("from")
        ? new Date(searchParams.get("from")!)
        : new Date(now.getFullYear(), now.getMonth(), 1);
      const end = searchParams.get("to")
        ? new Date(searchParams.get("to")!)
        : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

      const preview = await AccountingService.getVatPreview(ctx.companyId, start, end);
      return apiV1Success(preview, { requestId: ctx.requestId });
    }
  );
}
