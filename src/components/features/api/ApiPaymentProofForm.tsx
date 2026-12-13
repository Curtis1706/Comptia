"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface PaymentInstructionsView {
  mobile_number: string | null;
  holder_name: string | null;
  networks: string[];
  bank_details: string | null;
  instructions: string | null;
  is_configured: boolean;
}

export interface PaymentProofItem {
  id: string;
  fiscal_profile_id?: string | null;
  fiscal_profile?: { id: string; name: string; branch_name: string | null; ifu: string } | null;
  billing_frequency: "monthly" | "yearly";
  months_covered: number;
  expected_amount_xof: number;
  payment_method: string;
  transaction_ref: string;
  status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
}

interface ApiPaymentProofFormProps {
  fiscalProfileId?: string | null;
  targetLabel?: string;
  monthlyFeeXof: number;
  annualFeeXof: number;
  defaultFrequency: "monthly" | "yearly";
  instructions: PaymentInstructionsView;
  proofs: PaymentProofItem[];
  onSubmitted: () => void;
}

const PAYMENT_METHOD_OPTIONS = [
  { value: "mtn_momo", label: "MTN MoMo" },
  { value: "moov_money", label: "Moov Money" },
  { value: "celtiis_cash", label: "Celtiis Cash" },
  { value: "bank_transfer", label: "Virement bancaire" },
] as const;

const METHOD_LABELS: Record<string, string> = {
  mtn_momo: "MTN MoMo",
  moov_money: "Moov Money",
  celtiis_cash: "Celtiis Cash",
  bank_transfer: "Virement bancaire",
};

function formatXof(amount: number): string {
  return (
    new Intl.NumberFormat("fr-FR")
      .format(Math.round(amount))
      .replace(/[\u202F\u00A0\s]/g, " ") + " FCFA"
  );
}

export function ApiPaymentProofForm({
  fiscalProfileId,
  targetLabel,
  monthlyFeeXof,
  annualFeeXof,
  defaultFrequency,
  instructions,
  proofs,
  onSubmitted,
}: ApiPaymentProofFormProps) {
  const scopedProofs = fiscalProfileId
    ? proofs.filter((p) => p.fiscal_profile_id === fiscalProfileId)
    : proofs;
  const inputFileId = fiscalProfileId ? `api-pay-file-${fiscalProfileId}` : "api-pay-file";
  const inputRefId = fiscalProfileId ? `api-pay-ref-${fiscalProfileId}` : "api-pay-ref";
  const inputMethodId = fiscalProfileId ? `api-pay-method-${fiscalProfileId}` : "api-pay-method";
  const inputNotesId = fiscalProfileId ? `api-pay-notes-${fiscalProfileId}` : "api-pay-notes";
  const [frequency, setFrequency] = useState<"monthly" | "yearly">(defaultFrequency);
  const [paymentMethod, setPaymentMethod] =
    useState<(typeof PAYMENT_METHOD_OPTIONS)[number]["value"]>("mtn_momo");
  const [transactionRef, setTransactionRef] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  const expectedAmount = frequency === "yearly" ? annualFeeXof : monthlyFeeXof;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    setFormError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setFormError("Le fichier depasse la taille maximale autorisee de 5 Mo.");
      setFile(null);
      return;
    }
    const allowed = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
    if (!allowed.includes(selected.type)) {
      setFormError("Format non accepte. Envoyez une image (PNG, JPG, WebP) ou un PDF.");
      setFile(null);
      return;
    }
    setFile(selected);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (transactionRef.trim().length < 3) {
      const msg = "Saisissez la reference de votre transaction (au moins 3 caracteres).";
      setFormError(msg);
      document.getElementById(inputRefId)?.focus();
      return;
    }
    if (!file) {
      const msg = "Joignez la capture d'ecran ou le recu PDF de votre paiement.";
      setFormError(msg);
      document.getElementById(inputFileId)?.focus();
      return;
    }

    const formData = new FormData();
    formData.append("proof", file);
    formData.append("transaction_ref", transactionRef.trim());
    formData.append("payment_method", paymentMethod);
    formData.append("billing_frequency", frequency);
    if (fiscalProfileId) formData.append("fiscal_profile_id", fiscalProfileId);
    if (notes.trim()) formData.append("notes", notes.trim());

    setUploading(true);
    setUploadProgress(5);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/settings/api-payments");
    xhr.withCredentials = true;

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        setUploadProgress(Math.min(95, Math.round((evt.loaded / evt.total) * 100)));
      }
    };

    xhr.onload = () => {
      setUploading(false);
      setUploadProgress(100);
      let payload: any = null;
      try {
        payload = JSON.parse(xhr.responseText || "{}");
      } catch {}

      if (xhr.status >= 200 && xhr.status < 300 && payload?.success) {
        toast.success(
          "Justificatif envoye. Votre acces API restera ouvert apres validation par notre equipe."
        );
        setTransactionRef("");
        setNotes("");
        setFile(null);
        setUploadProgress(0);
        const inputEl = document.getElementById(inputFileId) as HTMLInputElement | null;
        if (inputEl) inputEl.value = "";
        onSubmitted();
      } else {
        const msg =
          payload?.error ||
          payload?.errors?.[0]?.message ||
          "Echec de l'envoi de votre justificatif.";
        setFormError(msg);
        toast.error(msg);
        setUploadProgress(0);
      }
    };

    xhr.onerror = () => {
      setUploading(false);
      setUploadProgress(0);
      const msg = "Erreur reseau pendant l'envoi de la capture.";
      setFormError(msg);
      toast.error(msg);
    };

    xhr.send(formData);
  };

  return (
    <div className="space-y-4 font-sans tabular-nums">
      {/* Coordonnees officielles de reglement lues depuis SystemConfig */}
      <div className="rounded-lg border border-border bg-background p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-ink shrink-0" aria-hidden="true" />
          <h4 className="text-xs font-semibold text-ink">
            Ou regler votre abonnement API Production ?
          </h4>
        </div>

        {instructions.is_configured ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded border border-border bg-background-secondary p-3 space-y-1">
              <span className="block text-[11px] text-muted">Mobile Money officiel</span>
              <p className="font-semibold text-ink font-mono text-sm">
                {instructions.mobile_number}
              </p>
              <p className="text-ink">Titulaire : {instructions.holder_name}</p>
              <p className="text-[11px] text-muted">
                Reseaux : {instructions.networks.join(", ")}
              </p>
            </div>

            <div className="rounded border border-border bg-background-secondary p-3 space-y-1">
              <span className="block text-[11px] text-muted">Consignes &amp; virement</span>
              {instructions.bank_details && (
                <p className="text-ink whitespace-pre-line">{instructions.bank_details}</p>
              )}
              <p className="text-muted">{instructions.instructions}</p>
            </div>
          </div>
        ) : (
          <div className="rounded border border-warning/40 bg-warning/10 p-3 text-xs text-ink">
            Les coordonnees de paiement sont en cours de mise a jour par l&apos;administration Ceilow. Vous pourrez deposer votre capture des qu&apos;elles seront affichees.
          </div>
        )}
      </div>

      {/* Formulaire de soumission */}
      <form
        onSubmit={handleSubmit}
        className="rounded-lg border border-border bg-background p-4 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold text-ink">
              Envoyer votre justificatif de paiement
            </h4>
            {targetLabel && (
              <p className="text-[11px] text-muted mt-0.5">
                Cible : <strong className="text-ink">{targetLabel}</strong>
              </p>
            )}
          </div>
          <span className="text-xs font-semibold text-ink">
            Montant a regler : {formatXof(expectedAmount)}
          </span>
        </div>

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
            <span className="block">Formule Mensuelle (1 mois)</span>
            <span className="block text-sm font-bold text-ink mt-0.5">
              {formatXof(monthlyFeeXof)}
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
            <span className="block">Formule Annuelle (12 mois)</span>
            <span className="block text-sm font-bold text-ink mt-0.5">
              {formatXof(annualFeeXof)}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor={inputMethodId} className="block text-xs font-semibold text-ink">
              Moyen de paiement utilise
            </label>
            <select
              id={inputMethodId}
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as (typeof PAYMENT_METHOD_OPTIONS)[number]["value"])
              }
              className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {PAYMENT_METHOD_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor={inputRefId} className="block text-xs font-semibold text-ink">
              Reference / ID de transaction
            </label>
            <input
              id={inputRefId}
              type="text"
              value={transactionRef}
              onChange={(e) => setTransactionRef(e.target.value)}
              placeholder="Ex : TXN20261213001"
              className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink font-mono focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={inputFileId} className="block text-xs font-semibold text-ink">
            Capture d&apos;ecran ou recu (PNG, JPG, WebP ou PDF, max. 5 Mo)
          </label>
          <input
            id={inputFileId}
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            onChange={handleFileChange}
            className="block w-full min-h-[44px] rounded border border-border bg-background-secondary p-2 text-xs text-ink file:mr-3 file:rounded file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink"
          />
          {file && (
            <p className="text-[11px] text-muted">
              Fichier selectionne : <strong className="text-ink">{file.name}</strong> (
              {Math.max(1, Math.round(file.size / 1024))} Ko)
            </p>
          )}
        </div>

        <div className="space-y-1">
          <label htmlFor={inputNotesId} className="block text-xs font-semibold text-ink">
            Note pour la verification (optionnel)
          </label>
          <input
            id={inputNotesId}
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            placeholder="Ex : Paye depuis le numero 01XXXXXXXX"
            className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        {uploading && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>Envoi securise du justificatif en cours...</span>
              <span className="font-semibold text-ink">{uploadProgress} %</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-background-secondary border border-border">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {formError && (
          <p role="alert" className="text-xs font-medium text-destructive-deep dark:text-error">
            {formError}
          </p>
        )}

        <Button
          type="submit"
          disabled={uploading}
          className="min-h-[44px] w-full sm:w-auto bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
        >
          {uploading ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
          )}
          Soumettre ma preuve de paiement
        </Button>
      </form>

      {/* Historique des justificatifs soumis */}
      {scopedProofs.length > 0 && (
        <div className="rounded-lg border border-border bg-background p-4 space-y-3">
          <h4 className="text-xs font-semibold text-ink">Historique de vos paiements API</h4>

          {/* Mobile cards (< lg) */}
          <div className="space-y-2 lg:hidden">
            {scopedProofs.map((p) => (
              <div
                key={p.id}
                className="rounded border border-border bg-background-secondary p-3 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-ink">{p.transaction_ref}</span>
                  <ProofStatusPill status={p.status} />
                </div>
                {p.fiscal_profile && (
                  <p className="text-[11px] font-medium text-ink">
                    {p.fiscal_profile.branch_name || p.fiscal_profile.name} ({p.fiscal_profile.ifu})
                  </p>
                )}
                <div className="flex items-center justify-between text-muted">
                  <span>{METHOD_LABELS[p.payment_method] || p.payment_method}</span>
                  <span className="font-semibold text-ink">{formatXof(p.expected_amount_xof)}</span>
                </div>
                <div className="text-[11px] text-muted">
                  {new Date(p.created_at).toLocaleDateString("fr-FR")} ({p.months_covered} mois)
                </div>
                {p.status === "rejected" && p.rejection_reason && (
                  <p className="text-[11px] text-destructive-deep dark:text-error pt-1">
                    Motif : {p.rejection_reason}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Desktop table (>= lg) */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="py-2 pr-3 font-semibold">Date</th>
                  <th className="py-2 pr-3 font-semibold">Profil</th>
                  <th className="py-2 pr-3 font-semibold">Canal</th>
                  <th className="py-2 pr-3 font-semibold">Reference</th>
                  <th className="py-2 pr-3 font-semibold">Formule</th>
                  <th className="py-2 pr-3 font-semibold text-right">Montant</th>
                  <th className="py-2 font-semibold text-right">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {scopedProofs.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 text-muted">
                      {new Date(p.created_at).toLocaleDateString("fr-FR")}
                    </td>
                    <td className="py-2.5 pr-3 text-ink">
                      {p.fiscal_profile ? p.fiscal_profile.branch_name || p.fiscal_profile.name : "Global"}
                    </td>
                    <td className="py-2.5 pr-3 text-ink">
                      {METHOD_LABELS[p.payment_method] || p.payment_method}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-ink">{p.transaction_ref}</td>
                    <td className="py-2.5 pr-3 text-muted">
                      {p.billing_frequency === "yearly" ? "Annuel (12 mois)" : "Mensuel (1 mois)"}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-ink">
                      {formatXof(p.expected_amount_xof)}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex flex-col items-end gap-0.5">
                        <ProofStatusPill status={p.status} />
                        {p.status === "rejected" && p.rejection_reason && (
                          <span className="text-[11px] text-destructive-deep dark:text-error">
                            {p.rejection_reason}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function ProofStatusPill({ status }: { status: "pending" | "approved" | "rejected" }) {
  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-success/40 bg-success/15 px-2.5 py-0.5 text-[11px] font-semibold text-success-deep dark:text-success">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Valide
      </span>
    );
  }
  if (status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-destructive/40 bg-destructive/15 px-2.5 py-0.5 text-[11px] font-semibold text-destructive-deep dark:text-error">
        <XCircle className="h-3 w-3" aria-hidden="true" />
        Refuse
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-2.5 py-0.5 text-[11px] font-semibold text-warning-deep dark:text-warning">
      <Clock className="h-3 w-3" aria-hidden="true" />
      En verification
    </span>
  );
}
