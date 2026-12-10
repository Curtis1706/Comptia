import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { AccountingService } from "@/lib/services/accounting.service";

export async function GET(req: Request, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["accounts:read"], routeName: "/api/v1/accounts/[code]/balance" },
    async (ctx) => {
      const { searchParams } = new URL(req.url);
      const from = searchParams.get("from") ? new Date(searchParams.get("from")!) : undefined;
      const to = searchParams.get("to") ? new Date(searchParams.get("to")!) : undefined;

      const balance = await AccountingService.getAccountBalance({
        companyId: ctx.companyId,
        code,
        from,
        to,
      });

      return apiV1Success(balance, { requestId: ctx.requestId });
    }
  );
}
