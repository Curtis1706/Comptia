import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import {
  successJson,
  errorResponse,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { UpdateThirdPartySchema } from "@/lib/validators";
import { logAction } from "@/lib/audit";
import { ThirdPartyService } from "@/lib/services/third-party.service";

/** GET /api/third-parties/[id] — Detail + computed balance */
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const permCheck = await requirePermission(req, "third_parties", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const tp = await ThirdPartyService.getById(user.company_id, id);
    return successJson(tp);
  } catch (err) {
    return handleServiceError(err);
  }
}

/** PUT /api/third-parties/[id] */
export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const permCheck = await requirePermission(req, "third_parties", "write");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const body = await req.json();
    const parsed = UpdateThirdPartySchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const updated = await ThirdPartyService.update(
      {
        companyId: user.company_id,
        actorType: "user",
        userId: user.id,
      },
      id,
      parsed.data
    );

    return successJson(updated, "Tiers mis à jour");
  } catch (err) {
    return handleServiceError(err);
  }
}

/** DELETE /api/third-parties/[id] — Soft delete */
export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const permCheck = await requirePermission(req, "third_parties", "full");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const tp = await prisma.thirdParty.findFirst({
      where: { id, company_id: user.company_id },
    });
    if (!tp) return errorResponse("Tiers introuvable", 404);

    const invoicesCount = await prisma.invoice.count({
      where: { client_id: id },
    });

    const linesCount = await prisma.journalLine.count({
      where: {
        company_id: user.company_id,
        OR: [
          { third_party: tp.id },
          { third_party: { equals: tp.name, mode: "insensitive" } },
        ],
      },
    });

    if (invoicesCount > 0 || linesCount > 0) {
      return errorResponse(
        "Ce tiers possède des opérations comptables associées. Pour préserver la piste d'audit, désactivez-le au lieu de le supprimer.",
        409
      );
    }

    await prisma.thirdParty.update({
      where: { id },
      data: { is_active: false },
    });

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "DELETE",
      entity: "ThirdParty",
      entity_id: id,
    });

    return successJson(null, "Tiers archivé");
  } catch (err) {
    return handleServiceError(err);
  }
}
