import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { WebhookOutboxService } from "@/lib/services/webhook-outbox.service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["webhooks:write"], routeName: "/api/v1/webhooks/[id]/test" },
    async (ctx) => {
      const delivery = await WebhookOutboxService.sendTestPing(ctx.companyId, id);
      return apiV1Success(delivery, { requestId: ctx.requestId });
    }
  );
}
