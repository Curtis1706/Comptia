import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { successJson, handleServiceError } from "@/lib/api-response";
import { InvoiceService } from "@/lib/services/invoice.service";
import { assertPlanQuotaAvailable } from "@/lib/services/plan-entitlements.service";

export const maxDuration = 60;

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const permCheck = await requirePermission(req, "invoices", "write");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const companyMecef = await prisma.company.findUnique({
      where: { id: user.company_id },
      select: { mecef_token_encrypted: true, is_sandbox_tenant: true },
    });
    const canNormalize = Boolean(
      companyMecef?.mecef_token_encrypted || companyMecef?.is_sandbox_tenant
    );

    if (canNormalize) {
      const quotaCheck = await assertPlanQuotaAvailable(
        user.company_id,
        "certified_invoices_per_month",
        { userId: user.id, userRole: user.role, module: "invoices" }
      );
      if (!quotaCheck.ok) return quotaCheck.response;
    }

    const result = await InvoiceService.convertQuoteToInvoice(
      {
        companyId: user.company_id,
        environment: "live",
        actorType: "user",
        userId: user.id,
      },
      id,
      {
        auto_normalize: canNormalize,
        normalization_mode: "sync",
        requireCompanyMecefTokenInLive: true,
      }
    );

    return successJson(
      result.invoice,
      canNormalize
        ? `Devis converti en facture ${result.invoice?.reference || ""} avec succès.`
        : `Devis converti en facture brouillon ${result.invoice?.reference || ""}. Configurez votre jeton e-MECeF dans Paramètres pour la certifier auprès de la DGI.`,
      201
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
