import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import {
  successJson,
  errorResponse,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { ApiProfileUpdateSchema } from "@/lib/validators/api-profiles";
import { ApiFiscalProfileService } from "@/lib/services/api-fiscal-profile.service";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { id } = await context.params;

  try {
    const list = await ApiFiscalProfileService.listProfilesForOwner(
      check.user.company_id
    );
    const profile = list.profiles.find((p) => p.id === id);
    if (!profile) {
      return errorResponse("Profil fiscal introuvable", 404);
    }
    return successJson({ profile });
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { id } = await context.params;

  try {
    const body = await req.json().catch(() => null);
    const parsed = ApiProfileUpdateSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const updated = await ApiFiscalProfileService.updateProfile({
      ownerCompanyId: check.user.company_id,
      userId: check.user.id,
      profileId: id,
      patch: parsed.data,
    });

    return successJson({ profile: updated }, "Profil fiscal mis a jour.");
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

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { id } = await context.params;

  try {
    const exists = await prisma.apiFiscalProfile.findFirst({
      where: { id, owner_company_id: check.user.company_id },
      select: { id: true },
    });
    if (!exists) {
      return errorResponse("Profil fiscal introuvable", 404);
    }

    const res = await ApiFiscalProfileService.deleteProfile({
      ownerCompanyId: check.user.company_id,
      userId: check.user.id,
      profileId: id,
    });
    return successJson(res, "Profil fiscal supprime.");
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
