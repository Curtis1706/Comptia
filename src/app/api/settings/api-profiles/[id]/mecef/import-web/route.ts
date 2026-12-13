import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import {
  successJson,
  errorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { ApiFiscalProfileService } from "@/lib/services/api-fiscal-profile.service";

export const maxDuration = 60;

/**
 * POST /api/settings/api-profiles/[id]/mecef/import-web
 * Reprise explicite en 1 clic du jeton Ceilow web lorsque l'IFU correspond.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { id } = await context.params;

  try {
    const profile = await ApiFiscalProfileService.importWebMecefToken({
      ownerCompanyId: check.user.company_id,
      userId: check.user.id,
      profileId: id,
    });

    return successJson(
      { profile },
      "Jeton e-MECeF de Ceilow web copie dans ce profil API avec succes."
    );
  } catch (err) {
    if (err instanceof ApiV1DomainError) {
      return errorResponse(err.message, err.status, {
        error_code: err.errorCode,
        ...(err.details || {}),
      });
    }
    return handleServiceError(err);
  }
}
