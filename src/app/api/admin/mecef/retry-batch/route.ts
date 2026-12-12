import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { MecefRetryBatchSchema } from "@/lib/admin/mecef-validators";
import { executeMecefInvoiceRetry, RetryInvoiceResult } from "@/lib/admin/mecef-retry-service";
import { AdminAuditAction } from "@prisma/client";

// Délai de 200 ms entre les requêtes (débit max 5 requêtes / seconde vers l'API DGI)
const RATE_LIMIT_DELAY_MS = 200;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * POST /api/admin/mecef/retry-batch
 * Retransmission par lot (1 à 100 factures) avec limitation de débit vers la DGI.
 * Permission requise : mecef:retry
 */
export const POST = withAdmin("mecef:retry", async (req: NextRequest, { admin }) => {
  const body = await req.json().catch(() => null);
  const parsed = MecefRetryBatchSchema.safeParse(body);
  if (!parsed.success) {
    return adminErrorResponse(
      "Paramètres invalides : " + parsed.error.errors.map((e) => e.message).join(", "),
      400
    );
  }

  const { invoiceIds, reason } = parsed.data;

  // Dédoublonnage des IDs dans la requête
  const uniqueIds = Array.from(new Set(invoiceIds));
  const results: RetryInvoiceResult[] = [];

  for (let i = 0; i < uniqueIds.length; i++) {
    const invId = uniqueIds[i];

    // Limitation de débit séquentielle vers la DGI
    if (i > 0) {
      await sleep(RATE_LIMIT_DELAY_MS);
    }

    try {
      const res = await executeMecefInvoiceRetry(invId);
      results.push(res);

      // Audit individuel par facture si le lot contient <= 10 éléments
      if (uniqueIds.length <= 10) {
        await runAdminMutation(
          admin.id,
          AdminAuditAction.MECEF_RETRY_TRANSMISSION,
          "invoice",
          invId,
          async () => res,
          {
            previous_state: { action: "BATCH_ITEM_RETRY" },
            new_state: { status: res.status, detail: res.detail },
            reason: `[Lot de ${uniqueIds.length}] ${reason}`,
            req,
          }
        );
      }
    } catch (err: any) {
      results.push({
        invoiceId: invId,
        reference: "Erreur",
        status: "still_failing",
        detail: err.message || "Erreur inattendue",
      });
    }
  }

  const normalizedCount = results.filter((r) => r.status === "normalized").length;
  const failingCount = results.filter((r) => r.status === "still_failing").length;
  const skippedCount = results.filter((r) => r.status === "skipped").length;

  // Audit global du lot
  await runAdminMutation(
    admin.id,
    AdminAuditAction.MECEF_RETRY_TRANSMISSION,
    "system",
    "mecef_batch_retry",
    async () => ({ total: uniqueIds.length, normalizedCount, failingCount, skippedCount }),
    {
      previous_state: { requested_count: uniqueIds.length },
      new_state: {
        total: uniqueIds.length,
        normalized: normalizedCount,
        still_failing: failingCount,
        skipped: skippedCount,
        invoice_ids: uniqueIds,
      },
      reason,
      req,
    }
  );

  return adminSuccessResponse({
    total: uniqueIds.length,
    summary: {
      normalized: normalizedCount,
      still_failing: failingCount,
      skipped: skippedCount,
    },
    items: results,
  });
});
