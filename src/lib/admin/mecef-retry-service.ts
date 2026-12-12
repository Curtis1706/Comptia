import { prisma } from "@/lib/prisma";
import { normalizeInvoice, confirmInvoice, getMecefConfig } from "@/lib/mecef";

export interface RetryInvoiceResult {
  invoiceId: string;
  reference: string;
  status: "normalized" | "still_failing" | "skipped";
  detail: string;
}

/**
 * Retransmet une facture unitaire vers la DGI en réutilisant le pipeline existant.
 * Respecte les verrous d'idempotence et met à jour la facture en base.
 */
export async function executeMecefInvoiceRetry(
  invoiceId: string
): Promise<RetryInvoiceResult> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      lines: true,
      client: true,
      company: true,
      created_by_user: true,
    },
  });

  if (!invoice) {
    return {
      invoiceId,
      reference: "Inconnue",
      status: "skipped",
      detail: "Facture introuvable en base de données",
    };
  }

  // Idempotence : si déjà normalisée, skip immédiat
  if (invoice.mecef_status === "normalized") {
    return {
      invoiceId: invoice.id,
      reference: invoice.reference,
      status: "skipped",
      detail: "Cette facture est déjà certifiée par la DGI",
    };
  }

  if (invoice.type === "quote") {
    return {
      invoiceId: invoice.id,
      reference: invoice.reference,
      status: "skipped",
      detail: "Un devis ne peut pas faire l'objet d'une certification DGI",
    };
  }

  const config = getMecefConfig();

  try {
    // Cas 1 : UID existant -> appel direct de confirmInvoice
    if (invoice.mecef_uid && config.mode !== "simulation") {
      try {
        const confirmRes = await confirmInvoice(invoice.mecef_uid, {
          company_id: invoice.company_id,
          invoice_id: invoice.id,
        });

        await prisma.invoice.update({
          where: { id: invoice.id },
          data: {
            mecef_status: "normalized",
            mecef_dgi_code: confirmRes.codeMECeFDGI,
            mecef_qr_code: confirmRes.qrCode,
            mecef_nim: confirmRes.nim || config.nim,
            mecef_counters: confirmRes.counters,
            mecef_datetime: new Date(),
          },
        });

        return {
          invoiceId: invoice.id,
          reference: invoice.reference,
          status: "normalized",
          detail: `Facture confirmée avec succès (Code DGI: ${confirmRes.codeMECeFDGI})`,
        };
      } catch (confirmError: any) {
        console.warn(
          `[MECeF Retry Service] Échec confirmInvoice UID ${invoice.mecef_uid}, tentative re-normalisation complète :`,
          confirmError.message
        );
      }
    }

    // Cas 2 : Re-création complète (POST + PUT)
    const result = await normalizeInvoice(invoice as any, {
      company_id: invoice.company_id,
      invoice_id: invoice.id,
    });

    // Enregistrement des éléments de sécurité
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        mecef_status: "normalized",
        mecef_dgi_code: result.codeMECeFDGI,
        mecef_qr_code: result.qrCode,
        mecef_nim: result.nim,
        mecef_counters: result.counters,
        mecef_datetime: new Date(),
      },
    });

    return {
      invoiceId: invoice.id,
      reference: invoice.reference,
      status: "normalized",
      detail: `Facture normalisée avec succès auprès de la DGI (${result.codeMECeFDGI})`,
    };
  } catch (err: any) {
    console.error(`[MECeF Retry Service] Erreur lors de la retransmission ${invoice.id}:`, err);
    await prisma.invoice
      .update({
        where: { id: invoice.id },
        data: { mecef_status: "verification_failed" },
      })
      .catch(() => {});

    return {
      invoiceId: invoice.id,
      reference: invoice.reference,
      status: "still_failing",
      detail: err.message || "Échec de la retransmission e-MECeF",
    };
  }
}
