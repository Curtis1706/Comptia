"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, Download } from "lucide-react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import {
  formatXofAdmin,
  type DirectEstablishmentStatement,
  type PartnerConsolidatedStatement,
} from "./types";

interface ApiStatementsTableProps {
  billingMonth: string;
  onMonthChange: (month: string) => void;
  partnerStatements: PartnerConsolidatedStatement[];
  directStatements: DirectEstablishmentStatement[];
}

export function ApiStatementsTable({
  billingMonth,
  onMonthChange,
  partnerStatements,
  directStatements,
}: ApiStatementsTableProps) {
  const [expandedPartnerId, setExpandedPartnerId] = useState<string | null>(null);

  const totalPartnerDue = partnerStatements.reduce((s, p) => s + p.total_due_xof, 0);
  const totalDirectDue = directStatements.reduce((s, d) => s + d.total_due_xof, 0);

  return (
    <div className="space-y-5 font-sans tabular-nums text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-border bg-background-secondary p-4">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            Releves mensuels API (Option A Partenaires et Option B Directs)
          </h3>
          <p className="text-muted mt-0.5">
            Les comptes Sandbox seuls et les comptes en essai gratuit sont exclus des montants facturables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={billingMonth}
            onChange={(e) => onMonthChange(e.target.value)}
            aria-label="Mois du releve"
            className="min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink"
          />
          <a
            href={`/api/admin/api-billing?month=${encodeURIComponent(billingMonth)}&format=csv`}
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded border border-border bg-background text-xs font-semibold text-ink hover:bg-background-secondary transition-colors"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Exporter CSV
          </a>
        </div>
      </div>

      {/* Section Option A : Partenaires consolides */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Option A : Partenaires consolides ({partnerStatements.length})
          </h4>
          <span className="font-semibold text-ink">Total : {formatXofAdmin(totalPartnerDue)}</span>
        </div>

        {partnerStatements.length === 0 ? (
          <div className="rounded-xl border border-border bg-background-secondary p-5 text-center text-muted">
            Aucun etablissement partenaire facturable sur {billingMonth}.
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-background overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-background-secondary border-b border-border text-muted">
                <tr>
                  <th className="py-3 px-3 w-8" />
                  <th className="py-3 px-3 font-semibold">Partenaire</th>
                  <th className="py-3 px-3 font-semibold text-right">Etablissements</th>
                  <th className="py-3 px-3 font-semibold text-right">Factures certifiees</th>
                  <th className="py-3 px-3 font-semibold text-right">Depassement</th>
                  <th className="py-3 px-3 font-semibold text-right">Forfaits</th>
                  <th className="py-3 px-3 font-semibold text-right">Frais depassement</th>
                  <th className="py-3 px-3 font-semibold text-right">Total du</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {partnerStatements.map((p) => {
                  const expanded = expandedPartnerId === p.partner_id;
                  return (
                    <React.Fragment key={p.partner_id}>
                      <tr className="hover:bg-background-secondary/50 font-medium">
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPartnerId(expanded ? null : p.partner_id)
                            }
                            className="p-1 text-muted hover:text-ink cursor-pointer"
                            aria-label="Afficher les etablissements du partenaire"
                          >
                            {expanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                        </td>
                        <td className="py-3 px-3 font-semibold text-ink">{p.partner_name}</td>
                        <td className="py-3 px-3 text-right text-ink">{p.establishments_count}</td>
                        <td className="py-3 px-3 text-right text-ink">
                          {p.certified_invoices.toLocaleString("fr-FR")}
                        </td>
                        <td className="py-3 px-3 text-right text-ink">
                          {p.overage_invoices.toLocaleString("fr-FR")}
                        </td>
                        <td className="py-3 px-3 text-right text-ink">
                          {formatXofAdmin(p.base_fee_xof)}
                        </td>
                        <td className="py-3 px-3 text-right text-ink">
                          {formatXofAdmin(p.overage_fee_xof)}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-ink">
                          {formatXofAdmin(p.total_due_xof)}
                        </td>
                      </tr>
                      {expanded &&
                        p.children.map((child) => (
                          <tr key={child.id} className="bg-background-secondary/40">
                            <td />
                            <td className="py-2.5 px-3 pl-6">
                              <span className="font-medium text-ink">{child.company.name}</span>
                              <span className="ml-2 font-mono text-[11px] text-muted">
                                {child.company.ifu}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right text-muted">
                              <StatusBadge label={child.billing_status} variant="neutral" />
                            </td>
                            <td className="py-2.5 px-3 text-right text-ink">
                              {child.usage.certified_invoices.toLocaleString("fr-FR")} /{" "}
                              {child.usage.included_quota.toLocaleString("fr-FR")}
                            </td>
                            <td className="py-2.5 px-3 text-right text-ink">
                              {child.usage.overage_invoices.toLocaleString("fr-FR")}
                            </td>
                            <td className="py-2.5 px-3 text-right text-muted">
                              {formatXofAdmin(child.usage.base_fee_xof)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-muted">
                              {formatXofAdmin(child.usage.overage_fee_xof)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-ink">
                              {formatXofAdmin(child.usage.total_due_xof)}
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section Option B : Etablissements directs */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Option B : Etablissements directs ({directStatements.length})
          </h4>
          <span className="font-semibold text-ink">Total : {formatXofAdmin(totalDirectDue)}</span>
        </div>

        {directStatements.length === 0 ? (
          <div className="rounded-xl border border-border bg-background-secondary p-5 text-center text-muted">
            Aucun etablissement direct facturable sur {billingMonth}.
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-background overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-background-secondary border-b border-border text-muted">
                <tr>
                  <th className="py-3 px-3 font-semibold">Entreprise</th>
                  <th className="py-3 px-3 font-semibold text-right">Certifiees / Incluses</th>
                  <th className="py-3 px-3 font-semibold text-right">Depassement</th>
                  <th className="py-3 px-3 font-semibold text-right">Forfait</th>
                  <th className="py-3 px-3 font-semibold text-right">Frais depassement</th>
                  <th className="py-3 px-3 font-semibold text-right">Total du</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {directStatements.map((d) => (
                  <tr key={d.id} className="hover:bg-background-secondary/50">
                    <td className="py-3 px-3">
                      <span className="font-semibold text-ink">{d.name}</span>
                      <span className="ml-2 font-mono text-[11px] text-muted">{d.ifu}</span>
                    </td>
                    <td className="py-3 px-3 text-right text-ink">
                      {d.certified_invoices.toLocaleString("fr-FR")} /{" "}
                      {d.included_quota.toLocaleString("fr-FR")}
                    </td>
                    <td className="py-3 px-3 text-right text-ink">
                      {d.overage_invoices.toLocaleString("fr-FR")}
                    </td>
                    <td className="py-3 px-3 text-right text-ink">
                      {formatXofAdmin(d.base_fee_xof)}
                    </td>
                    <td className="py-3 px-3 text-right text-ink">
                      {formatXofAdmin(d.overage_fee_xof)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-ink">
                      {formatXofAdmin(d.total_due_xof)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
