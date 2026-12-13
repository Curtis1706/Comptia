"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge, type StatusVariant } from "@/components/admin/StatusBadge";
import { Check, Eye, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { formatXofAdmin, type AdminPaymentProofRow } from "./types";

interface ApiPaymentsTableProps {
  payments: AdminPaymentProofRow[];
  onUpdated: () => void;
}

const METHOD_LABELS: Record<string, string> = {
  mtn_momo: "MTN MoMo",
  moov_money: "Moov Money",
  celtiis_cash: "Celtiis Cash",
  bank_transfer: "Virement bancaire",
};

const PROOF_STATUS_MAP: Record<
  AdminPaymentProofRow["status"],
  { label: string; variant: StatusVariant }
> = {
  pending: { label: "A verifier", variant: "warning" },
  approved: { label: "Valide", variant: "success" },
  rejected: { label: "Refuse", variant: "error" },
};

export function ApiPaymentsTable({ payments, onUpdated }: ApiPaymentsTableProps) {
  const [previewProof, setPreviewProof] = useState<AdminPaymentProofRow | null>(null);
  const [decisionTarget, setDecisionTarget] = useState<{
    row: AdminPaymentProofRow;
    action: "approve" | "reject";
  } | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const openDecision = (row: AdminPaymentProofRow, action: "approve" | "reject") => {
    setDecisionTarget({ row, action });
    setReason(
      action === "approve"
        ? `Paiement verifie (${row.transaction_ref}) sur Mobile Money / Banque.`
        : ""
    );
  };

  const handleConfirmDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    if (reason.trim().length < 10) {
      toast.error("Indiquez un motif d'audit d'au moins 10 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch(`/api/admin/api-billing/payments/${decisionTarget.row.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: decisionTarget.action,
          reason: reason.trim(),
        }),
      });
      const result = await resp.json().catch(() => null);
      if (resp.ok && result?.success) {
        toast.success(result.message || "Paiement mis a jour.");
        setDecisionTarget(null);
        setPreviewProof(null);
        onUpdated();
      } else {
        toast.error(result?.error || "Echec du traitement du justificatif.");
      }
    } catch {
      toast.error("Erreur reseau lors du traitement.");
    } finally {
      setSubmitting(false);
    }
  };

  if (payments.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-background-secondary p-8 text-center text-xs text-muted">
        Aucune preuve de paiement API soumise pour le moment.
      </div>
    );
  }

  return (
    <div className="space-y-3 font-sans tabular-nums">
      {/* Cartes empilees sous lg */}
      <div className="space-y-3 lg:hidden">
        {payments.map((p) => {
          const st = PROOF_STATUS_MAP[p.status];
          return (
            <div
              key={p.id}
              className="rounded-xl border border-border bg-background-secondary p-4 space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-ink">{p.company.name}</p>
                  {p.fiscal_profile && (
                    <span className="mt-0.5 inline-block rounded border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-ink">
                      {p.fiscal_profile.branch_name || p.fiscal_profile.name} (IFU {p.fiscal_profile.ifu})
                    </span>
                  )}
                  <p className="font-mono text-[11px] text-muted mt-0.5">
                    {p.transaction_ref} ({METHOD_LABELS[p.payment_method] || p.payment_method})
                  </p>
                </div>
                <StatusBadge label={st.label} variant={st.variant} />
              </div>

              <div className="flex items-center justify-between text-ink">
                <span>
                  {p.billing_frequency === "yearly" ? "Annuel (12 mois)" : "Mensuel (1 mois)"}
                </span>
                <strong>{formatXofAdmin(p.expected_amount_xof)}</strong>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewProof(p)}
                  className="min-h-[44px] border-border text-ink text-xs"
                >
                  <Eye className="mr-1 h-4 w-4" />
                  Voir capture
                </Button>
                {p.status === "pending" && (
                  <>
                    <Button
                      type="button"
                      onClick={() => openDecision(p, "approve")}
                      className="min-h-[44px] bg-primary text-ink text-xs font-semibold"
                    >
                      Valider
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => openDecision(p, "reject")}
                      className="min-h-[44px] border-destructive/40 text-destructive-deep dark:text-error text-xs"
                    >
                      Refuser
                    </Button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tableau Desktop (>= lg) */}
      <div className="hidden lg:block rounded-xl border border-border bg-background overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-background-secondary border-b border-border text-muted">
            <tr>
              <th className="py-3 px-3 font-semibold">Date</th>
              <th className="py-3 px-3 font-semibold">Entreprise</th>
              <th className="py-3 px-3 font-semibold">Canal &amp; reference</th>
              <th className="py-3 px-3 font-semibold">Formule</th>
              <th className="py-3 px-3 font-semibold text-right">Montant attendu</th>
              <th className="py-3 px-3 font-semibold">Statut</th>
              <th className="py-3 px-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {payments.map((p) => {
              const st = PROOF_STATUS_MAP[p.status];
              return (
                <tr key={p.id} className="hover:bg-background-secondary/50 transition-colors">
                  <td className="py-3 px-3 text-muted">
                    {new Date(p.created_at).toLocaleDateString("fr-FR")}
                  </td>
                  <td className="py-3 px-3">
                    <p className="font-semibold text-ink">{p.company.name}</p>
                    {p.fiscal_profile && (
                      <span className="mt-0.5 inline-block rounded border border-border bg-background-secondary px-2 py-0.5 text-[11px] font-medium text-ink">
                        {p.fiscal_profile.branch_name || p.fiscal_profile.name} (IFU {p.fiscal_profile.ifu})
                      </span>
                    )}
                    <span className="block font-mono text-[11px] text-muted">{p.company.ifu}</span>
                  </td>
                  <td className="py-3 px-3">
                    <p className="text-ink">{METHOD_LABELS[p.payment_method] || p.payment_method}</p>
                    <span className="font-mono text-[11px] text-muted">{p.transaction_ref}</span>
                  </td>
                  <td className="py-3 px-3 text-ink">
                    {p.billing_frequency === "yearly" ? "Annuel (12 mois)" : "Mensuel (1 mois)"}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-ink">
                    {formatXofAdmin(p.expected_amount_xof)}
                  </td>
                  <td className="py-3 px-3">
                    <StatusBadge label={st.label} variant={st.variant} />
                  </td>
                  <td className="py-3 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setPreviewProof(p)}
                        className="min-h-[36px] border-border text-ink text-xs px-2.5"
                      >
                        <Eye className="mr-1 h-3.5 w-3.5" />
                        Capture
                      </Button>
                      {p.status === "pending" && (
                        <>
                          <Button
                            type="button"
                            onClick={() => openDecision(p, "approve")}
                            className="min-h-[36px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold px-3"
                          >
                            Valider
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => openDecision(p, "reject")}
                            className="min-h-[36px] border-destructive/40 text-destructive-deep dark:text-error text-xs font-semibold px-3"
                          >
                            Refuser
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modale apercu capture privee (jamais d'URL publique) */}
      <Dialog open={Boolean(previewProof)} onOpenChange={(o) => !o && setPreviewProof(null)}>
        <DialogContent className="bg-background border-border max-w-2xl font-sans tabular-nums">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">
              Justificatif de paiement : {previewProof?.company.name}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted">
              Reference {previewProof?.transaction_ref} /{" "}
              {previewProof ? formatXofAdmin(previewProof.expected_amount_xof) : ""}
              {previewProof?.notes ? ` / Note : ${previewProof.notes}` : ""}
            </DialogDescription>
          </DialogHeader>

          {previewProof && (
            <div className="rounded-lg border border-border bg-background-secondary p-2 max-h-[65vh] overflow-auto flex items-center justify-center">
              {previewProof.proof_mime_type === "application/pdf" ? (
                <iframe
                  src={`/api/admin/api-billing/payments/${previewProof.id}/proof`}
                  title="Justificatif PDF"
                  className="w-full h-[55vh] rounded border border-border bg-background"
                />
              ) : (
                <img
                  src={`/api/admin/api-billing/payments/${previewProof.id}/proof`}
                  alt={`Capture ${previewProof.transaction_ref}`}
                  className="max-h-[58vh] w-auto object-contain rounded"
                />
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            {previewProof?.status === "pending" && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => openDecision(previewProof, "reject")}
                  className="min-h-[44px] border-destructive/40 text-destructive-deep dark:text-error text-xs font-semibold"
                >
                  <X className="mr-1.5 h-4 w-4" />
                  Refuser
                </Button>
                <Button
                  type="button"
                  onClick={() => openDecision(previewProof, "approve")}
                  className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
                >
                  <Check className="mr-1.5 h-4 w-4" />
                  Valider ce paiement
                </Button>
              </>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => setPreviewProof(null)}
              className="min-h-[44px] border-border text-ink text-xs"
            >
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modale confirmation Valider / Refuser */}
      <Dialog open={Boolean(decisionTarget)} onOpenChange={(o) => !o && setDecisionTarget(null)}>
        <DialogContent className="bg-background border-border max-w-md font-sans tabular-nums">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ink">
              {decisionTarget?.action === "approve"
                ? "Confirmer la validation du paiement"
                : "Refuser ce justificatif de paiement"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted">
              {decisionTarget?.action === "approve"
                ? "La periode API sera prolongee immediatement et toutes les relances s'arreteront."
                : "Si l'etablissement est en verification de paiement partenaire, ses cles Production seront revoquees."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmDecision} className="space-y-4 text-xs">
            <div className="space-y-1">
              <label className="block font-semibold text-ink">
                Motif (envoye au client en cas de refus, min. 10 caracteres)
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex : Capture illisible ou reference introuvable sur le releve Mobile Money."
                className="w-full rounded border border-border bg-background px-3 py-2 text-xs text-ink"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDecisionTarget(null)}
                disabled={submitting}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                Annuler
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className={
                  decisionTarget?.action === "reject"
                    ? "min-h-[44px] bg-destructive text-white hover:bg-destructive/90 text-xs font-semibold"
                    : "min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
                }
              >
                {submitting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                {decisionTarget?.action === "approve" ? "Valider le paiement" : "Confirmer le refus"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
