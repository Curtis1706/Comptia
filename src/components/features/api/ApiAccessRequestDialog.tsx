"use client";

import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface ApiAccessRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted: () => void;
}

const USE_CASE_OPTIONS = [
  { value: "pos", label: "Logiciel de caisse ou point de vente (POS)" },
  { value: "erp", label: "Logiciel de gestion / ERP d'entreprise" },
  { value: "ecommerce", label: "Site e-commerce ou plateforme de vente" },
  { value: "partenaire", label: "Editeur ou integrateur gerant plusieurs clients" },
  { value: "autre", label: "Autre application metier" },
] as const;

export function ApiAccessRequestDialog({
  open,
  onOpenChange,
  onSubmitted,
}: ApiAccessRequestDialogProps) {
  const [useCase, setUseCase] = useState<(typeof USE_CASE_OPTIONS)[number]["value"]>("pos");
  const [volume, setVolume] = useState("500");
  const [billingMode, setBillingMode] = useState<"direct" | "partner">("direct");
  const [frequency, setFrequency] = useState<"monthly" | "yearly">("monthly");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setFieldError(null);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericVolume = Number(volume);
    if (!Number.isInteger(numericVolume) || numericVolume < 1) {
      setFieldError("Indiquez un nombre estime d'au moins 1 facture par mois.");
      document.getElementById("api-req-volume")?.focus();
      return;
    }

    setFieldError(null);
    setSubmitting(true);
    try {
      const resp = await fetch("/api/settings/api-access/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          use_case: useCase,
          estimated_monthly_volume: numericVolume,
          preferred_billing_mode: billingMode,
          preferred_frequency: frequency,
          notes: notes.trim() || undefined,
        }),
      });
      const result = await resp.json().catch(() => null);
      if (resp.ok && result?.success) {
        toast.success(
          "Demande envoyee. Notre equipe va verifier votre dossier et vous repondre par e-mail."
        );
        onOpenChange(false);
        onSubmitted();
      } else {
        const msg =
          result?.errors?.[0]?.message ||
          result?.error ||
          "Impossible d'envoyer votre demande pour le moment.";
        setFieldError(msg);
        toast.error(msg);
      }
    } catch {
      const msg = "Erreur reseau lors de l'envoi de la demande.";
      setFieldError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-background border-border max-w-lg font-sans tabular-nums">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            Demander l&apos;acces au Mode Reel (Production)
          </DialogTitle>
          <DialogDescription className="text-xs text-muted">
            Decrivez votre besoin en moins d&apos;une minute. L&apos;essai gratuit de 7 jours demarrera uniquement lorsque vous creerez votre premiere cle de Production.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="api-req-usecase" className="block text-xs font-semibold text-ink">
              A quoi va servir l&apos;API ?
            </label>
            <select
              id="api-req-usecase"
              value={useCase}
              onChange={(e) =>
                setUseCase(e.target.value as (typeof USE_CASE_OPTIONS)[number]["value"])
              }
              className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {USE_CASE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="api-req-volume" className="block text-xs font-semibold text-ink">
              Volume estime de factures par mois
            </label>
            <input
              id="api-req-volume"
              type="number"
              min={1}
              max={5000000}
              value={volume}
              onChange={(e) => setVolume(e.target.value)}
              className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Ex : 1500"
            />
            <p className="text-[11px] text-muted">
              Le forfait mensuel et le volume inclus sont definis par l&apos;equipe Ceilow lors de la validation de votre demande.
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink">Mode de facturation souhaite</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBillingMode("direct")}
                className={cn(
                  "min-h-[44px] rounded border p-3 text-left text-xs transition-colors cursor-pointer",
                  billingMode === "direct"
                    ? "border-primary bg-primary/10 text-ink font-semibold"
                    : "border-border bg-background text-muted hover:text-ink"
                )}
              >
                <span className="block">Direct pour cette entreprise</span>
                <span className="block text-[11px] font-normal text-muted mt-0.5">
                  Un seul etablissement facture.
                </span>
              </button>
              <button
                type="button"
                onClick={() => setBillingMode("partner")}
                className={cn(
                  "min-h-[44px] rounded border p-3 text-left text-xs transition-colors cursor-pointer",
                  billingMode === "partner"
                    ? "border-primary bg-primary/10 text-ink font-semibold"
                    : "border-border bg-background text-muted hover:text-ink"
                )}
              >
                <span className="block">Compte Partenaire multi-sites</span>
                <span className="block text-[11px] font-normal text-muted mt-0.5">
                  Vous connectez plusieurs entreprises clientes.
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink">Rythme souhaite apres essai</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFrequency("monthly")}
                className={cn(
                  "min-h-[44px] rounded border p-3 text-left text-xs transition-colors cursor-pointer",
                  frequency === "monthly"
                    ? "border-primary bg-primary/10 text-ink font-semibold"
                    : "border-border bg-background text-muted hover:text-ink"
                )}
              >
                <span className="block">Mensuel</span>
                <span className="block text-[11px] font-normal text-muted mt-0.5">
                  Renouvellement chaque mois (tarif valide par Ceilow).
                </span>
              </button>
              <button
                type="button"
                onClick={() => setFrequency("yearly")}
                className={cn(
                  "min-h-[44px] rounded border p-3 text-left text-xs transition-colors cursor-pointer",
                  frequency === "yearly"
                    ? "border-primary bg-primary/10 text-ink font-semibold"
                    : "border-border bg-background text-muted hover:text-ink"
                )}
              >
                <span className="block">Annuel</span>
                <span className="block text-[11px] font-normal text-muted mt-0.5">
                  Facturation annuelle avantageuse.
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="api-req-notes" className="block text-xs font-semibold text-ink">
              Precision utile (optionnel)
            </label>
            <textarea
              id="api-req-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1500}
              className="w-full rounded border border-border bg-background px-3 py-2 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Nom de votre logiciel de caisse, nombre de points de vente, contact technique..."
            />
          </div>

          {fieldError && (
            <p role="alert" className="text-xs font-medium text-destructive-deep dark:text-error">
              {fieldError}
            </p>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
              className="min-h-[44px] border-border text-ink text-xs"
            >
              Annuler
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
            >
              {submitting ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
              )}
              Envoyer ma demande
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
