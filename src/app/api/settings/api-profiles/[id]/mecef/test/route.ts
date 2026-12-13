import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import {
  successJson,
  errorResponse,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { ApiProfileMecefTestSchema } from "@/lib/validators/api-profiles";
import { ApiFiscalProfileService } from "@/lib/services/api-fiscal-profile.service";

export const maxDuration = 60;

/**
 * POST /api/settings/api-profiles/[id]/mecef/test
 * Teste la connexion e-MECeF DGI d'un profil enregistre et verifie l'IFU.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { id } = await context.params;

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = ApiProfileMecefTestSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const res = await ApiFiscalProfileService.testSavedProfileConnection({
      ownerCompanyId: check.user.company_id,
      profileId: id,
      mecefToken: parsed.data.mecef_token,
      mecefMode: parsed.data.mecef_mode,
      ifuOverride: parsed.data.ifu,
    });

    return successJson(
      res,
      res.nim
        ? `Connexion DGI validee (NIM detecte : ${res.nim}).`
        : "Connexion DGI validee et IFU conforme."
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
