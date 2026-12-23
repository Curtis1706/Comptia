"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Loader2, Lock, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { usePlanCapabilities } from "@/hooks/usePlanCapabilities";
import {
  PRO_MODULE_HIGHLIGHTS,
  PRO_MODULE_LABELS,
  type PlanGatedModule,
} from "@/constants/subscription-plans";

interface PlanLockedScreenProps {
  module: PlanGatedModule;
}

export function PlanLockedScreen({ module }: PlanLockedScreenProps) {
  const { trialEligible, canManageBilling, refreshCapabilities } = usePlanCapabilities();
  const [loading, setLoading] = useState(false);

  const label = PRO_MODULE_LABELS[module];
  const highlights = PRO_MODULE_HIGHLIGHTS[module] ?? [];

  const handleStartTrial = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings/billing/start-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ billing_frequency: "monthly" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Impossible d'activer l'essai gratuit Pro.");
        return;
      }
      toast.success("Essai gratuit Pro de 14 jours active.");
      await refreshCapabilities();
    } catch {
      toast.error("Erreur reseau lors de l'activation.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl my-6 rounded-xl border border-border bg-background p-6 sm:p-8 text-ink">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-11 h-11 rounded-lg bg-primary/20 text-ink flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
            Disponible des le Plan Pro
          </span>
          <h1 className="text-xl font-bold text-ink">{label}</h1>
        </div>
      </div>

      <p className="text-sm text-text-muted leading-relaxed mb-5">
        Votre entreprise utilise actuellement le Plan Gratuit (qui inclut jusqu'a 10 factures certifiees DGI par mois, les devis, les clients et l'export comptable de base). Activez le Plan Pro pour debloquer ce module.
      </p>

      <div className="rounded-lg border border-border bg-background-secondary p-4 mb-6 space-y-2.5">
        {highlights.map((item) => (
          <div key={item} className="flex items-start gap-2.5 text-sm text-ink">
            <CheckCircle2 className="w-4 h-4 text-success-deep shrink-0 mt-0.5" />
            <span>{item}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        {canManageBilling ? (
          trialEligible ? (
            <button
              type="button"
              onClick={handleStartTrial}
              disabled={loading}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-primary text-ink font-semibold text-sm hover:bg-primary-hover transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Activation en cours...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Demarrer mon essai Pro 14 jours</span>
                </>
              )}
            </button>
          ) : (
            <Link
              href="/parametres?tab=billing"
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-primary text-ink font-semibold text-sm hover:bg-primary-hover transition-colors inline-flex items-center justify-center gap-2"
            >
              <span>Passer au Plan Pro (15 000 FCFA/mois)</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          )
        ) : (
          <div className="rounded-lg border border-border bg-background-secondary px-4 py-3 text-xs text-ink">
            Demandez au proprietaire ou a l'administrateur de votre espace d'activer le Plan Pro depuis Parametres &gt; Abonnement et facturation.
          </div>
        )}

        <Link
          href="/parametres?tab=billing"
          className="min-h-[44px] px-4 py-2.5 rounded-lg border border-border bg-background text-ink font-medium text-sm hover:bg-background-secondary transition-colors inline-flex items-center justify-center"
        >
          Voir mon abonnement
        </Link>
      </div>
    </div>
  );
}
