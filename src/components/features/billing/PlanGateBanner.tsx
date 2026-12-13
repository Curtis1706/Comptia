"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Lock, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { usePlanCapabilities } from "@/hooks/usePlanCapabilities";
import { PRO_MODULE_LABELS, type PlanGatedModule } from "@/constants/subscription-plans";

interface PlanGateBannerProps {
  module: PlanGatedModule;
  customMessage?: string;
}

export function PlanGateBanner({ module, customMessage }: PlanGateBannerProps) {
  const { trialEligible, canManageBilling, refreshCapabilities } = usePlanCapabilities();
  const [loading, setLoading] = useState(false);

  const label = PRO_MODULE_LABELS[module];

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
      toast.success("Essai gratuit Pro de 14 jours active. Ce module est maintenant debloque.");
      await refreshCapabilities();
    } catch {
      toast.error("Erreur reseau lors de l'activation.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mb-5 rounded-xl border border-border bg-background p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-background-secondary border border-border text-ink flex items-center justify-center shrink-0">
          <Lock className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-ink">
            {label} en mode lecture seule (Plan Gratuit)
          </h3>
          <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
            {customMessage ||
              "Vous pouvez consulter et exporter votre historique existant en PDF ou Excel. La creation, le calcul et la validation sont reserves a partir du Plan Pro."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {canManageBilling ? (
          trialEligible ? (
            <button
              type="button"
              onClick={handleStartTrial}
              disabled={loading}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-primary text-ink text-xs font-semibold hover:bg-primary-hover transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Activation...</span>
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
              className="min-h-[44px] px-4 py-2 rounded-lg bg-primary text-ink text-xs font-semibold hover:bg-primary-hover transition-colors inline-flex items-center gap-2"
            >
              <span>Passer au Plan Pro</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          )
        ) : (
          <span className="text-xs font-medium text-text-muted">
            Contactez votre dirigeant pour activer le Plan Pro.
          </span>
        )}
      </div>
    </div>
  );
}
