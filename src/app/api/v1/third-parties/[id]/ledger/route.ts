import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1CursorPaginated, apiV1Success } from "@/lib/api-v1-response";
import { ThirdPartyService } from "@/lib/services/third-party.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["third_parties:read"], routeName: "/api/v1/third-parties/[id]/ledger" },
    async (ctx) => {
      const { searchParams } = new URL(req.url);
      const cursor = searchParams.get("cursor") || undefined;
      const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));

      const res = await ThirdPartyService.getLedger({
        companyId: ctx.companyId,
        thirdPartyId: id,
        cursor,
        limit,
      });

      if (searchParams.get("envelope") === "cursor") {
        return apiV1CursorPaginated(res.entries, res.meta, { requestId: ctx.requestId });
      }

      return apiV1Success(res, { requestId: ctx.requestId });
    }
  );
}
