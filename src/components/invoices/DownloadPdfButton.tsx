"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { InvoicePrintFormat } from "@/lib/print-invoice";

export const DownloadPdfButton = ({
  invoiceId,
  variant = "ghost",
  className,
  format = "a4",
}: {
  invoiceId: string;
  variant?: any;
  className?: string;
  format?: InvoicePrintFormat;
}) => {
  const [loading, setLoading] = useState(false);

  const handleDownload = async () => {
    if (loading) return;
    setLoading(true);

    try {
      const qs = format !== "a4" ? `?format=${format}` : "";
      const res = await fetch(`/api/invoices/${invoiceId}/pdf${qs}`, {
        credentials: "include",
      });

      if (res.status === 401 || res.status === 403) {
        if (typeof window !== "undefined") {
          window.location.href = "/login";
        }
        throw new Error("Session expirée ou accès non autorisé");
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(
          errJson?.error || `Erreur lors du téléchargement du PDF (${res.status})`
        );
      }

      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition") || "";
      const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);
      const filename = filenameMatch?.[1] || `facture-${invoiceId}.pdf`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || "Échec de la génération du PDF");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      variant={variant}
      size="icon"
      className={className || "h-8 w-8"}
      onClick={handleDownload}
      disabled={loading}
      title="Télécharger le PDF"
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : (
        <Download className="h-4 w-4" />
      )}
    </Button>
  );
};
