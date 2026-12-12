import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { MecefRetrySchema } from "@/lib/admin/mecef-validators";
import { executeMecefInvoiceRetry } from "@/lib/admin/mecef-retry-service";
import { AdminAuditAction } from "@prisma/client";

/**
 * POST /api/admin/mecef/retry
 * Retransmission unitaire d'une facture en souffrance vers la DGI.
 * Permission requise : mecef:retry
 */
export const POST = withAdmin("mecef:retry", async (req: NextRequest, { admin }) => {
  const body = await req.json().catch(() => null);
  const parsed = MecefRetrySchema.safeParse(body);
  if (!parsed.success) {
    return adminErrorResponse(
      "Paramètres invalides : " + parsed.error.errors.map((e) => e.message).join(", "),
      400
    );
  }

  const { invoiceId, reason } = parsed.data;

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: {
      id: true,
      reference: true,
      mecef_status: true,
      company_id: true,
    },
  });

  if (!invoice) {
    return adminErrorResponse("Facture introuvable", 404);
  }

  if (invoice.mecef_status === "normalized") {
    return adminErrorResponse("Cette facture est déjà certifiée par la DGI", 409);
  }

  const result = await executeMecefInvoiceRetry(invoiceId);

  // Journalisation d'audit atomique
  await runAdminMutation(
    admin.id,
    AdminAuditAction.MECEF_RETRY_TRANSMISSION,
    "invoice",
    invoiceId,
    async () => result,
    {
      previous_state: { mecef_status: invoice.mecef_status },
      new_state: {
        mecef_status: result.status === "normalized" ? "normalized" : "verification_failed",
        outcome: result.status,
        detail: result.detail,
      },
      reason,
      req,
    }
  );

  if (result.status === "normalized") {
    return adminSuccessResponse(result, result.detail);
  }

  return adminErrorResponse(
    `Échec de la retransmission : ${result.detail}`,
    result.status === "skipped" ? 409 : 502,
    result
  );
});
