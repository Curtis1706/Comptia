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
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import type {
  AdminPartnerOption,
  ApiAccessRequestRow,
  ApiClientSubscriptionRow,
} from "./types";

interface ApiDecisionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "approve_request" | "reject_request" | "edit_subscription";
  requestRow?: ApiAccessRequestRow | null;
  subscriptionRow?: ApiClientSubscriptionRow | null;
  partners: AdminPartnerOption[];
  onCompleted: () => void;
}

export function ApiDecisionDialog({
  open,
  onOpenChange,
  mode,
  requestRow,
  subscriptionRow,
  partners,
  onCompleted,
}: ApiDecisionDialogProps) {
  const [billingMode, setBillingMode] = useState<"direct" | "partner">("direct");
  const [partnerAppId, setPartnerAppId] = useState<string>("");
  const [billingFrequency, setBillingFrequency] = useState<"monthly" | "yearly">("monthly");
  const [monthlyFee, setMonthlyFee] = useState("13000");
  const [annualFee, setAnnualFee] = useState("130000");
  const [includedInvoices, setIncludedInvoices] = useState("5000");
  const [overageFee, setOverageFee] = useState("3");
  const [sandboxLimit, setSandboxLimit] = useState("500");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason("");

    if (mode === "approve_request" && requestRow) {
      setBillingMode(requestRow.preferred_billing_mode);
      setPartnerAppId("");
      setBillingFrequency(requestRow.preferred_frequency);
      setMonthlyFee("13000");
      setAnnualFee("130000");
      setIncludedInvoices("5000");
      setOverageFee("3");
      setSandboxLimit("500");
      setReason("Ouverture Production approuvee suite a l'examen du dossier client.");
    } else if (mode === "edit_subscription" && subscriptionRow) {
      setBillingMode(subscriptionRow.billing_mode);
      setPartnerAppId(subscriptionRow.partner_app?.id || "");
      setBillingFrequency(subscriptionRow.billing_frequency);
      setMonthlyFee(String(subscriptionRow.monthly_fee_xof));
      setAnnualFee(String(subscriptionRow.annual_fee_xof));
      setIncludedInvoices(String(subscriptionRow.included_monthly_invoices));
      setOverageFee(String(subscriptionRow.overage_unit_fee_xof));
      setSandboxLimit(String(subscriptionRow.sandbox_daily_limit));
      setReason("");
    }
  }, [open, mode, requestRow, subscriptionRow]);

  const handlePartnerChange = (pid: string) => {
    setPartnerAppId(pid);
    const partner = partners.find((p) => p.id === pid);
    if (partner) {
      if (partner.default_monthly_fee_xof !== null) {
        setMonthlyFee(String(partner.default_monthly_fee_xof));
      }
      if (partner.default_annual_fee_xof !== null) {
        setAnnualFee(String(partner.default_annual_fee_xof));
      }
      if (partner.default_included_invoices !== null) {
        setIncludedInvoices(String(partner.default_included_invoices));
      }
      if (partner.default_overage_fee_xof !== null) {
        setOverageFee(String(partner.default_overage_fee_xof));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 10) {
      toast.error("Indiquez un motif d'audit d'au moins 10 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      let url = "";
      let method = "POST";
      let body: Record<string, unknown> = {};

      if (mode === "approve_request" && requestRow) {
        url = `/api/admin/api-billing/requests/${requestRow.id}`;
        method = "POST";
        body = {
          action: "approve",
          billing_mode: billingMode,
          partner_app_id: billingMode === "partner" && partnerAppId ? partnerAppId : null,
          billing_frequency: billingFrequency,
          monthly_fee_xof: Number(monthlyFee),
          annual_fee_xof: Number(annualFee),
          included_monthly_invoices: Number(includedInvoices),
          overage_unit_fee_xof: Number(overageFee),
          sandbox_daily_limit: Number(sandboxLimit),
          reason: reason.trim(),
        };
      } else if (mode === "reject_request" && requestRow) {
        url = `/api/admin/api-billing/requests/${requestRow.id}`;
        method = "POST";
        body = {
          action: "reject",
          reason: reason.trim(),
        };
      } else if (mode === "edit_subscription" && subscriptionRow) {
        url = `/api/admin/api-billing/subscriptions/${subscriptionRow.company_id}`;
        method = "PATCH";
        body = {
          action: "configure",
          billing_mode: billingMode,
          partner_app_id: billingMode === "partner" && partnerAppId ? partnerAppId : null,
          billing_frequency: billingFrequency,
          monthly_fee_xof: Number(monthlyFee),
          annual_fee_xof: Number(annualFee),
          included_monthly_invoices: Number(includedInvoices),
          overage_unit_fee_xof: Number(overageFee),
          sandbox_daily_limit: Number(sandboxLimit),
          reason: reason.trim(),
        };
      }

      const resp = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const result = await resp.json().catch(() => null);
      if (resp.ok && result?.success) {
        toast.success(result.message || "Decision enregistree.");
        onOpenChange(false);
        onCompleted();
      } else {
        toast.error(result?.error || "Echec de l'enregistrement.");
      }
    } catch {
      toast.error("Erreur reseau lors de l'enregistrement.");
    } finally {
      setSubmitting(false);
    }
  };

  const companyName =
    requestRow?.company.name || subscriptionRow?.company.name || "Client";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-background border-border max-w-xl font-sans tabular-nums max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ink">
            {mode === "approve_request"
              ? `Autoriser l'acces Production : ${companyName}`
              : mode === "reject_request"
              ? `Refuser la demande : ${companyName}`
              : `Conditions tarifaires et quotas : ${companyName}`}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted">
            {mode === "reject_request"
              ? "Le motif saisi sera envoye au client et enregistre dans le journal d'audit."
              : "Reglez les conditions appliquees a ce client (modifiables a tout moment sans redeployement)."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {mode !== "reject_request" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-semibold text-ink">Mode de facturation</label>
                  <select
                    value={billingMode}
                    onChange={(e) => setBillingMode(e.target.value as "direct" | "partner")}
                    className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink"
                  >
                    <option value="direct">Option B : Direct etablissement</option>
                    <option value="partner">Option A : Centralise partenaire</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-semibold text-ink">Periodicite par defaut</label>
                  <select
                    value={billingFrequency}
                    onChange={(e) => setBillingFrequency(e.target.value as "monthly" | "yearly")}
                    className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink"
                  >
                    <option value="monthly">Mensuel</option>
                    <option value="yearly">Annuel</option>
                  </select>
                </div>
              </div>

              {billingMode === "partner" && (
                <div className="space-y-1">
                  <label className="block font-semibold text-ink">Partenaire OAuth2 rattache</label>
                  <select
                    value={partnerAppId}
                    onChange={(e) => handlePartnerChange(e.target.value)}
                    className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink"
                  >
                    <option value="">-- Selectionner un partenaire --</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.slug})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-semibold text-ink">
                    Forfait mensuel (FCFA TTC, 0 = exonere)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={monthlyFee}
                    onChange={(e) => setMonthlyFee(e.target.value)}
                    className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-ink">
                    Forfait annuel (FCFA TTC)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={annualFee}
                    onChange={(e) => setAnnualFee(e.target.value)}
                    className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block font-semibold text-ink">Factures incluses / mois</label>
                  <input
                    type="number"
                    min={0}
                    value={includedInvoices}
                    onChange={(e) => setIncludedInvoices(e.target.value)}
                    className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-ink">Depassement (FCFA / fact.)</label>
                  <input
                    type="number"
                    min={0}
                    value={overageFee}
                    onChange={(e) => setOverageFee(e.target.value)}
                    className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-ink">Plafond Sandbox / jour</label>
                  <input
                    type="number"
                    min={1}
                    value={sandboxLimit}
                    onChange={(e) => setSandboxLimit(e.target.value)}
                    className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink"
                  />
                </div>
              </div>
            </>
          )}

          <div className="space-y-1">
            <label className="block font-semibold text-ink">
              Motif de la decision (journal d&apos;audit, min. 10 caracteres)
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                mode === "reject_request"
                  ? "Ex : IFU non verifie ou dossier commercial incomplet."
                  : "Ex : Validation tarif standard ou accord commercial specifique."
              }
              className="w-full rounded border border-border bg-background px-3 py-2 text-xs text-ink"
            />
          </div>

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
              className={
                mode === "reject_request"
                  ? "min-h-[44px] bg-destructive text-white hover:bg-destructive/90 text-xs font-semibold"
                  : "min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
              }
            >
              {submitting ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : mode === "reject_request" ? (
                <X className="mr-1.5 h-4 w-4" />
              ) : (
                <Check className="mr-1.5 h-4 w-4" />
              )}
              {mode === "approve_request"
                ? "Autoriser l'acces"
                : mode === "reject_request"
                ? "Confirmer le refus"
                : "Enregistrer les conditions"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
