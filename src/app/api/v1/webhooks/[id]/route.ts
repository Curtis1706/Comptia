import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { WebhookOutboxService } from "@/lib/services/webhook-outbox.service";

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["webhooks:write"], routeName: "/api/v1/webhooks/[id]" },
    async (ctx) => {
      await WebhookOutboxService.deleteEndpoint(ctx.companyId, id);
      return apiV1Success({ deleted: true, id }, { requestId: ctx.requestId });
    }
  );
}
