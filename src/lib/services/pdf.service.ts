import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { prisma } from "@/lib/prisma";
import { storage } from "@/lib/storage";
import { sha256Hex } from "@/lib/crypto";
import { logger } from "@/lib/observability/logger";
import { ApiV1DomainError } from "@/lib/api-v1-auth";

const LEGACY_ELEMENT_SYMBOL = Symbol.for("react.element");
const TRANSITIONAL_ELEMENT_SYMBOL = Symbol.for("react.transitional.element");

function normalizeReactPdfTree(
  node: unknown,
  targetSymbol: symbol,
  insideText = false
): unknown {
  if (node === null || node === undefined || typeof node === "boolean") {
    return node;
  }
  if (typeof node === "string") {
    if (!insideText && node === "") return null;
    return node;
  }
  if (Array.isArray(node)) {
    return node.map((child) => normalizeReactPdfTree(child, targetSymbol, insideText));
  }
  if (typeof node === "object") {
    const el = node as {
      $$typeof?: symbol;
      type?: unknown;
      props?: Record<string, unknown> & { children?: unknown };
    };
    if (
      el.$$typeof === TRANSITIONAL_ELEMENT_SYMBOL ||
      el.$$typeof === LEGACY_ELEMENT_SYMBOL
    ) {
      if (typeof el.type === "function") {
        const rendered = (el.type as (props: unknown) => unknown)(el.props);
        return normalizeReactPdfTree(rendered, targetSymbol, insideText);
      }
      const nextInsideText = insideText || el.type === "TEXT";
      const nextProps = el.props ? { ...el.props } : el.props;
      if (nextProps && "children" in nextProps) {
        nextProps.children = normalizeReactPdfTree(
          nextProps.children,
          targetSymbol,
          nextInsideText
        );
      }
      return {
        ...el,
        $$typeof: targetSymbol,
        props: nextProps,
      };
    }
  }
  return node;
}

export async function renderReactPdfToBuffer(rawElement: unknown): Promise<Buffer> {
  const normalizedElement = normalizeReactPdfTree(rawElement, LEGACY_ELEMENT_SYMBOL);
  const rawBuffer = await renderToBuffer(normalizedElement as React.ReactElement<any>);
  return Buffer.isBuffer(rawBuffer) ? rawBuffer : Buffer.from(rawBuffer);
}

export type InvoicePdfFormat = "a4" | "ticket" | "ticket58";

export function parsePdfFormat(raw: string | null | undefined): InvoicePdfFormat {
  if (raw === "ticket58") return "ticket58";
  if (raw === "ticket") return "ticket";
  return "a4";
}

export class PdfService {
  /**
   * Retourne le Buffer PDF d'une facture ou proforma.
   * Si la facture est confirmee par la DGI (mecef_state === "confirmed"),
   * le PDF est genere une seule fois, hache (SHA-256) et archive de maniere immuable sur S3/R2.
   */
  static async getOrGenerateInvoicePdf(
    companyId: string,
    invoiceId: string,
    format: InvoicePdfFormat = "a4",
    fiscalProfileId?: string | null
  ): Promise<{ buffer: Buffer; sha256: string; filename: string; immutable: boolean }> {
    const invoice = await prisma.invoice.findFirst({
      where: {
        id: invoiceId,
        company_id: companyId,
        ...(fiscalProfileId ? { fiscal_profile_id: fiscalProfileId } : {}),
      },
      include: {
        lines: true,
        client: true,
        company: true,
        fiscal_profile: true,
        created_by_user: { select: { name: true } },
      },
    });

    if (!invoice) {
      throw new ApiV1DomainError("Facture introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const codeStr =
      typeof invoice.mecef_dgi_code === "string" ? invoice.mecef_dgi_code : "";
    const isTestOrSimulatedCode =
      codeStr.startsWith("SIM1-") || codeStr.startsWith("TEST-");
    const hasRealProdDgiCode =
      Boolean(codeStr) && !isTestOrSimulatedCode && !invoice.company?.is_sandbox_tenant;
    const isSandbox = hasRealProdDgiCode
      ? false
      : Boolean(
          invoice.company?.is_sandbox_tenant ||
            isTestOrSimulatedCode ||
            invoice.company?.mecef_mode_override === "sandbox"
        );
    const filename =
      format === "ticket58"
        ? `${invoice.reference}-ticket-58mm.pdf`
        : format === "ticket"
        ? `${invoice.reference}-ticket.pdf`
        : `${invoice.reference}.pdf`;
    const isConfirmed =
      invoice.mecef_state === "confirmed" || invoice.mecef_status === "normalized";

    if (format === "a4" && isConfirmed && invoice.pdf_storage_key && invoice.pdf_sha256) {
      try {
        const cached = await storage.getFileBuffer(invoice.pdf_storage_key);
        if (cached && cached.length > 0) {
          return {
            buffer: cached,
            sha256: invoice.pdf_sha256,
            filename,
            immutable: true,
          };
        }
      } catch (err) {
        logger.warn("pdf.storage_read_fallback", {
          invoice_id: invoice.id,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const { InvoicePDF } = await import("@/lib/pdf-templates/InvoicePDF");
    const effectiveCompany = invoice.fiscal_profile
      ? {
          ...invoice.company,
          ...invoice.fiscal_profile,
          is_sandbox_tenant: invoice.company?.is_sandbox_tenant ?? false,
          mecef_nim_configured:
            invoice.fiscal_profile.mecef_nim || invoice.company?.mecef_nim_configured,
          mecef_mode_override:
            invoice.fiscal_profile.mecef_mode || invoice.company?.mecef_mode_override,
        }
      : invoice.company;

    const rawElement = InvoicePDF({
      invoice,
      company: effectiveCompany,
      isSandbox,
      format,
    });
    const buffer = await renderReactPdfToBuffer(rawElement);
    const sha256 = sha256Hex(buffer);

    if (format === "a4" && isConfirmed && !invoice.pdf_storage_key) {
      try {
        const storageUrl = await storage.uploadFile(
          buffer,
          `${invoice.id}.pdf`,
          `invoices/${companyId}`,
          "application/pdf"
        );
        await prisma.invoice.update({
          where: { id: invoice.id },
          data: {
            pdf_storage_key: storageUrl,
            pdf_sha256: sha256,
            pdf_generated_at: new Date(),
          },
        });
      } catch (err) {
        logger.warn("pdf.archive_failed", {
          invoice_id: invoice.id,
          company_id: companyId,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return {
      buffer,
      sha256,
      filename,
      immutable: isConfirmed,
    };
  }
}
