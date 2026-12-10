import { requirePermission } from "@/lib/require-permission";
import { successJson, handleServiceError } from "@/lib/api-response";
import { AccountingService } from "@/lib/services/accounting.service";

/**
 * POST /api/accounting/entries/[id]/validate
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const permCheck = await requirePermission(req, "accounting_entries", "validate");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const updated = await AccountingService.validateEntry(
      {
        companyId: user.company_id,
        environment: "live",
        actorType: "user",
        userId: user.id,
      },
      id
    );

    return successJson(updated, "Écriture validée définitivement");
  } catch (err) {
    return handleServiceError(err);
  }
}
