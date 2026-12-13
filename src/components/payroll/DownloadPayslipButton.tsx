"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const DownloadPayslipButton = ({
  payslipId,
  employeeName,
  period,
  variant = "ghost",
  className,
}: {
  payslipId: string;
  employeeName?: string;
  period?: string;
  variant?: any;
  className?: string;
}) => {
  const [loading, setLoading] = useState(false);

  const handleDownload = async () => {
    if (loading) return;
    setLoading(true);

    try {
      const res = await fetch(`/api/payroll/payslips/${payslipId}/pdf`, {
        credentials: "include",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error || "Impossible de générer le bulletin PDF.");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const slug = (employeeName || "salarie")
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-");
      const fileName = period
        ? `bulletin-${slug}-${period.replace(/\s+/g, "-")}.pdf`
        : `bulletin-${slug}.pdf`;

      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 100);

      toast.success("Bulletin de paie PDF téléchargé.");
    } catch (err: any) {
      toast.error(err?.message || "Échec du téléchargement du bulletin PDF.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size="icon"
      className={className || "min-h-[44px] min-w-[44px]"}
      onClick={handleDownload}
      disabled={loading}
      title="Télécharger le bulletin en PDF"
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted" aria-hidden="true" />
      ) : (
        <Download className="h-4 w-4" aria-hidden="true" />
      )}
    </Button>
  );
};
