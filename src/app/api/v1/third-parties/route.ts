import { withApiV1Handler } from "@/lib/api-v1-auth";
import {
  apiV1Error,
  apiV1Paginated,
  apiV1Success,
  zodIssuesToV1Errors,
} from "@/lib/api-v1-response";
import { V1ThirdPartyCreateSchema } from "@/lib/validators/api-v1";
import { ThirdPartyService } from "@/lib/services/third-party.service";

export async function GET(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["third_parties:read"], routeName: "/api/v1/third-parties" },
    async (ctx) => {
      const { searchParams } = new URL(req.url);
      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "25", 10) || 25));
      const type = searchParams.get("type") as "client" | "supplier" | null;
      const ifu = searchParams.get("ifu") || undefined;
      const externalRef = searchParams.get("external_ref") || undefined;
      const search = searchParams.get("search") || undefined;

      const { items, total } = await ThirdPartyService.list({
        companyId: ctx.companyId,
        page,
        limit,
        type: type || undefined,
        ifu,
        externalRef,
        search,
      });

      return apiV1Paginated(
        items.map((tp) => ({ ...tp, email: tp.email || null })),
        { total, page, limit },
        { requestId: ctx.requestId }
      );
    }
  );
}

export async function POST(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["third_parties:write"], routeName: "/api/v1/third-parties" },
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

      const parsed = V1ThirdPartyCreateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Donnees du tiers invalides",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const res = await ThirdPartyService.createOrUpsert(
        {
          companyId: ctx.companyId,
          actorType: ctx.actorType,
          apiKeyId: ctx.apiKeyId,
          partnerAppId: ctx.partnerAppId,
          requestId: ctx.requestId,
        },
        parsed.data
      );

      return apiV1Success(
        { ...res.thirdParty, email: res.thirdParty.email || null },
        {
          status: res.created ? 201 : 200,
          requestId: ctx.requestId,
        }
      );
    }
  );
}
