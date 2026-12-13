"use client";

import React from "react";
import { Gauge, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface ApiUsageMeterProps {
  certifiedInvoices: number;
  includedQuota: number;
  overageInvoices: number;
  overageUnitFeeXof: number;
  estimatedTotalDueXof: number;
  billingMonth?: string;
}

function formatXof(value: number): string {
  return (
    new Intl.NumberFormat("fr-FR")
      .format(Math.round(value))
      .replace(/[\u202F\u00A0\s]/g, " ") + " FCFA"
  );
}

export function ApiUsageMeter({
  certifiedInvoices,
  includedQuota,
  overageInvoices,
  overageUnitFeeXof,
  estimatedTotalDueXof,
  billingMonth,
}: ApiUsageMeterProps) {
  const safeQuota = Math.max(1, includedQuota);
  const ratio = Math.min(100, Math.round((certifiedInvoices / safeQuota) * 100));
  const isOver = overageInvoices > 0;
  const isNear = !isOver && ratio >= 80;

  return (
    <div className="rounded-lg border border-border bg-background p-4 space-y-3 font-sans tabular-nums">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gauge className="h-4 w-4 text-ink shrink-0" aria-hidden="true" />
          <h4 className="text-xs font-semibold text-ink">
            Consommation du mois {billingMonth ? `(${billingMonth})` : "en cours"}
          </h4>
        </div>
        <span className="text-xs font-semibold text-ink">
          {certifiedInvoices.toLocaleString("fr-FR")} / {includedQuota.toLocaleString("fr-FR")} factures incluses
        </span>
      </div>

      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-background-secondary border border-border"
        role="progressbar"
        aria-valuenow={Math.min(certifiedInvoices, safeQuota)}
        aria-valuemin={0}
        aria-valuemax={safeQuota}
        aria-label="Volume mensuel de factures certifiees par API"
      >
        <div
          className={cn(
            "h-full transition-all",
            isOver ? "bg-warning" : isNear ? "bg-warning" : "bg-primary"
          )}
          style={{ width: `${ratio}%` }}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        <div className="rounded border border-border bg-background-secondary p-2.5">
          <span className="block text-[11px] text-muted">Factures certifiees</span>
          <span className="font-semibold text-ink">
            {certifiedInvoices.toLocaleString("fr-FR")}
          </span>
        </div>
        <div className="rounded border border-border bg-background-secondary p-2.5">
          <span className="block text-[11px] text-muted">Depassement</span>
          <span className={cn("font-semibold", isOver ? "text-warning-deep dark:text-warning" : "text-ink")}>
            {overageInvoices.toLocaleString("fr-FR")} facture(s)
          </span>
        </div>
        <div className="rounded border border-border bg-background-secondary p-2.5">
          <span className="block text-[11px] text-muted">Montant estime du mois</span>
          <span className="font-semibold text-ink">{formatXof(estimatedTotalDueXof)}</span>
        </div>
      </div>

      <p className="flex items-start gap-2 text-[11px] text-muted leading-relaxed">
        <ShieldCheck className="h-3.5 w-3.5 text-success-deep dark:text-success shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Vos {includedQuota.toLocaleString("fr-FR")} premieres factures certifiees du mois sont comprises dans votre forfait. En cas de depassement, votre caisse continue de fonctionner sans aucune coupure au tarif de {formatXof(overageUnitFeeXof)} par facture supplementaire.
        </span>
      </p>
    </div>
  );
}
