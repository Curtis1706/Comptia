"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FileText,
  Printer,
  Receipt,
  RefreshCw,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  getPreferredPrintFormat,
  setPreferredPrintFormat,
  type InvoicePrintFormat,
} from "@/lib/print-invoice";

interface InvoicePdfPreviewModalProps {
  invoice: {
    id: string;
    reference?: string | null;
    client?: { name?: string | null } | null;
  } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialFormat?: InvoicePrintFormat;
  onFormatChange?: (format: InvoicePrintFormat) => void;
}

export function InvoicePdfPreviewModal({
  invoice,
  open,
  onOpenChange,
  initialFormat,
  onFormatChange,
}: InvoicePdfPreviewModalProps) {
  const [format, setFormat] = useState<InvoicePrintFormat>("ticket");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [filename, setFilename] = useState<string>("facture.pdf");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (open) {
      setFormat(initialFormat ?? getPreferredPrintFormat());
    }
  }, [open, initialFormat]);

  const handleSelectFormat = (nextFormat: InvoicePrintFormat) => {
    setFormat(nextFormat);
    setPreferredPrintFormat(nextFormat);
    onFormatChange?.(nextFormat);
  };

  const loadPdf = useCallback(async (invoiceId: string, fmt: InvoicePrintFormat) => {
    setLoading(true);
    setError(null);

    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
      setPdfUrl(null);
    }

    try {
      const res = await fetch(
        `/api/invoices/${invoiceId}/pdf?format=${fmt}&disposition=inline`,
        { credentials: "include" }
      );

      if (res.status === 401 || res.status === 403) {
        if (typeof window !== "undefined") {
          window.location.href = "/login";
        }
        throw new Error("Session expirée. Veuillez vous reconnecter.");
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(
          errJson?.error || `Impossible de charger l'aperçu PDF (HTTP ${res.status}).`
        );
      }

      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition") || "";
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const resolvedName =
        match?.[1] ||
        (fmt === "ticket58"
          ? `ticket-58mm-${invoiceId}.pdf`
          : fmt === "ticket"
          ? `ticket-${invoiceId}.pdf`
          : `facture-${invoiceId}.pdf`);

      const nextUrl = URL.createObjectURL(blob);
      activeBlobUrlRef.current = nextUrl;
      setFilename(resolvedName);
      setPdfUrl(nextUrl);
    } catch (err: any) {
      const msg = err?.message || "Erreur lors du chargement du PDF.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && invoice?.id) {
      void loadPdf(invoice.id, format);
    }
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }
    };
  }, [open, invoice?.id, format, loadPdf]);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
      setPdfUrl(null);
    }
    onOpenChange(nextOpen);
  };

  const handleDownload = () => {
    if (!pdfUrl) return;
    const link = document.createElement("a");
    link.href = pdfUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Document ${filename} téléchargé.`);
  };

  const handlePrint = () => {
    if (!iframeRef.current?.contentWindow) {
      if (pdfUrl) window.open(pdfUrl, "_blank", "noopener,noreferrer");
      return;
    }
    try {
      iframeRef.current.contentWindow.focus();
      iframeRef.current.contentWindow.print();
    } catch {
      if (pdfUrl) window.open(pdfUrl, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl w-[95vw] h-[92vh] sm:h-[90vh] flex flex-col bg-background border border-border p-3 sm:p-5 gap-3">
        <DialogHeader className="shrink-0 space-y-2 pr-6">
          <div>
            <DialogTitle className="text-base font-bold text-ink">
              Aperçu document {invoice?.reference ? `(${invoice.reference})` : ""}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted">
              {invoice?.client?.name
                ? `Client : ${invoice.client.name}`
                : "Prévisualisation serveur conforme DGI e-MECeF."}
            </DialogDescription>
          </div>

          <div
            role="tablist"
            aria-label="Format d'aperçu PDF"
            className="grid grid-cols-3 gap-1 rounded-lg bg-background-secondary border border-border p-1 w-full sm:w-auto sm:inline-grid"
          >
            <button
              type="button"
              role="tab"
              aria-selected={format === "ticket"}
              onClick={() => handleSelectFormat("ticket")}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-md px-2 sm:px-3 min-h-[44px] text-xs whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                format === "ticket"
                  ? "bg-primary/20 text-ink font-semibold"
                  : "text-muted hover:text-ink"
              )}
            >
              <Receipt className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Ticket 80mm</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={format === "ticket58"}
              onClick={() => handleSelectFormat("ticket58")}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-md px-2 sm:px-3 min-h-[44px] text-xs whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                format === "ticket58"
                  ? "bg-primary/20 text-ink font-semibold"
                  : "text-muted hover:text-ink"
              )}
            >
              <Receipt className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Ticket 58mm</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={format === "a4"}
              onClick={() => handleSelectFormat("a4")}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-md px-2 sm:px-3 min-h-[44px] text-xs whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                format === "a4"
                  ? "bg-primary/20 text-ink font-semibold"
                  : "text-muted hover:text-ink"
              )}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>A4 (PDF)</span>
            </button>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 rounded-lg border border-border bg-background-secondary overflow-hidden flex items-center justify-center p-2 sm:p-4">
          {loading ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 max-w-lg mx-auto">
              <Skeleton className="h-8 w-2/3" />
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center text-center gap-3 p-6 max-w-md">
              <AlertTriangle className="w-8 h-8 text-error" aria-hidden="true" />
              <p className="text-sm font-semibold text-ink">Aperçu indisponible</p>
              <p className="text-xs text-muted">{error}</p>
              {invoice?.id && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void loadPdf(invoice.id, format)}
                  className="min-h-[44px] border-border text-ink text-xs"
                >
                  <RefreshCw className="w-4 h-4 mr-2" aria-hidden="true" />
                  Réessayer
                </Button>
              )}
            </div>
          ) : pdfUrl ? (
            <iframe
              ref={iframeRef}
              src={pdfUrl}
              title={`Aperçu PDF ${invoice?.reference || ""} (${format})`}
              className={cn(
                "h-full bg-background rounded border border-border transition-all",
                format === "ticket58"
                  ? "w-full max-w-[290px]"
                  : format === "ticket"
                  ? "w-full max-w-[380px]"
                  : "w-full"
              )}
            />
          ) : null}
        </div>

        <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-border">
          <div className="flex items-center justify-center sm:justify-start gap-2">
            {pdfUrl && (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink min-h-[44px] px-2"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ouvrir dans un onglet</span>
              </a>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={handleDownload}
              disabled={loading || !pdfUrl}
              className="min-h-[44px] flex-1 sm:flex-initial border-border text-ink text-xs"
            >
              <Download className="w-4 h-4 mr-1.5" aria-hidden="true" />
              Télécharger
            </Button>
            <Button
              type="button"
              onClick={handlePrint}
              disabled={loading || !pdfUrl}
              className="min-h-[44px] flex-1 sm:flex-initial bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
            >
              <Printer className="w-4 h-4 mr-1.5" aria-hidden="true" />
              Imprimer
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
