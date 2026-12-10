import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, handleServiceError } from "@/lib/api-response";
import { PartnerOAuthService } from "@/lib/services/partner-oauth.service";

export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const links = await PartnerOAuthService.listCompanyLinks(user.company_id);
    return successJson(links);
  } catch (err) {
    return handleServiceError(err);
  }
}
