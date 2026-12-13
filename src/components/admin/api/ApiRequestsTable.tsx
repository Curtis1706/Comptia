"use client";

import React, { useState } from "react";
import { Check, ChevronDown, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge, type StatusVariant } from "@/components/admin/StatusBadge";
import type { ApiAccessRequestRow } from "./types";

interface ApiRequestsTableProps {
  requests: ApiAccessRequestRow[];
  onApprove: (row: ApiAccessRequestRow) => void;
  onReject: (row: ApiAccessRequestRow) => void;
}

const USE_CASE_LABELS: Record<string, string> = {
  pos: "Caisse / POS",
  erp: "ERP",
  ecommerce: "E-commerce",
  partenaire: "Partenaire",
  autre: "Autre",
};

const REQUEST_STATUS_MAP: Record<string, { label: string; variant: StatusVariant }> = {
  pending: { label: "En attente", variant: "warning" },
  approved: { label: "Approuvee", variant: "success" },
  rejected: { label: "Refusee", variant: "error" },
  cancelled: { label: "Annulee", variant: "neutral" },
};

export function ApiRequestsTable({
  requests,
  onApprove,
  onReject,
}: ApiRequestsTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (requests.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-background-secondary p-8 text-center text-xs text-muted">
        Aucune demande d&apos;acces Production enregistree pour le moment.
      </div>
    );
  }

  return (
    <div className="space-y-3 font-sans tabular-nums">
      {/* Cartes empilees sous lg */}
      <div className="space-y-3 lg:hidden">
        {requests.map((r) => {
          const st = REQUEST_STATUS_MAP[r.status] || { label: r.status, variant: "neutral" as const };
          return (
            <div
              key={r.id}
              className="rounded-xl border border-border bg-background-secondary p-4 space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-ink">{r.company.name}</p>
                  <p className="text-[11px] text-muted font-mono">IFU {r.company.ifu}</p>
                </div>
                <StatusBadge label={st.label} variant={st.variant} />
              </div>

              <div className="grid grid-cols-2 gap-2 text-muted">
                <div>
                  <span className="block text-[11px]">Demandeur</span>
                  <span className="text-ink">{r.requested_by_user.name}</span>
                </div>
                <div>
                  <span className="block text-[11px]">Usage / Volume</span>
                  <span className="text-ink">
                    {USE_CASE_LABELS[r.use_case] || r.use_case} ({r.estimated_monthly_volume.toLocaleString("fr-FR")}/mois)
                  </span>
                </div>
              </div>

              {r.notes && <p className="text-[11px] text-muted">{r.notes}</p>}
              {r.decision_reason && (
                <p className="text-[11px] text-muted">Motif : {r.decision_reason}</p>
              )}

              {r.status === "pending" && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    onClick={() => onApprove(r)}
                    className="min-h-[44px] flex-1 bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
                  >
                    <Check className="mr-1 h-4 w-4" aria-hidden="true" />
                    Accepter
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onReject(r)}
                    className="min-h-[44px] flex-1 border-destructive/40 text-destructive-deep dark:text-error text-xs font-semibold"
                  >
                    <X className="mr-1 h-4 w-4" aria-hidden="true" />
                    Refuser
                  </Button>
                </div>
              )}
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
              <th className="py-3 px-3 font-semibold">Demandeur</th>
              <th className="py-3 px-3 font-semibold">Usage</th>
              <th className="py-3 px-3 font-semibold text-right">Volume estime</th>
              <th className="py-3 px-3 font-semibold">Date</th>
              <th className="py-3 px-3 font-semibold">Statut</th>
              <th className="py-3 px-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {requests.map((r) => {
              const st = REQUEST_STATUS_MAP[r.status] || {
                label: r.status,
                variant: "neutral" as const,
              };
              const expanded = expandedId === r.id;

              return (
                <React.Fragment key={r.id}>
                  <tr className="hover:bg-background-secondary/50 transition-colors">
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : r.id)}
                        aria-label={expanded ? "Replier les details" : "Afficher les details"}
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
                      <p className="font-semibold text-ink">{r.company.name}</p>
                      <span className="font-mono text-[11px] text-muted">{r.company.ifu}</span>
                    </td>
                    <td className="py-3 px-3">
                      <p className="text-ink">{r.requested_by_user.name}</p>
                      <span className="text-[11px] text-muted">{r.requested_by_user.email}</span>
                    </td>
                    <td className="py-3 px-3 text-ink">
                      {USE_CASE_LABELS[r.use_case] || r.use_case}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-ink">
                      {r.estimated_monthly_volume.toLocaleString("fr-FR")} / mois
                    </td>
                    <td className="py-3 px-3 text-muted">
                      {new Date(r.created_at).toLocaleDateString("fr-FR")}
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge label={st.label} variant={st.variant} />
                    </td>
                    <td className="py-3 px-3 text-right">
                      {r.status === "pending" ? (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            onClick={() => onApprove(r)}
                            className="min-h-[36px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold px-3"
                          >
                            Accepter
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => onReject(r)}
                            className="min-h-[36px] border-destructive/40 text-destructive-deep dark:text-error text-xs font-semibold px-3"
                          >
                            Refuser
                          </Button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-muted">
                          {r.reviewed_by_admin?.name || "Traitee"}
                        </span>
                      )}
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="bg-background-secondary/40">
                      <td colSpan={8} className="px-10 py-3 text-xs space-y-1.5">
                        <div className="flex flex-wrap gap-6 text-muted">
                          <span>
                            Formule demandee :{" "}
                            <strong className="text-ink">
                              {r.preferred_billing_mode === "partner" ? "Option A (Partenaire)" : "Option B (Direct)"}
                            </strong>
                          </span>
                          <span>
                            Rythme :{" "}
                            <strong className="text-ink">
                              {r.preferred_frequency === "yearly" ? "Annuel" : "Mensuel"}
                            </strong>
                          </span>
                        </div>
                        {r.notes && (
                          <p className="text-ink">
                            <span className="text-muted">Commentaire client : </span>
                            {r.notes}
                          </p>
                        )}
                        {r.decision_reason && (
                          <p className="text-ink">
                            <span className="text-muted">Motif enregistre : </span>
                            {r.decision_reason}
                          </p>
                        )}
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
