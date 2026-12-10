import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, errorResponse, handleServiceError } from "@/lib/api-response";
import { WebhookOutboxService } from "@/lib/services/webhook-outbox.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;
  const { id } = await context.params;

  try {
    const ep = await prisma.webhookEndpoint.findFirst({
      where: {
        id,
        OR: [
          { company_id: user.company_id },
          { company: { parent_company_id: user.company_id } },
        ],
      },
    });
    if (!ep) return errorResponse("Endpoint webhook introuvable", 404);

    const { searchParams } = new URL(req.url);
    const cursor = searchParams.get("cursor") || undefined;
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "30", 10) || 30));

    const res = await WebhookOutboxService.listDeliveries({
      companyId: ep.company_id,
      endpointId: ep.id,
      cursor,
      limit,
    });
    return successJson(res);
  } catch (err) {
    return handleServiceError(err);
  }
}
