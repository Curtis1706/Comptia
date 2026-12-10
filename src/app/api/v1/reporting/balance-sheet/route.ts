import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { AccountingService } from "@/lib/services/accounting.service";

export async function GET(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["reporting:read"], routeName: "/api/v1/reporting/balance-sheet" },
    async (ctx) => {
      const { searchParams } = new URL(req.url);
      const asOf = searchParams.get("as_of") ? new Date(searchParams.get("as_of")!) : new Date();
      const report = await AccountingService.getBalanceSheet(ctx.companyId, asOf);
      return apiV1Success(report, { requestId: ctx.requestId });
    }
  );
}
