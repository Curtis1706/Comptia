import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1CursorPaginated } from "@/lib/api-v1-response";
import { WebhookOutboxService } from "@/lib/services/webhook-outbox.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["webhooks:read"], routeName: "/api/v1/webhooks/[id]/deliveries" },
    async (ctx) => {
      const { searchParams } = new URL(req.url);
      const cursor = searchParams.get("cursor") || undefined;
      const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));

      const res = await WebhookOutboxService.listDeliveries({
        companyId: ctx.companyId,
        endpointId: id,
        cursor,
        limit,
      });

      return apiV1CursorPaginated(res.items, res.meta, { requestId: ctx.requestId });
    }
  );
}
