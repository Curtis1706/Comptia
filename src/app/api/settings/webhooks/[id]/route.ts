import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, errorResponse, handleServiceError } from "@/lib/api-response";
import { WebhookOutboxService } from "@/lib/services/webhook-outbox.service";
import { logAction } from "@/lib/audit";

async function resolveOwnerEndpointTarget(liveCompanyId: string, endpointId: string) {
  const direct = await prisma.webhookEndpoint.findFirst({
    where: { id: endpointId, company_id: liveCompanyId },
  });
  if (direct) return direct;

  const sandbox = await prisma.company.findUnique({
    where: { parent_company_id: liveCompanyId },
    select: { id: true },
  });
  if (!sandbox) return null;

  return prisma.webhookEndpoint.findFirst({
    where: { id: endpointId, company_id: sandbox.id },
  });
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;
  const { id } = await context.params;

  try {
    const ep = await resolveOwnerEndpointTarget(user.company_id, id);
    if (!ep) return errorResponse("Endpoint webhook introuvable", 404);

    await WebhookOutboxService.deleteEndpoint(ep.company_id, ep.id);

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "DELETE",
      resource: "WebhookEndpoint",
      resource_id: ep.id,
      old_data: { url: ep.url, environment: ep.environment },
    });

    return successJson({ deleted: true, id: ep.id }, "Endpoint webhook supprime");
  } catch (err) {
    return handleServiceError(err);
  }
}
