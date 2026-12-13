import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import {
  successJson,
  errorResponse,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { V1PublicLinkCreateSchema } from "@/lib/validators/api-v1";
import { ApiPublicLinkService } from "@/lib/services/api-public-link.service";

/**
 * POST /api/settings/api-invoices/[id]/public-link
 * Genere un lien public temporaire depuis l'historique API (session NextAuth).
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
    const parsed = V1PublicLinkCreateSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const sandbox = await prisma.company.findUnique({
      where: { parent_company_id: check.user.company_id },
      select: { id: true },
    });

    const inv = await prisma.invoice.findFirst({
      where: {
        id,
        company_id: {
          in: sandbox ? [check.user.company_id, sandbox.id] : [check.user.company_id],
        },
      },
      select: { id: true, company_id: true, fiscal_profile_id: true },
    });

    if (!inv) {
      return errorResponse("Facture API introuvable", 404);
    }

    const origin = new URL(req.url).origin;
    const res = await ApiPublicLinkService.createLink({
      companyId: inv.company_id,
      invoiceId: inv.id,
      fiscalProfileId: inv.fiscal_profile_id,
      format: parsed.data.format,
      expiresInMinutes: parsed.data.expires_in_minutes,
      origin,
    });

    return successJson(res, "Lien public temporaire genere (valable 7 jours).", 201);
  } catch (err) {
    if (err instanceof ApiV1DomainError) {
      return errorResponse(err.message, err.status);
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
    const linkId = new URL(req.url).searchParams.get("link_id") || "";
    if (!linkId) {
      return errorResponse("Parametre link_id requis", 422);
    }

    const sandbox = await prisma.company.findUnique({
      where: { parent_company_id: check.user.company_id },
      select: { id: true },
    });
    const inv = await prisma.invoice.findFirst({
      where: {
        id,
        company_id: {
          in: sandbox ? [check.user.company_id, sandbox.id] : [check.user.company_id],
        },
      },
      select: { id: true, company_id: true, fiscal_profile_id: true },
    });
    if (!inv) {
      return errorResponse("Facture API introuvable", 404);
    }

    const res = await ApiPublicLinkService.revokeLink({
      companyId: inv.company_id,
      invoiceId: inv.id,
      linkId,
      fiscalProfileId: inv.fiscal_profile_id,
    });

    return successJson(res, "Lien public revoque.");
  } catch (err) {
    if (err instanceof ApiV1DomainError) {
      return errorResponse(err.message, err.status);
    }
    return handleServiceError(err);
  }
}
