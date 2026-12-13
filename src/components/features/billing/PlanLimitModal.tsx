"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Loader2, Lock, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import type { PlanLimitEventPayload } from "@/lib/fetcher";
import { usePlanCapabilities } from "@/hooks/usePlanCapabilities";
import { PRO_MODULE_LABELS, type PlanGatedModule } from "@/constants/subscription-plans";

export function PlanLimitModal() {
  const [payload, setPayload] = useState<PlanLimitEventPayload | null>(null);
  const [startingTrial, setStartingTrial] = useState(false);
  const { trialEligible, canManageBilling, refreshCapabilities } = usePlanCapabilities();

  useEffect(() => {
    const onPlanLimit = (e: Event) => {
      const custom = e as CustomEvent<PlanLimitEventPayload>;
      if (custom.detail) {
        setPayload(custom.detail);
      }
    };
    window.addEventListener("ceilow:plan-limit", onPlanLimit);
    return () => window.removeEventListener("ceilow:plan-limit", onPlanLimit);
  }, []);

  useEffect(() => {
    if (!payload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPayload(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [payload]);

  if (!payload) return null;

  const { code, error, plan_limit } = payload;
  const isModuleLock = code === "PLAN_MODULE_LOCKED";
  const canTryFree = (plan_limit.trial_eligible || trialEligible) && canManageBilling;

  const moduleName =
    plan_limit.module && plan_limit.module in PRO_MODULE_LABELS
      ? PRO_MODULE_LABELS[plan_limit.module as PlanGatedModule]
      : null;

  const resetDateText = plan_limit.reset_at
    ? new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(new Date(plan_limit.reset_at))
    : null;

  const handleStartTrial = async () => {
    setStartingTrial(true);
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
      toast.success("Essai gratuit Pro de 14 jours active. Vous pouvez continuer votre action.");
      await refreshCapabilities();
      setPayload(null);
    } catch {
      toast.error("Erreur reseau lors de l'activation de l'essai gratuit.");
    } finally {
      setStartingTrial(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-limit-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-background p-5 sm:p-6 shadow-lg text-ink">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/20 text-ink flex items-center justify-center shrink-0">
              {isModuleLock ? <Lock className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </div>
            <div>
              <h2 id="plan-limit-modal-title" className="text-base font-bold text-ink">
                {isModuleLock
                  ? moduleName
                    ? `${moduleName} reserve au Plan Pro`
                    : "Fonctionnalite reservee au Plan Pro"
                  : "Plafond de votre forfait atteint"}
              </h2>
              <p className="text-xs text-text-muted">
                {plan_limit.limit !== null && !isModuleLock
                  ? `Utilisation actuelle : ${plan_limit.used} / ${plan_limit.limit}`
                  : "Mise a niveau requise pour continuer cette action"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPayload(null)}
            aria-label="Fermer"
            title="Fermer"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-text-muted hover:text-ink hover:bg-background-secondary transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-ink leading-relaxed mb-4">{error}</p>

        {resetDateText && (
          <div className="mb-4 rounded-lg border border-border bg-background-secondary px-3.5 py-2.5 text-xs text-text-muted">
            Reinitialisation automatique du compteur mensuel le{" "}
            <strong className="text-ink">{resetDateText}</strong> (00h00 heure du Benin). Vos donnees deja enregistrees restent consultables et exportables.
          </div>
        )}

        {!canManageBilling ? (
          <div className="rounded-lg border border-border bg-background-secondary px-3.5 py-3 text-xs text-ink mb-4">
            Seul le proprietaire ou l'administrateur du compte entreprise peut modifier l'abonnement ou activer le Plan Pro.
          </div>
        ) : null}

        <div className="flex flex-col sm:flex-row-reverse items-stretch sm:items-center gap-2.5 pt-1">
          {canTryFree ? (
            <button
              type="button"
              onClick={handleStartTrial}
              disabled={startingTrial}
              className="min-h-[44px] px-4 py-2.5 rounded-lg bg-primary text-ink font-semibold text-sm hover:bg-primary-hover transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {startingTrial ? (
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
          ) : canManageBilling ? (
            <Link
              href={plan_limit.upgrade_url || "/parametres?tab=billing"}
              onClick={() => setPayload(null)}
              className="min-h-[44px] px-4 py-2.5 rounded-lg bg-primary text-ink font-semibold text-sm hover:bg-primary-hover transition-colors flex items-center justify-center gap-2"
            >
              <span>Passer au Plan Pro</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => setPayload(null)}
            className="min-h-[44px] px-4 py-2.5 rounded-lg border border-border bg-background text-ink font-medium text-sm hover:bg-background-secondary transition-colors cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
