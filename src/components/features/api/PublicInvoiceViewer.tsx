"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import {
  Download,
  FileText,
  Printer,
  QrCode,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export interface PublicInvoicePayload {
  token: string;
  defaultFormat: "ticket" | "ticket58" | "a4";
  expiresAt: string;
  invoice: {
    id: string;
    reference: string;
    type: string;
    status: string;
    issue_date: string;
    total_ttc: number;
    operator_name?: string | null;
    issuer?: {
      name?: string;
      branch_name?: string | null;
      ifu?: string | null;
      rccm?: string | null;
      address?: string | null;
      city?: string | null;
      phone?: string | null;
      email?: string | null;
    } | null;
    client?: {
      name?: string;
      ifu?: string | null;
    } | null;
    mecef?: {
      status?: string;
      dgi_code?: string | null;
      nim?: string | null;
      counters?: string | null;
      datetime?: string | null;
      qr_code_data_url?: string | null;
      qr_code_raw?: string | null;
    } | null;
  };
}

export function PublicInvoiceViewer({ data }: { data: PublicInvoicePayload }) {
  const [format, setFormat] = useState<"ticket" | "ticket58" | "a4">(
    data.defaultFormat
  );

  const pdfUrl = `/api/public/invoices/${encodeURIComponent(data.token)}/pdf?format=${format}`;
  const downloadUrl = `${pdfUrl}&download=1`;
  const { invoice } = data;
  const issuerName = invoice.issuer?.name || "Etablissement";
  const branchName = invoice.issuer?.branch_name;

  const handlePrint = () => {
    const win = window.open(pdfUrl, "_blank", "noopener,noreferrer");
    if (!win) {
      toast.error("Autorisez l'ouverture de la fenetre pour imprimer.");
      return;
    }
    toast.success("Document pret pour impression.");
  };

  return (
    <div className="min-h-screen bg-background-secondary text-ink px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="rounded-xl border border-border bg-background p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold text-ink">
                  {issuerName}
                </h1>
                {branchName && (
                  <span className="rounded-md bg-primary/15 px-2.5 py-0.5 text-xs font-medium text-ink">
                    {branchName}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted">
                Document {invoice.reference}
                {invoice.issuer?.ifu ? ` | IFU ${invoice.issuer.ifu}` : ""}
                {invoice.issuer?.city ? ` | ${invoice.issuer.city}` : ""}
              </p>
              {invoice.operator_name && (
                <p className="text-xs text-muted">
                  Operateur / Caissier : {invoice.operator_name}
                </p>
              )}
            </div>

            <div className="text-left sm:text-right">
              <span className="text-xs text-muted block">Net a payer</span>
              <span className="text-xl sm:text-2xl font-bold text-ink tabular-nums">
                {Number(invoice.total_ttc || 0).toLocaleString("fr-FR")} FCFA
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
            <div className="inline-flex flex-wrap rounded-lg border border-border bg-background-secondary p-1 gap-1">
              <button
                type="button"
                onClick={() => setFormat("ticket")}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                  format === "ticket"
                    ? "bg-primary/20 text-ink font-semibold"
                    : "text-muted hover:text-ink"
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                Ticket 80 mm
              </button>
              <button
                type="button"
                onClick={() => setFormat("ticket58")}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                  format === "ticket58"
                    ? "bg-primary/20 text-ink font-semibold"
                    : "text-muted hover:text-ink"
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                Ticket 58 mm
              </button>
              <button
                type="button"
                onClick={() => setFormat("a4")}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                  format === "a4"
                    ? "bg-primary/20 text-ink font-semibold"
                    : "text-muted hover:text-ink"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Format A4
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handlePrint}
                className="min-h-[44px] text-xs"
              >
                <Printer className="w-4 h-4 mr-1.5" />
                Imprimer
              </Button>
              <a
                href={downloadUrl}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-ink hover:bg-primary/90 transition-colors"
              >
                <Download className="w-4 h-4 mr-1.5" />
                Telecharger PDF
              </a>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 rounded-xl border border-border bg-background overflow-hidden">
            <iframe
              key={pdfUrl}
              src={pdfUrl}
              title={`Facture ${invoice.reference}`}
              className="w-full h-[520px] sm:h-[640px]"
            />
          </div>

          <aside className="lg:col-span-4 space-y-4">
            <div className="rounded-xl border border-border bg-background p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-success-deep" />
                <h2 className="text-sm font-semibold text-ink">
                  Elements de securite e-MECeF
                </h2>
              </div>

              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="text-muted">Code MECeF/DGI</dt>
                  <dd className="font-mono font-semibold text-ink break-all">
                    {invoice.mecef?.dgi_code || "En attente de certification"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">NIM machine</dt>
                  <dd className="font-mono text-ink">{invoice.mecef?.nim || "-"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Compteurs</dt>
                  <dd className="font-mono text-ink">{invoice.mecef?.counters || "-"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Date / Heure DGI</dt>
                  <dd className="text-ink">
                    {invoice.mecef?.datetime
                      ? Number.isNaN(Date.parse(invoice.mecef.datetime))
                        ? invoice.mecef.datetime
                        : new Date(invoice.mecef.datetime).toLocaleString("fr-FR")
                      : "-"}
                  </dd>
                </div>
              </dl>

              {invoice.mecef?.qr_code_data_url && (
                <div className="pt-2 border-t border-border flex flex-col items-center gap-2">
                  <img
                    src={invoice.mecef.qr_code_data_url}
                    alt={`QR Code DGI pour ${invoice.reference}`}
                    className="h-36 w-36 rounded border border-border bg-background p-1"
                  />
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                    <QrCode className="w-3 h-3" />
                    Code officiel de verification DGI
                  </span>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-background p-4 text-xs text-muted space-y-1">
              <p className="font-medium text-ink">Lien temporaire securise</p>
              <p>
                Ce lien de consultation expire automatiquement le{" "}
                {new Date(data.expiresAt).toLocaleString("fr-FR")}.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
