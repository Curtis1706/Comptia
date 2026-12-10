import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { V1ThirdPartyBatchSchema } from "@/lib/validators/api-v1";
import { ThirdPartyService } from "@/lib/services/third-party.service";

export async function POST(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["third_parties:write"], routeName: "/api/v1/third-parties/batch" },
    async (ctx) => {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return apiV1Error({
          error: "Corps JSON invalide",
          error_code: "VALIDATION_ERROR",
          status: 400,
          request_id: ctx.requestId,
        });
      }

      const parsed = V1ThirdPartyBatchSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Lot de tiers invalide (maximum 100 elements)",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const report = await ThirdPartyService.batchUpsert(
        {
          companyId: ctx.companyId,
          actorType: ctx.actorType,
          apiKeyId: ctx.apiKeyId,
          partnerAppId: ctx.partnerAppId,
          requestId: ctx.requestId,
        },
        parsed.data.items
      );

      return apiV1Success(report, { status: 200, requestId: ctx.requestId });
    }
  );
}
