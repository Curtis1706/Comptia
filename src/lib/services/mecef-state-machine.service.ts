import type { ApiEnvironment, MecefLifecycleState } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  buildMecefInvoicePayload,
  cancelInvoice,
  confirmInvoice,
  generateSimulatedSecurityElements,
  getInfoStatus,
  getInvoiceDetails,
  getInvoiceTypes,
  getPaymentTypes,
  getTaxGroups,
  parseMecefDateTime,
  postInvoice,
  renderMecefQrDataUrl,
  resolveCompanyMecefConfig,
  resolveFiscalProfileMecefConfig,
  verifyDgiTokenAgainstIfu,
  type MecefSecurityElements,
} from "@/lib/mecef";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { logger } from "@/lib/observability/logger";
import { AccountingService } from "@/lib/services/accounting.service";
import { PdfService } from "@/lib/services/pdf.service";
import { enqueueWebhookEvent, triggerWebhookDispatchAfterCommit } from "@/lib/services/webhook-outbox.service";
import {
  recordCertifiedApiInvoice,
  recordProfileCertifiedInvoice,
} from "@/lib/services/api-usage.service";
import { sendMecefAlertEmail } from "@/lib/email";

const SYNC_BUDGET_MS = 15_000;

export interface NormalizationOutcome {
  state: MecefLifecycleState;
  invoice: any;
  timedOutOrAsync: boolean;
}

export class MecefStateMachineService {
  /**
   * Teste la connexion DGI e-MECeF d'une entreprise et met a jour automatiquement son NIM et sa date de verification.
   */
  static async testCompanyConnection(
    companyId: string,
    options?: { requireCompanyToken?: boolean }
  ) {
    const config = await resolveCompanyMecefConfig(companyId, {
      requireCompanyToken: options?.requireCompanyToken,
    });

    if (config.mode === "simulation") {
      const nim = config.nim || "TS01000001";
      const now = new Date();
      await prisma.company.update({
        where: { id: companyId },
        data: {
          mecef_nim_configured: nim,
          mecef_verified_at: now,
        },
      });
      return {
        status: {
          status: true,
          version: "SIMULATION-1.0",
          ifu: config.ifu,
          nim,
          tokenValid: now.toISOString(),
        },
        nim,
        mode: "simulation",
        verified_at: now.toISOString(),
      };
    }

    try {
      const [status, invoiceTypes, taxGroups, paymentTypes] = await Promise.all([
        getInfoStatus(companyId, config),
        getInvoiceTypes(companyId, config).catch(() => null),
        getTaxGroups(companyId, config).catch(() => null),
        getPaymentTypes(companyId, config).catch(() => null),
      ]);

      const detectedIfu = String(status?.ifu || "")
        .trim()
        .replace(/\s+/g, "");
      const expectedIfu = String(config.ifu || "")
        .trim()
        .replace(/\s+/g, "");
      if (
        config.mode === "production" &&
        detectedIfu &&
        expectedIfu &&
        detectedIfu !== expectedIfu
      ) {
        const mismatchErr = await verifyDgiTokenAgainstIfu({
          token: config.token,
          mode: "production",
          expectedIfu,
          companyId,
        }).catch((e) => e);
        throw new ApiV1DomainError(
          mismatchErr?.message ||
            `Discordance IFU : le jeton correspond a l'IFU ${detectedIfu} au lieu de ${expectedIfu}.`,
          "MECEF_IFU_MISMATCH",
          422,
          undefined,
          mismatchErr?.details
        );
      }

      const detectedNim =
        status?.nim ||
        status?.emcfList?.[0]?.nim ||
        config.nim ||
        null;
      const now = new Date();

      await prisma.company.update({
        where: { id: companyId },
        data: {
          ...(detectedNim ? { mecef_nim_configured: String(detectedNim) } : {}),
          mecef_verified_at: now,
        },
      });

      return {
        status,
        invoiceTypes,
        taxGroups,
        paymentTypes,
        nim: detectedNim,
        mode: config.mode,
        verified_at: now.toISOString(),
      };
    } catch (err: any) {
      if (err?.code === "MECEF_NOT_CONFIGURED") {
        throw new ApiV1DomainError(err.message, "MECEF_NOT_CONFIGURED", 422);
      }
      throw new ApiV1DomainError(
        err?.message || "Impossible de joindre le serveur DGI e-MECeF",
        "MECEF_DGI_ERROR",
        502
      );
    }
  }

  /**
   * Lance la certification e-MECeF en mode synchrone (budget 15s) ou asynchrone.
   * Respecte la regle d'or anti-doublon : si mecef_uid est deja present, passe par retry/reconciliation.
   */
  static async normalizeInvoiceWithStateMachine(params: {
    companyId: string;
    invoiceId: string;
    environment: ApiEnvironment;
    mode?: "sync" | "async";
    requireCompanyTokenInLive?: boolean;
  }): Promise<NormalizationOutcome> {
    const invoice = await prisma.invoice.findFirst({
      where: { id: params.invoiceId, company_id: params.companyId },
      include: {
        lines: true,
        client: true,
        company: true,
        fiscal_profile: true,
        created_by_user: true,
      },
    });

    if (!invoice) {
      throw new ApiV1DomainError("Facture introuvable", "RESOURCE_NOT_FOUND", 404);
    }
    if (invoice.type === "quote") {
      throw new ApiV1DomainError(
        "Une proforma (devis) ne peut pas etre normalisee aupres de la DGI",
        "VALIDATION_ERROR",
        422
      );
    }
    if (invoice.mecef_state === "confirmed" || invoice.mecef_status === "normalized") {
      return { state: "confirmed", invoice, timedOutOrAsync: false };
    }

    // Verification configuration AVANT de marquer en cours
    let config;
    try {
      const requireToken =
        params.requireCompanyTokenInLive && !invoice.company.is_sandbox_tenant;
      config =
        invoice.fiscal_profile_id && !invoice.company.is_sandbox_tenant
          ? await resolveFiscalProfileMecefConfig(invoice.fiscal_profile_id, {
              requireCompanyToken: requireToken,
            })
          : await resolveCompanyMecefConfig(params.companyId, {
              requireCompanyToken: requireToken,
            });
    } catch (err: any) {
      throw new ApiV1DomainError(
        err.message || "Configuration e-MECeF manquante",
        "MECEF_NOT_CONFIGURED",
        422
      );
    }

    // En mode asynchrone explicite : figer en "submitting" et laisser le worker cron ou /retry-mecef executer
    if (params.mode === "async") {
      const updated = await prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          status: invoice.status === "draft" ? "sent" : invoice.status,
          mecef_status: "awaiting_manual_normalization",
          mecef_state: "submitting",
          mecef_attempts: { increment: 1 },
        },
        include: { lines: true, client: true, payments: true },
      });
      return { state: "submitting", invoice: updated, timedOutOrAsync: true };
    }

    // Marquer le debut de tentative et figer le statut facture si brouillon
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        status: invoice.status === "draft" ? "sent" : invoice.status,
        mecef_state: invoice.mecef_uid ? "submitted" : "submitting",
        mecef_last_error: null,
        mecef_attempts: { increment: 1 },
      },
    });

    const deadlineAt = Date.now() + SYNC_BUDGET_MS;

    try {
      let security: MecefSecurityElements;

      if (config.mode === "simulation") {
        const targetType = invoice.type === "credit_note" ? "credit_note" : "invoice";
        const [confirmedSameTypeCount, confirmedTotalCount] = await Promise.all([
          prisma.invoice.count({
            where: {
              company_id: params.companyId,
              id: { not: invoice.id },
              type: targetType,
              mecef_state: "confirmed",
            },
          }),
          prisma.invoice.count({
            where: {
              company_id: params.companyId,
              id: { not: invoice.id },
              type: { in: ["invoice", "credit_note"] },
              mecef_state: "confirmed",
            },
          }),
        ]);

        security = await generateSimulatedSecurityElements({
          invoice,
          nim: config.nim || "TS01000001",
          ifu: invoice.fiscal_profile?.ifu || invoice.company.ifu || config.ifu,
          verificationUrl: config.verificationUrl,
          sequenceNumber: confirmedSameTypeCount + 1,
          totalCounter: confirmedTotalCount + 1,
        });
      } else {
        security = await this.executeDgiTwoStepWithBudget({
          invoice,
          config,
          deadlineAt,
        });
      }

      const confirmed = await this.finalizeConfirmedInvoice({
        companyId: params.companyId,
        environment: params.environment,
        invoice,
        security,
      });

      return { state: "confirmed", invoice: confirmed, timedOutOrAsync: false };
    } catch (err: any) {
      const isTimeoutOrNetwork =
        err?.name === "TimeoutError" ||
        err?.name === "AbortError" ||
        err?.code === "MECEF_TIMEOUT" ||
        err?.code === "MECEF_CONCURRENCY_LIMIT" ||
        !err?.status ||
        Number(err?.status) >= 500;

      // Relire pour savoir si mecef_uid a deja ete recu entre-temps
      const current = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { lines: true, client: true, payments: true },
      });

      if (isTimeoutOrNetwork) {
        const nextState: MecefLifecycleState = current?.mecef_uid ? "submitted" : "unknown";
        const updated = await prisma.invoice.update({
          where: { id: invoice.id },
          data: {
            mecef_state: nextState,
            mecef_status: "awaiting_manual_normalization",
            mecef_last_error: err?.message || "Delai DGI depasse — reconciliation en attente",
          },
          include: { lines: true, client: true, payments: true },
        });
        return { state: nextState, invoice: updated, timedOutOrAsync: true };
      }

      // Rejet metier definitif DGI (4xx) -> failed + Webhook invoice.mecef_failed
      let enqueuedFailedWebhook = 0;
      const failed = await prisma.$transaction(async (tx) => {
        const upd = await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            mecef_state: "failed",
            mecef_status: "verification_failed",
            mecef_last_error: err?.message || "Rejet DGI e-MECeF",
          },
          include: { lines: true, client: true, payments: true },
        });

        enqueuedFailedWebhook = await enqueueWebhookEvent(tx, {
          companyId: params.companyId,
          environment: params.environment,
          event: "invoice.mecef_failed",
          data: {
            invoice_id: upd.id,
            reference: upd.reference,
            external_ref: upd.external_ref,
            mecef_uid: upd.mecef_uid,
            error: upd.mecef_last_error,
          },
        });

        return upd;
      });

      triggerWebhookDispatchAfterCommit(enqueuedFailedWebhook);

      if (params.environment === "live") {
        void sendMecefAlertEmail({
          companyId: params.companyId,
          companyName: invoice.company?.name,
          invoiceRef: failed.reference,
          errorMessage: failed.mecef_last_error || "Rejet DGI e-MECeF",
        }).catch(() => {});
      }

      return { state: "failed", invoice: failed, timedOutOrAsync: false };
    }
  }

  private static async executeDgiTwoStepWithBudget(params: {
    invoice: any;
    config: Awaited<ReturnType<typeof resolveCompanyMecefConfig>>;
    deadlineAt: number;
  }): Promise<MecefSecurityElements> {
    const { invoice, config, deadlineAt } = params;
    let uid: string | null = invoice.mecef_uid || null;
    let postTotal: number | undefined;

    const remainingMs = () => {
      const rem = deadlineAt - Date.now();
      if (rem <= 500) {
        const timeoutErr: any = new Error("Delai synchrone de 15s depasse sur e-MECeF");
        timeoutErr.code = "MECEF_TIMEOUT";
        throw timeoutErr;
      }
      return rem;
    };

    const DGI_PENDING_EXPIRATION_MS = 125_000;
    const isPendingExpired = () =>
      Boolean(
        invoice.mecef_submitted_at &&
          Date.now() - new Date(invoice.mecef_submitted_at).getTime() > DGI_PENDING_EXPIRATION_MS
      );

    // Etape 1 : si UID deja persiste -> verifier GET /invoice/{uid} (JAMAIS de doublon si encore actif)
    if (uid) {
      try {
        const details = await getInvoiceDetails(uid, {
          company_id: invoice.company_id,
          invoice_id: invoice.id,
          config,
          timeoutMs: remainingMs(),
        });

        if (details && details.codeMECeFDGI) {
          const qr = await renderMecefQrDataUrl(details.qrCode, details.codeMECeFDGI, config.verificationUrl);
          return {
            codeMECeFDGI: details.codeMECeFDGI,
            qrCode: qr,
            qrCodeRaw: typeof details.qrCode === "string" ? details.qrCode : undefined,
            nim: details.nim || config.nim,
            counters: details.counters || "",
            dateTime: details.dateTime || new Date().toISOString(),
            uid,
          };
        }
      } catch (detailErr: any) {
        if (String(detailErr?.dgiErrorCode || "") === "20") {
          if (isPendingExpired()) {
            await prisma.invoice.update({
              where: { id: invoice.id },
              data: { mecef_uid: null, mecef_submitted_at: null },
            });
            uid = null;
          } else {
            const wrapped: any = new Error(
              "La demande DGI precedente (errorCode 20) est deja finalisee ou introuvable. Verifiez votre portail SyGMEF avant de relancer."
            );
            wrapped.status = detailErr?.status || 422;
            wrapped.dgiErrorCode = "20";
            throw wrapped;
          }
        } else {
          throw detailErr;
        }
      }
    }

    if (!uid) {
      const payload = buildMecefInvoicePayload(invoice, config.ifu);
      if (config.forcePayloadIfu) {
        payload.ifu = config.forcePayloadIfu;
      }
      const postData = await postInvoice(payload, {
        company_id: invoice.company_id,
        invoice_id: invoice.id,
        config,
        timeoutMs: remainingMs(),
      });
      uid = postData.uid;
      postTotal = postData.total;

      const expectedPaymentAmount = payload.payment?.[0]?.amount;
      if (
        typeof postData.total === "number" &&
        typeof expectedPaymentAmount === "number" &&
        Math.abs(postData.total - expectedPaymentAmount) > 5
      ) {
        await cancelInvoice(postData.uid, {
          company_id: invoice.company_id,
          invoice_id: invoice.id,
          config,
          timeoutMs: Math.min(5000, remainingMs()),
        }).catch(() => {});
        const mismatchErr: any = new Error(
          `Ecart entre le total calcule par la DGI (${postData.total} FCFA) et le total Ceilow (${expectedPaymentAmount} FCFA). La demande en attente a ete annulee.`
        );
        mismatchErr.status = 422;
        throw mismatchErr;
      }

      // Persister l'UID IMMEDIATEMENT
      await prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          mecef_uid: uid,
          mecef_total_ttc: postData.total,
          mecef_state: "submitted",
          mecef_submitted_at: new Date(),
          mecef_status: "awaiting_manual_normalization",
        },
      });
    }

    // Etape 2 : PUT /invoice/{uid}/confirm
    let confirmData: MecefSecurityElements;
    try {
      confirmData = await confirmInvoice(uid, {
        company_id: invoice.company_id,
        invoice_id: invoice.id,
        config,
        timeoutMs: remainingMs(),
      });
    } catch (confirmErr: any) {
      if (String(confirmErr?.dgiErrorCode || "") === "20" && isPendingExpired()) {
        await prisma.invoice
          .update({
            where: { id: invoice.id },
            data: { mecef_uid: null, mecef_submitted_at: null },
          })
          .catch(() => {});
      }
      throw confirmErr;
    }

    const qrCodeDataUrl = await renderMecefQrDataUrl(
      confirmData.qrCode,
      confirmData.codeMECeFDGI,
      config.verificationUrl
    );

    return {
      codeMECeFDGI: confirmData.codeMECeFDGI,
      qrCode: qrCodeDataUrl,
      qrCodeRaw: typeof confirmData.qrCode === "string" ? confirmData.qrCode : undefined,
      nim: confirmData.nim || config.nim,
      counters: confirmData.counters,
      dateTime: confirmData.dateTime,
      uid,
      totalTTC: postTotal,
    };
  }

  /**
   * Transition atomique vers `confirmed` :
   * 1. Enregistrement des elements de securite DGI
   * 2. Validation automatique de l'ecriture SYSCOHADA (Clarification Q2 & Q4)
   * 3. Insertion Outbox `invoice.normalized`
   * 4. Archivage immuable PDF (non bloquant en cas de indisponibilite R2 temporaire)
   */
  private static async finalizeConfirmedInvoice(params: {
    companyId: string;
    environment: ApiEnvironment;
    invoice: any;
    security: MecefSecurityElements;
  }) {
    const now = new Date();
    const confirmedTx = await prisma.$transaction(async (tx) => {
      const upd = await tx.invoice.update({
        where: { id: params.invoice.id },
        data: {
          status: params.invoice.status === "draft" ? "sent" : params.invoice.status,
          mecef_status: "normalized",
          mecef_state: "confirmed",
          mecef_uid: params.security.uid || params.invoice.mecef_uid,
          mecef_dgi_code: params.security.codeMECeFDGI,
          mecef_qr_code: params.security.qrCode,
          mecef_qr_raw: params.security.qrCodeRaw || null,
          mecef_nim: params.security.nim,
          mecef_counters: params.security.counters,
          mecef_datetime: parseMecefDateTime(params.security.dateTime),
          mecef_confirmed_at: now,
          mecef_last_error: null,
        },
        include: { lines: true, client: true, payments: true, fiscal_profile: true },
      });

      if (upd.is_web_accounting_synced !== false) {
        await AccountingService.ensureSalesEntryValidatedOnConfirm(tx, {
          companyId: params.companyId,
          environment: params.environment,
          invoice: upd,
          userId: upd.created_by,
          apiKeyId: upd.api_key_id,
          partnerAppId: upd.partner_app_id,
        });
      }

      const enqueued = await enqueueWebhookEvent(tx, {
        companyId: params.companyId,
        environment: params.environment,
        event: "invoice.normalized",
        data: {
          invoice_id: upd.id,
          reference: upd.reference,
          external_ref: upd.external_ref,
          type: upd.type,
          currency: "XOF",
          total_ttc: Math.round(Number(upd.total_ttc)),
          mecef: {
            state: "confirmed",
            dgi_code: upd.mecef_dgi_code,
            nim: upd.mecef_nim,
            counters: upd.mecef_counters,
            is_sandbox: params.environment === "test",
          },
        },
      });

      return { upd, enqueued };
    });

    const { upd: updatedInvoice, enqueued: enqueuedConfirmWebhook } = confirmedTx;
    triggerWebhookDispatchAfterCommit(enqueuedConfirmWebhook + (updatedInvoice.is_web_accounting_synced !== false ? 1 : 0));

    // Comptabilisation mensuelle API Production (entreprise + profil fiscal, jamais bloquante)
    if (
      params.environment === "live" &&
      (updatedInvoice.api_key_id || updatedInvoice.partner_app_id)
    ) {
      void recordCertifiedApiInvoice(params.companyId, now);
      if (updatedInvoice.fiscal_profile_id) {
        void recordProfileCertifiedInvoice(
          updatedInvoice.fiscal_profile_id,
          params.companyId,
          now
        );
      }
    }

    // Archivage PDF immuable hors transaction SQL longue
    try {
      await PdfService.getOrGenerateInvoicePdf(params.companyId, updatedInvoice.id);
    } catch (pdfErr) {
      logger.warn("mecef.post_confirm_pdf_archive_failed", {
        invoice_id: updatedInvoice.id,
        reason: pdfErr instanceof Error ? pdfErr.message : String(pdfErr),
      });
    }

    return prisma.invoice.findUnique({
      where: { id: updatedInvoice.id },
      include: {
        lines: true,
        client: true,
        payments: true,
        company: true,
        fiscal_profile: true,
      },
    });
  }

  /**
   * Reconcilie les factures en attente (`submitting`, `submitted`, `unknown`) via worker cron.
   */
  static async reconcilePendingInvoices(limit = 20): Promise<{
    scanned: number;
    confirmed: number;
    failed: number;
  }> {
    const pending = await prisma.invoice.findMany({
      where: {
        type: { in: ["invoice", "credit_note"] },
        mecef_state: { in: ["submitting", "submitted", "unknown"] },
        mecef_attempts: { lt: 12 },
      },
      include: { company: { select: { is_sandbox_tenant: true } } },
      orderBy: { updated_at: "asc" },
      take: limit,
    });

    let confirmed = 0;
    let failed = 0;

    for (const inv of pending) {
      try {
        const res = await this.normalizeInvoiceWithStateMachine({
          companyId: inv.company_id,
          invoiceId: inv.id,
          environment: inv.company.is_sandbox_tenant ? "test" : "live",
          mode: "sync",
          requireCompanyTokenInLive: !inv.company.is_sandbox_tenant,
        });
        if (res.state === "confirmed") confirmed++;
        else if (res.state === "failed") failed++;
      } catch (err) {
        logger.warn("mecef.cron_reconcile_error", {
          invoice_id: inv.id,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { scanned: pending.length, confirmed, failed };
  }
}
