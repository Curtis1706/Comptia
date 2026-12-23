"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";
import { usePlanCapabilities } from "@/hooks/usePlanCapabilities";

export function TrialExpiryBanner() {
  const { effectivePlan, status, trialDaysRemaining, canManageBilling } = usePlanCapabilities();

  if (
    effectivePlan !== "pro" ||
    status !== "trialing" ||
    trialDaysRemaining === null ||
    trialDaysRemaining > 3
  ) {
    return null;
  }

  return (
    <div className="mb-4 rounded-xl border border-warning/40 bg-background px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-warning/15 text-warning-deep flex items-center justify-center shrink-0">
          <Clock className="w-4 h-4" />
        </div>
        <p className="text-xs sm:text-sm text-ink">
          <strong>
            {trialDaysRemaining <= 0
              ? "Votre essai gratuit Pro se termine aujourd'hui."
              : trialDaysRemaining === 1
              ? "Dernier jour de votre essai gratuit Pro."
              : `Il reste ${trialDaysRemaining} jours a votre essai gratuit Pro.`}
          </strong>{" "}
          <span className="text-text-muted">
            Sans reglement valide a l'echeance, votre compte basculera automatiquement sur le Plan Gratuit tout en conservant toutes vos donnees et exports.
          </span>
        </p>
      </div>

      {canManageBilling && (
        <Link
          href="/parametres?tab=billing"
          className="min-h-[44px] px-4 py-2 rounded-lg bg-primary text-ink font-semibold text-xs hover:bg-primary-hover transition-colors inline-flex items-center justify-center gap-1.5 shrink-0"
        >
          <span>Activer mon Plan Pro</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      )}
    </div>
  );
}
