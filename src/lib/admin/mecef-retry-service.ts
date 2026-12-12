import { prisma } from "@/lib/prisma";
import { MecefStateMachineService } from "@/lib/services/mecef-state-machine.service";

export interface RetryInvoiceResult {
  invoiceId: string;
  reference: string;
  status: "normalized" | "still_failing" | "skipped";
  detail: string;
}

/**
 * Retransmet une facture unitaire vers la DGI via la machine d'etat unifiee.
 * Respecte les verrous anti-doublon (mecef_uid) et l'isolation sandbox/live.
 */
export async function executeMecefInvoiceRetry(
  invoiceId: string
): Promise<RetryInvoiceResult> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: {
      id: true,
      company_id: true,
      reference: true,
      type: true,
      mecef_status: true,
      mecef_state: true,
      company: {
        select: {
          is_sandbox_tenant: true,
        },
      },
    },
  });

  if (!invoice) {
    return {
      invoiceId,
      reference: "Inconnue",
      status: "skipped",
      detail: "Facture introuvable en base de donnees",
    };
  }

  if (invoice.mecef_status === "normalized" || invoice.mecef_state === "confirmed") {
    return {
      invoiceId: invoice.id,
      reference: invoice.reference,
      status: "skipped",
      detail: "Cette facture est deja certifiee par la DGI",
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

  try {
    const outcome = await MecefStateMachineService.normalizeInvoiceWithStateMachine({
      companyId: invoice.company_id,
      invoiceId: invoice.id,
      environment: invoice.company.is_sandbox_tenant ? "test" : "live",
      mode: "sync",
      requireCompanyTokenInLive: !invoice.company.is_sandbox_tenant,
    });

    if (outcome.state === "confirmed" || outcome.invoice?.mecef_status === "normalized") {
      const code = outcome.invoice?.mecef_dgi_code ?? "";
      return {
        invoiceId: invoice.id,
        reference: invoice.reference,
        status: "normalized",
        detail: code
          ? `Facture normalisee avec succes aupres de la DGI (${code})`
          : "Facture normalisee avec succes aupres de la DGI",
      };
    }

    return {
      invoiceId: invoice.id,
      reference: invoice.reference,
      status: "still_failing",
      detail:
        outcome.invoice?.mecef_last_error ||
        `Certification en attente ou en echec (etat: ${outcome.state})`,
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
      detail: err.message || "Echec de la retransmission e-MECeF",
    };
  }
}
