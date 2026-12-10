import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, handleServiceError } from "@/lib/api-response";
import { PartnerOAuthService } from "@/lib/services/partner-oauth.service";

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;
  const { id } = await context.params;

  try {
    const revoked = await PartnerOAuthService.revokeCompanyLink(user.company_id, id, user.id);
    return successJson(revoked, "Acces de l'application partenaire revoque immediatement");
  } catch (err) {
    return handleServiceError(err);
  }
}
