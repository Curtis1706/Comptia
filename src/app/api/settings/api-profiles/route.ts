import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import {
  successJson,
  errorResponse,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { ApiProfileCreateSchema } from "@/lib/validators/api-profiles";
import { ApiFiscalProfileService } from "@/lib/services/api-fiscal-profile.service";
import { sendApiProfileCreatedAdminEmail } from "@/lib/email";
import { logger } from "@/lib/observability/logger";

/**
 * GET /api/settings/api-profiles
 * Liste des etablissements et filiales API du compte + contexte reprise jeton web.
 */
export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;

  try {
    const data = await ApiFiscalProfileService.listProfilesForOwner(
      check.user.company_id
    );
    return successJson(data);
  } catch (err) {
    if (err instanceof ApiV1DomainError) {
      return errorResponse(err.message, err.status);
    }
    return handleServiceError(err);
  }
}

/**
 * POST /api/settings/api-profiles
 * Creation d'un nouvel etablissement (IFU dedie) ou d'une filiale (meme IFU).
 */
export async function POST(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const body = await req.json().catch(() => null);
    const parsed = ApiProfileCreateSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const company = await prisma.company.findUnique({
      where: { id: user.company_id },
      select: { name: true, ifu: true, is_sandbox_tenant: true },
    });
    if (!company || company.is_sandbox_tenant) {
      return errorResponse("Entreprise principale introuvable", 404);
    }

    const created = await ApiFiscalProfileService.createProfile({
      ownerCompanyId: user.company_id,
      userId: user.id,
      input: parsed.data,
    });

    const notifyAdmin = async () => {
      try {
        const emailRes = await sendApiProfileCreatedAdminEmail({
          ownerCompanyName: company.name,
          ownerCompanyIfu: company.ifu,
          profileName: created.name,
          branchName: created.branch_name,
          profileIfu: created.ifu,
          billingStatus: created.billing_status,
          createdByName: user.name,
          createdByEmail: user.email,
        });
        if (!emailRes.ok) {
          logger.error("admin_alert.api_profile_created_failed", {
            company_id: user.company_id,
            profile_id: created.id,
            reason: emailRes.error,
          });
        }
      } catch (err) {
        logger.error("admin_alert.api_profile_created_exception", {
          company_id: user.company_id,
          profile_id: created.id,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    };
    try {
      after(notifyAdmin);
    } catch {
      void notifyAdmin();
    }

    return successJson(
      { profile: created },
      "Profil fiscal API cree et verifie aupres de la DGI.",
      201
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
