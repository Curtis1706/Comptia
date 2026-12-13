"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import type { AdminPaymentConfigData } from "./types";

interface ApiPaymentConfigFormProps {
  config: AdminPaymentConfigData;
  onSaved: () => void;
}

export function ApiPaymentConfigForm({ config, onSaved }: ApiPaymentConfigFormProps) {
  const [mobileNumber, setMobileNumber] = useState(config.mobile_number || "");
  const [holderName, setHolderName] = useState(config.holder_name || "");
  const [networksRaw, setNetworksRaw] = useState(
    (config.networks || ["MTN MoMo", "Moov Money", "Celtiis Cash"]).join(", ")
  );
  const [bankDetails, setBankDetails] = useState(config.bank_details || "");
  const [instructions, setInstructions] = useState(config.instructions || "");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMobileNumber(config.mobile_number || "");
    setHolderName(config.holder_name || "");
    setNetworksRaw((config.networks || ["MTN MoMo", "Moov Money", "Celtiis Cash"]).join(", "));
    setBankDetails(config.bank_details || "");
    setInstructions(config.instructions || "");
  }, [config]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const networks = networksRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (mobileNumber.trim().length < 4 || holderName.trim().length < 2) {
      toast.error("Renseignez le numero Mobile Money et le nom du titulaire.");
      return;
    }
    if (networks.length === 0) {
      toast.error("Indiquez au moins un reseau Mobile Money.");
      return;
    }
    if (reason.trim().length < 10) {
      toast.error("Indiquez un motif d'audit d'au moins 10 caracteres.");
      return;
    }

    setSaving(true);
    try {
      const resp = await fetch("/api/admin/api-billing/payment-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          mobile_number: mobileNumber.trim(),
          holder_name: holderName.trim(),
          networks,
          bank_details: bankDetails.trim() || null,
          instructions: instructions.trim() || null,
          reason: reason.trim(),
        }),
      });
      const result = await resp.json().catch(() => null);
      if (resp.ok && result?.success) {
        toast.success("Coordonnees officielles de paiement API enregistrees.");
        setReason("");
        onSaved();
      } else {
        toast.error(result?.error || "Echec de la mise a jour.");
      }
    } catch {
      toast.error("Erreur reseau lors de la sauvegarde.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-border bg-background-secondary p-5 space-y-4 text-xs font-sans tabular-nums max-w-2xl"
    >
      <div>
        <h3 className="text-sm font-semibold text-ink">
          Coordonnees officielles affichees aux clients API
        </h3>
        <p className="text-muted mt-0.5">
          Ces informations s&apos;affichent dans Parametres &gt; Integrations lorsqu&apos;un client ou partenaire soumet une preuve de paiement.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="block font-semibold text-ink">Numero Mobile Money</label>
          <input
            type="text"
            value={mobileNumber}
            onChange={(e) => setMobileNumber(e.target.value)}
            placeholder="Ex : +229 01 62 XX XX XX"
            className="w-full min-h-[44px] rounded border border-border bg-background px-3 font-mono text-ink"
          />
        </div>

        <div className="space-y-1">
          <label className="block font-semibold text-ink">Titulaire du compte</label>
          <input
            type="text"
            value={holderName}
            onChange={(e) => setHolderName(e.target.value)}
            placeholder="Ex : Harry ALOHOUTADE"
            className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-ink"
          />
        </div>
      </div>

      <div className="space-y-1">
        <label className="block font-semibold text-ink">
          Reseaux acceptes (separes par des virgules)
        </label>
        <input
          type="text"
          value={networksRaw}
          onChange={(e) => setNetworksRaw(e.target.value)}
          placeholder="MTN MoMo, Moov Money, Celtiis Cash"
          className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-ink"
        />
      </div>

      <div className="space-y-1">
        <label className="block font-semibold text-ink">
          Coordonnees bancaires RIB / IBAN (optionnel)
        </label>
        <textarea
          rows={2}
          value={bankDetails}
          onChange={(e) => setBankDetails(e.target.value)}
          placeholder="Banque, titulaire et numero de compte si applicable..."
          className="w-full rounded border border-border bg-background px-3 py-2 text-ink"
        />
      </div>

      <div className="space-y-1">
        <label className="block font-semibold text-ink">Consignes affichees au client</label>
        <textarea
          rows={2}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Consignes pour le transfert et le depot de capture..."
          className="w-full rounded border border-border bg-background px-3 py-2 text-ink"
        />
      </div>

      <div className="space-y-1">
        <label className="block font-semibold text-ink">
          Motif de la modification (journal d&apos;audit, min. 10 caracteres)
        </label>
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ex : Configuration initiale du numero Mobile Money officiel"
          className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-ink"
        />
      </div>

      <Button
        type="submit"
        disabled={saving}
        className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 font-semibold text-xs"
      >
        {saving ? (
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
        ) : (
          <Save className="mr-1.5 h-4 w-4" />
        )}
        Enregistrer les coordonnees
      </Button>
    </form>
  );
}
