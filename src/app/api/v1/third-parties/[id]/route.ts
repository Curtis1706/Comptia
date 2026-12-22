import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { V1ThirdPartyUpdateSchema } from "@/lib/validators/api-v1";
import { ThirdPartyService } from "@/lib/services/third-party.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["third_parties:read"], routeName: "/api/v1/third-parties/[id]" },
    async (ctx) => {
      const tp = await ThirdPartyService.getById(ctx.companyId, id);
      return apiV1Success({ ...tp, email: tp.email || null }, { requestId: ctx.requestId });
    }
  );
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["third_parties:write"], routeName: "/api/v1/third-parties/[id]" },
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

      const parsed = V1ThirdPartyUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Mise a jour tiers invalide",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const updated = await ThirdPartyService.update(
        {
          companyId: ctx.companyId,
          actorType: ctx.actorType,
          apiKeyId: ctx.apiKeyId,
          partnerAppId: ctx.partnerAppId,
          requestId: ctx.requestId,
        },
        id,
        parsed.data
      );

      return apiV1Success(
        { ...updated, email: updated.email || null },
        { requestId: ctx.requestId }
      );
    }
  );
}
