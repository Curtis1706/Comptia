import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { V1AccountBatchSchema } from "@/lib/validators/api-v1";
import { AccountingService } from "@/lib/services/accounting.service";

export async function POST(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["accounts:write"], routeName: "/api/v1/accounts/batch" },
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

      const parsed = V1AccountBatchSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Lot de comptes SYSCOHADA invalide (max 100)",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const results = [];
      for (const item of parsed.data.items) {
        const res = await AccountingService.createAccount(
          {
            companyId: ctx.companyId,
            environment: ctx.environment,
            actorType: ctx.actorType,
            apiKeyId: ctx.apiKeyId,
            partnerAppId: ctx.partnerAppId,
            requestId: ctx.requestId,
          },
          item
        );
        results.push({ code: res.account.code, id: res.account.id, created: res.created });
      }

      return apiV1Success(
        {
          processed: parsed.data.items.length,
          results,
        },
        { status: 201, requestId: ctx.requestId }
      );
    }
  );
}
