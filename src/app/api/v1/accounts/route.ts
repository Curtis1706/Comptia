import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { V1AccountCreateSchema } from "@/lib/validators/api-v1";
import { AccountingService } from "@/lib/services/accounting.service";

export async function GET(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["accounts:read"], routeName: "/api/v1/accounts" },
    async (ctx) => {
      const { searchParams } = new URL(req.url);
      const accountClass = searchParams.get("class") || undefined;
      const activeOnly = searchParams.get("active_only") !== "false";

      const accounts = await AccountingService.listAccounts(
        ctx.companyId,
        accountClass,
        activeOnly
      );

      return apiV1Success(accounts, { requestId: ctx.requestId });
    }
  );
}

export async function POST(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["accounts:write"], routeName: "/api/v1/accounts" },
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

      const parsed = V1AccountCreateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Compte comptable SYSCOHADA invalide",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const res = await AccountingService.createAccount(
        {
          companyId: ctx.companyId,
          environment: ctx.environment,
          actorType: ctx.actorType,
          apiKeyId: ctx.apiKeyId,
          partnerAppId: ctx.partnerAppId,
          requestId: ctx.requestId,
        },
        parsed.data
      );

      return apiV1Success(res.account, {
        status: res.created ? 201 : 200,
        requestId: ctx.requestId,
      });
    }
  );
}
