"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge, type StatusVariant } from "@/components/admin/StatusBadge";
import { formatXofAdmin, type ApiClientSubscriptionRow } from "./types";

interface ApiClientsTableProps {
  clients: ApiClientSubscriptionRow[];
  onEditContract: (row: ApiClientSubscriptionRow) => void;
  onRevokeProduction: (row: ApiClientSubscriptionRow) => void;
  onReinstateProduction: (row: ApiClientSubscriptionRow) => void;
  onToggleSandboxBlock: (row: ApiClientSubscriptionRow) => void;
  onInspectClient: (row: ApiClientSubscriptionRow) => void;
}

const ACCESS_MAP: Record<
  ApiClientSubscriptionRow["access_status"],
  { label: string; variant: StatusVariant }
> = {
  none: { label: "Non active", variant: "neutral" },
  pending: { label: "En attente", variant: "warning" },
  approved: { label: "Autorise", variant: "success" },
  rejected: { label: "Refuse", variant: "error" },
  revoked: { label: "Revoque", variant: "error" },
};

const BILLING_MAP: Record<
  ApiClientSubscriptionRow["billing_status"],
  { label: string; variant: StatusVariant }
> = {
  not_started: { label: "Pret", variant: "neutral" },
  trialing: { label: "Essai 7j", variant: "primary" },
  active: { label: "Actif", variant: "success" },
  grace: { label: "Grace 3j", variant: "warning" },
  payment_review: { label: "Paiement a verif.", variant: "warning" },
  suspended: { label: "Suspendu", variant: "error" },
};

export function ApiClientsTable({
  clients,
  onEditContract,
  onRevokeProduction,
  onReinstateProduction,
  onToggleSandboxBlock,
  onInspectClient,
}: ApiClientsTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (clients.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-background-secondary p-8 text-center text-xs text-muted">
        Aucun dossier API enregistre pour les filtres actuels.
      </div>
    );
  }

  return (
    <div className="space-y-3 font-sans tabular-nums">
      {/* Cartes empilees sous lg */}
      <div className="space-y-3 lg:hidden">
        {clients.map((c) => {
          const acc = ACCESS_MAP[c.access_status];
          const bil = BILLING_MAP[c.billing_status];
          return (
            <div
              key={c.id}
              className="rounded-xl border border-border bg-background-secondary p-4 space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-ink">{c.company.name}</p>
                  <p className="text-[11px] text-muted font-mono">IFU {c.company.ifu}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <StatusBadge label={acc.label} variant={acc.variant} />
                  {c.access_status === "approved" && (
                    <StatusBadge label={bil.label} variant={bil.variant} />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-muted">
                <div>
                  <span className="block text-[11px]">Forfait</span>
                  <span className="text-ink font-semibold">
                    {formatXofAdmin(c.monthly_fee_xof)} / mois
                  </span>
                </div>
                <div>
                  <span className="block text-[11px]">Certifiees ce mois</span>
                  <span className="text-ink font-semibold">
                    {c.usage.certified_invoices.toLocaleString("fr-FR")} /{" "}
                    {c.included_monthly_invoices.toLocaleString("fr-FR")}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onInspectClient(c)}
                  className="min-h-[44px] border-border text-ink text-xs"
                >
                  <Eye className="mr-1 h-4 w-4" />
                  Details
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onEditContract(c)}
                  className="min-h-[44px] border-border text-ink text-xs"
                >
                  <Sliders className="mr-1 h-4 w-4" />
                  Tarif
                </Button>
                {c.access_status === "approved" ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onRevokeProduction(c)}
                    className="min-h-[44px] border-destructive/40 text-destructive-deep dark:text-error text-xs"
                  >
                    Revoquer
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={() => onReinstateProduction(c)}
                    className="min-h-[44px] bg-primary text-ink text-xs font-semibold"
                  >
                    Autoriser
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tableau repliable Desktop (>= lg) */}
      <div className="hidden lg:block rounded-xl border border-border bg-background overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-background-secondary border-b border-border text-muted">
            <tr>
              <th className="py-3 px-3 w-8" />
              <th className="py-3 px-3 font-semibold">Entreprise</th>
              <th className="py-3 px-3 font-semibold">Autorisation</th>
              <th className="py-3 px-3 font-semibold">Facturation</th>
              <th className="py-3 px-3 font-semibold">Forfait &amp; mode</th>
              <th className="py-3 px-3 font-semibold text-right">Conso mois</th>
              <th className="py-3 px-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {clients.map((c) => {
              const acc = ACCESS_MAP[c.access_status];
              const bil = BILLING_MAP[c.billing_status];
              const expanded = expandedId === c.id;

              return (
                <React.Fragment key={c.id}>
                  <tr className="hover:bg-background-secondary/50 transition-colors">
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : c.id)}
                        aria-label={expanded ? "Replier" : "Developper"}
                        className="p-1 text-muted hover:text-ink cursor-pointer"
                      >
                        {expanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-ink">{c.company.name}</p>
                      <span className="font-mono text-[11px] text-muted">{c.company.ifu}</span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge label={acc.label} variant={acc.variant} />
                        {c.sandbox_blocked && (
                          <StatusBadge label="Sandbox bloque" variant="error" />
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge label={bil.label} variant={bil.variant} />
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-ink">
                        {formatXofAdmin(c.monthly_fee_xof)} / mois
                      </p>
                      <span className="text-[11px] text-muted">
                        {c.billing_mode === "partner"
                          ? `Partenaire : ${c.partner_app?.name || "Option A"}`
                          : "Direct (Option B)"}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <p className="font-semibold text-ink">
                        {c.usage.certified_invoices.toLocaleString("fr-FR")} /{" "}
                        {c.included_monthly_invoices.toLocaleString("fr-FR")}
                      </p>
                      {c.usage.overage_invoices > 0 && (
                        <span className="text-[11px] text-warning-deep dark:text-warning">
                          +{c.usage.overage_invoices.toLocaleString("fr-FR")} depassement
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => onInspectClient(c)}
                          title="Fiche technique & activite"
                          className="min-h-[36px] border-border text-ink text-xs px-2.5"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => onEditContract(c)}
                          className="min-h-[36px] border-border text-ink text-xs px-2.5"
                        >
                          Modifier
                        </Button>
                        {c.access_status === "approved" ? (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => onRevokeProduction(c)}
                            className="min-h-[36px] border-destructive/40 text-destructive-deep dark:text-error text-xs px-2.5"
                          >
                            Revoquer
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            onClick={() => onReinstateProduction(c)}
                            className="min-h-[36px] bg-primary text-ink text-xs font-semibold px-2.5"
                          >
                            Autoriser
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="bg-background-secondary/40">
                      <td colSpan={7} className="px-10 py-3 text-xs space-y-2">
                        <div className="flex flex-wrap items-center gap-6 text-muted">
                          <span>
                            Annuel : <strong className="text-ink">{formatXofAdmin(c.annual_fee_xof)}</strong>
                          </span>
                          <span>
                            Depassement : <strong className="text-ink">{formatXofAdmin(c.overage_unit_fee_xof)}/facture</strong>
                          </span>
                          <span>
                            Plafond Sandbox : <strong className="text-ink">{c.sandbox_daily_limit}/jour</strong>
                          </span>
                          <span>
                            Cles actives : <strong className="text-ink">{c.active_live_keys} Live / {c.active_test_keys} Test</strong>
                          </span>
                          <span>
                            Appels 1h : <strong className="text-ink">{c.calls_1h}</strong> ({c.errors_24h} erreurs 24h)
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => onToggleSandboxBlock(c)}
                            className="min-h-[36px] border-border text-ink text-xs"
                          >
                            {c.sandbox_blocked ? (
                              <>
                                <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                                Debloquer le Sandbox
                              </>
                            ) : (
                              <>
                                <Lock className="mr-1.5 h-3.5 w-3.5" />
                                Bloquer le Sandbox (abus)
                              </>
                            )}
                          </Button>
                          {c.decision_reason && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                              <ShieldAlert className="h-3.5 w-3.5" />
                              Dernier motif : {c.decision_reason}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
