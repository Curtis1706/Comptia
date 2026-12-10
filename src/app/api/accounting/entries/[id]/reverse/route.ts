import { requirePermission } from "@/lib/require-permission";
import { successJson, handleServiceError } from "@/lib/api-response";
import { AccountingService } from "@/lib/services/accounting.service";

/**
 * POST /api/accounting/entries/[id]/reverse
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const permCheck = await requirePermission(req, "accounting_entries", "write");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const reversed = await AccountingService.reverseEntry(
      {
        companyId: user.company_id,
        environment: "live",
        actorType: "user",
        userId: user.id,
      },
      id
    );

    return successJson(
      reversed,
      `Écriture extournée avec succès sous la référence ${reversed.reference}`
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
