import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, errorResponse, handleServiceError } from "@/lib/api-response";
import { WebhookOutboxService } from "@/lib/services/webhook-outbox.service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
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

    const delivery = await WebhookOutboxService.sendTestPing(ep.company_id, ep.id);
    return successJson(delivery, "Evenement test webhook.ping envoye");
  } catch (err) {
    return handleServiceError(err);
  }
}
