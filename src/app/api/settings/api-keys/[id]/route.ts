import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, errorResponse, handleServiceError } from "@/lib/api-response";
import { logAction } from "@/lib/audit";

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;
  const { id } = await context.params;

  try {
    const existing = await prisma.apiKey.findFirst({
      where: { id, company_id: user.company_id },
    });
    if (!existing) {
      return errorResponse("Cle API introuvable", 404);
    }

    if (existing.revoked_at) {
      return successJson({ id: existing.id, revoked_at: existing.revoked_at }, "Cle deja revoquee");
    }

    const revoked = await prisma.apiKey.update({
      where: { id: existing.id },
      data: { revoked_at: new Date() },
      select: { id: true, name: true, prefix: true, revoked_at: true },
    });

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "DELETE",
      resource: "ApiKey",
      resource_id: revoked.id,
      old_data: { prefix: revoked.prefix, name: revoked.name },
      new_data: { revoked_at: revoked.revoked_at },
    });

    return successJson(revoked, "Cle API revoquee immediatement");
  } catch (err) {
    return handleServiceError(err);
  }
}
