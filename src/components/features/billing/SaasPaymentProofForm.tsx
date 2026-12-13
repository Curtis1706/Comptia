"use client";

import React, { useState } from "react";
import { CheckCircle2, Clock, CreditCard, Loader2, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getPaymentProofStatusLabel } from "@/constants/subscription-plans";

export interface SaasPaymentProofFormProps {
  currentPlan: "gratuit" | "pro" | "entreprise" | "cabinet";
  isCustomPrice?: boolean;
  customAmountXof?: number;
  instructions: {
    mobile_number: string | null;
    holder_name: string | null;
    networks: string[];
    instructions?: string | null;
  } | null;
  pricingCatalog: {
    pro: { monthly_xof: number; yearly_xof: number };
    entreprise: { monthly_xof: number; yearly_xof: number };
    cabinet: { monthly_xof: number; yearly_xof: number };
  };
  pendingProof: {
    id: string;
    amount_xof: number;
    payment_method: string;
    external_ref: string | null;
    target_plan: string | null;
    target_frequency: string | null;
    created_at: string;
  } | null;
  latestRejectedProof?: {
    id: string;
    external_ref: string | null;
    rejection_reason: string | null;
  } | null;
  onSubmitted: () => void;
}

const METHOD_OPTIONS = [
  { value: "mobile_money_mtn", label: "MTN MoMo" },
  { value: "mobile_money_moov", label: "Moov Money" },
  { value: "mobile_money_celtiis", label: "Celtiis Cash" },
  { value: "bank_transfer", label: "Virement bancaire" },
] as const;

function formatXof(amount: number): string {
  return (
    new Intl.NumberFormat("fr-FR")
      .format(Math.round(amount))
      .replace(/[\u202F\u00A0\s]/g, " ") + " FCFA"
  );
}

export function SaasPaymentProofForm({
  currentPlan,
  instructions,
  pricingCatalog,
  pendingProof,
  latestRejectedProof,
  onSubmitted,
}: SaasPaymentProofFormProps) {
  const [targetPlan, setTargetPlan] = useState<"pro" | "entreprise" | "cabinet">(
    currentPlan === "entreprise" || currentPlan === "cabinet" ? currentPlan : "pro"
  );
  const [frequency, setFrequency] = useState<"monthly" | "yearly">("monthly");
  const [paymentMethod, setPaymentMethod] =
    useState<(typeof METHOD_OPTIONS)[number]["value"]>("mobile_money_mtn");
  const [externalRef, setExternalRef] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  const planPrices = pricingCatalog[targetPlan] ?? pricingCatalog.pro;
  const expectedAmount =
    frequency === "yearly" ? planPrices.yearly_xof : planPrices.monthly_xof;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    setFormError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setFormError("Le fichier dépasse la taille maximale de 5 Mo.");
      setFile(null);
      return;
    }
    const allowed = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
    if (!allowed.includes(selected.type)) {
      setFormError("Format invalide. Envoyez une image (PNG, JPG, WebP) ou un PDF.");
      setFile(null);
      return;
    }
    setFile(selected);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!file) {
      setFormError("Veuillez joindre la capture d'écran ou le reçu du paiement.");
      return;
    }
    if (externalRef.trim().length < 4) {
      setFormError("Veuillez saisir la référence exacte de transaction (au moins 4 caractères).");
      return;
    }

    setSubmitting(true);
    setProgress(25);
    try {
      const fd = new FormData();
      fd.append("target_plan", targetPlan);
      fd.append("target_frequency", frequency);
      fd.append("payment_method", paymentMethod);
      fd.append("external_ref", externalRef.trim());
      fd.append("amount_xof", String(expectedAmount));
      if (notes.trim()) fd.append("notes", notes.trim());
      fd.append("proof_file", file);

      setProgress(65);
      const res = await fetch("/api/settings/billing/payment-proof", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const json = await res.json();
      setProgress(100);

      if (!res.ok || !json.success) {
        const msg = json.error || "Impossible d'envoyer le justificatif.";
        setFormError(msg);
        toast.error(msg);
        return;
      }

      toast.success(
        json.message || "Justificatif transmis. Notre équipe va le vérifier rapidement."
      );
      setExternalRef("");
      setNotes("");
      setFile(null);
      onSubmitted();
    } catch {
      const msg = "Erreur réseau lors de l'envoi du justificatif.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
      setProgress(0);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-background p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-primary/20 text-ink flex items-center justify-center shrink-0">
            <CreditCard className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Passer au forfait supérieur ou renouveler par Mobile Money
            </h3>
            <p className="text-xs text-text-muted">
              Effectuez le transfert puis déposez votre capture d&apos;écran : votre forfait s&apos;active dès validation par notre équipe.
            </p>
          </div>
        </div>
      </div>

      {pendingProof && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-3.5 flex items-start gap-3 text-xs">
          <Clock className="w-4 h-4 text-warning-deep shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-ink">
            <p className="font-semibold">
              {getPaymentProofStatusLabel("pending")} : référence{" "}
              <span className="font-mono">{pendingProof.external_ref || "N/A"}</span> (
              {formatXof(pendingProof.amount_xof)})
            </p>
            <p className="text-text-muted">
              Notre équipe a reçu votre justificatif et vous confirmera l&apos;activation par e-mail très rapidement.
            </p>
          </div>
        </div>
      )}

      {!pendingProof && latestRejectedProof?.rejection_reason && (
        <div className="rounded-lg border border-error/40 bg-error/10 p-3.5 flex items-start gap-3 text-xs">
          <XCircle className="w-4 h-4 text-error shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-ink">
            <p className="font-semibold">
              Précédent justificatif refusé (référence{" "}
              <span className="font-mono">{latestRejectedProof.external_ref || "N/A"}</span>)
            </p>
            <p className="text-text-muted">
              Motif : {latestRejectedProof.rejection_reason}
            </p>
          </div>
        </div>
      )}

      {instructions?.mobile_number && (
        <div className="rounded-lg border border-border bg-background-secondary p-4 text-xs space-y-1.5">
          <p className="font-semibold text-ink">Coordonnées officielles de règlement Ceilow</p>
          <p className="text-text-muted">
            Numéro Mobile Money (
            {(instructions.networks || []).join(", ") || "MTN MoMo, Moov Money, Celtiis Cash"}) :{" "}
            <strong className="font-mono text-ink">{instructions.mobile_number}</strong>
            {instructions.holder_name ? ` (Titulaire : ${instructions.holder_name})` : ""}
          </p>
          {instructions.instructions && (
            <p className="text-text-muted">{instructions.instructions}</p>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Choix formule */}
          <div className="space-y-1.5">
            <label htmlFor="saas-target-plan" className="text-xs font-semibold text-ink block">
              Formule souhaitée
            </label>
            <select
              id="saas-target-plan"
              value={targetPlan}
              onChange={(e) => setTargetPlan(e.target.value as "pro" | "entreprise" | "cabinet")}
              className="w-full h-11 px-3 rounded-lg border border-border bg-background text-xs font-medium text-ink focus:outline-none focus:border-ink cursor-pointer"
            >
              <option value="pro">Plan Pro (TPE &amp; PME - Paie 10 salariés)</option>
              <option value="entreprise">Entreprise (Multi-sites &amp; illimité)</option>
              <option value="cabinet">Cabinet Comptable (Multi-dossiers)</option>
            </select>
          </div>

          {/* Périodicité */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-ink block">Périodicité</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFrequency("monthly")}
                className={cn(
                  "min-h-[44px] px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer",
                  frequency === "monthly"
                    ? "border-ink bg-primary/20 text-ink"
                    : "border-border bg-background text-text-muted hover:text-ink"
                )}
              >
                Mensuel ({formatXof(planPrices.monthly_xof)})
              </button>
              <button
                type="button"
                onClick={() => setFrequency("yearly")}
                className={cn(
                  "min-h-[44px] px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer",
                  frequency === "yearly"
                    ? "border-ink bg-primary/20 text-ink"
                    : "border-border bg-background text-text-muted hover:text-ink"
                )}
              >
                Annuel ({formatXof(planPrices.yearly_xof)})
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="saas-pay-method" className="text-xs font-semibold text-ink block">
              Moyen utilisé
            </label>
            <select
              id="saas-pay-method"
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as (typeof METHOD_OPTIONS)[number]["value"])
              }
              className="w-full h-11 px-3 rounded-lg border border-border bg-background text-xs font-medium text-ink focus:outline-none focus:border-ink cursor-pointer"
            >
              {METHOD_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="saas-pay-ref" className="text-xs font-semibold text-ink block">
              Référence de transaction
            </label>
            <input
              id="saas-pay-ref"
              type="text"
              value={externalRef}
              onChange={(e) => setExternalRef(e.target.value)}
              placeholder="Ex : MP261213.1045.C98120"
              className="w-full h-11 px-3 rounded-lg border border-border bg-background text-xs font-mono text-ink placeholder:text-text-muted focus:outline-none focus:border-ink"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <div className="space-y-1.5">
            <label htmlFor="saas-pay-file" className="text-xs font-semibold text-ink block">
              Capture d&apos;écran ou reçu (PNG, JPG, WebP, PDF - max 5 Mo)
            </label>
            <label
              htmlFor="saas-pay-file"
              className="min-h-[44px] px-3 py-2.5 rounded-lg border border-dashed border-border bg-background-secondary hover:border-ink/50 transition-colors flex items-center justify-between gap-2 cursor-pointer text-xs"
            >
              <span className="truncate text-ink">
                {file ? file.name : "Choisir votre capture de paiement..."}
              </span>
              <Upload className="w-4 h-4 text-text-muted shrink-0" />
              <input
                id="saas-pay-file"
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="saas-pay-notes" className="text-xs font-semibold text-ink block">
              Précision (optionnel)
            </label>
            <input
              id="saas-pay-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex : Numéro émetteur +229..."
              className="w-full h-11 px-3 rounded-lg border border-border bg-background text-xs text-ink placeholder:text-text-muted focus:outline-none focus:border-ink"
            />
          </div>
        </div>

        {submitting && progress > 0 && (
          <div className="w-full h-1.5 rounded-full bg-border overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {formError && <p className="text-xs text-error font-medium">{formError}</p>}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="text-xs text-text-muted">
            Montant à régler :{" "}
            <strong className="text-ink font-mono tabular-nums">
              {formatXof(expectedAmount)}
            </strong>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-5 py-2.5 rounded-lg bg-primary text-ink font-semibold text-xs hover:bg-primary-hover transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Envoi en cours...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Envoyer mon justificatif</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
