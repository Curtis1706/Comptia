import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import {
  successJson,
  errorResponse,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { ApiProfilePreSaveMecefTestSchema } from "@/lib/validators/api-profiles";
import { ApiFiscalProfileService } from "@/lib/services/api-fiscal-profile.service";

export const maxDuration = 60;

/**
 * POST /api/settings/api-profiles/mecef-test
 * Test pre-enregistrement (Wizard etape 2) : verifie que le jeton repond et appartient a l'IFU saisi.
 */
export async function POST(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;

  try {
    const body = await req.json().catch(() => null);
    const parsed = ApiProfilePreSaveMecefTestSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const res = await ApiFiscalProfileService.preSaveTestMecef({
      companyId: check.user.company_id,
      ifu: parsed.data.ifu,
      token: parsed.data.mecef_token,
      mode: parsed.data.mecef_mode,
    });

    return successJson(
      res,
      res.nim
        ? `Jeton compatible avec l'IFU ${res.ifu} (NIM detecte : ${res.nim}).`
        : `Jeton compatible avec l'IFU ${res.ifu}.`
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
