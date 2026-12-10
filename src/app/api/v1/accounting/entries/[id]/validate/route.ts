import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { AccountingService } from "@/lib/services/accounting.service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["accounting:validate"], routeName: "/api/v1/accounting/entries/[id]/validate" },
    async (ctx) => {
      const updated = await AccountingService.validateEntry(
        {
          companyId: ctx.companyId,
          environment: ctx.environment,
          actorType: ctx.actorType,
          apiKeyId: ctx.apiKeyId,
          partnerAppId: ctx.partnerAppId,
          requestId: ctx.requestId,
        },
        id
      );

      return apiV1Success(updated, { requestId: ctx.requestId });
    }
  );
}
