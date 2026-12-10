import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, errorResponse, handleServiceError } from "@/lib/api-response";
import { WebhookOutboxService } from "@/lib/services/webhook-outbox.service";

export async function POST(
  req: Request,
  context: { params: Promise<{ deliveryId: string }> }
) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;
  const { deliveryId } = await context.params;

  try {
    const delivery = await prisma.webhookDelivery.findFirst({
      where: {
        id: deliveryId,
        OR: [
          { company_id: user.company_id },
          { company: { parent_company_id: user.company_id } },
        ],
      },
    });
    if (!delivery) return errorResponse("Livraison webhook introuvable", 404);

    const updated = await WebhookOutboxService.retryDelivery(delivery.company_id, delivery.id);
    return successJson(updated, "Livraison webhook relancee");
  } catch (err) {
    return handleServiceError(err);
  }
}
