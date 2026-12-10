import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { AccountingService } from "@/lib/services/accounting.service";

export async function GET(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["reporting:read"], routeName: "/api/v1/reporting/profit-loss" },
    async (ctx) => {
      const { searchParams } = new URL(req.url);
      const now = new Date();
      const start = searchParams.get("from")
        ? new Date(searchParams.get("from")!)
        : new Date(now.getFullYear(), 0, 1);
      const end = searchParams.get("to")
        ? new Date(searchParams.get("to")!)
        : now;

      const report = await AccountingService.getProfitLoss(ctx.companyId, start, end);
      return apiV1Success(report, { requestId: ctx.requestId });
    }
  );
}
