"use client";

import React, { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/admin/StatusBadge";
import {
  Activity,
  Gift,
  KeyRound,
  Lock,
  ShieldAlert,
  Sliders,
  Webhook,
  X,
} from "lucide-react";
import { formatXofAdmin, type ApiClientSubscriptionRow } from "./types";

interface DetailKeyRow {
  id: string;
  name: string;
  prefix: string;
  environment: "test" | "live";
  rate_limit_rpm: number;
  last_used_at: string | null;
  revoked_at: string | null;
  company: { id: string };
}

interface DetailCallRow {
  id: string;
  method: string;
  route: string;
  status_code: number;
  duration_ms: number;
  error_code: string | null;
  created_at: string;
  company: { id: string };
}

interface DetailWebhookRow {
  id: string;
  event: string;
  status: string;
  http_status: number | null;
  last_error: string | null;
  created_at: string;
  company: { id: string };
}

interface ApiClientDetailDrawerProps {
  client: ApiClientSubscriptionRow | null;
  onClose: () => void;
  apiKeys: DetailKeyRow[];
  callLogs: DetailCallRow[];
  webhookDeliveries: DetailWebhookRow[];
  onEditContract: (row: ApiClientSubscriptionRow) => void;
  onQuickAction: (
    companyId: string,
    action: "extend_trial" | "waive_payment" | "block_sandbox" | "unblock_sandbox"
  ) => void;
  onRevokeProduction: (row: ApiClientSubscriptionRow) => void;
}

export function ApiClientDetailDrawer({
  client,
  onClose,
  apiKeys,
  callLogs,
  webhookDeliveries,
  onEditContract,
  onQuickAction,
  onRevokeProduction,
}: ApiClientDetailDrawerProps) {
  useEffect(() => {
    if (!client) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [client, onClose]);

  if (!client) return null;

  const clientKeys = apiKeys.filter((k) => k.company.id === client.company_id);
  const clientLogs = callLogs.filter((l) => l.company.id === client.company_id).slice(0, 12);
  const clientWebhooks = webhookDeliveries
    .filter((w) => w.company.id === client.company_id)
    .slice(0, 8);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/40 font-sans tabular-nums"
      role="dialog"
      aria-modal="true"
      aria-label={`Fiche client API ${client.company.name}`}
      onClick={onClose}
    >
      <div
        className="h-full w-full max-w-xl bg-background border-l border-border overflow-y-auto p-5 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-border">
          <div>
            <h3 className="text-base font-semibold text-ink">{client.company.name}</h3>
            <p className="text-xs text-muted font-mono">
              IFU {client.company.ifu} / {client.company.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fiche"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded border border-border text-muted hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Resume contrat & consommation */}
        <div className="rounded-xl border border-border bg-background-secondary p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-ink">Contrat &amp; quotas</span>
            <StatusBadge label={client.billing_status} variant="primary" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-[11px] text-muted">Mensuel / Annuel</span>
              <span className="font-semibold text-ink">
                {formatXofAdmin(client.monthly_fee_xof)} / {formatXofAdmin(client.annual_fee_xof)}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-muted">Certifiees ce mois</span>
              <span className="font-semibold text-ink">
                {client.usage.certified_invoices.toLocaleString("fr-FR")} /{" "}
                {client.included_monthly_invoices.toLocaleString("fr-FR")}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-muted">Appels (1h) / Erreurs (24h)</span>
              <span className="font-semibold text-ink">
                {client.calls_1h} appels / {client.errors_24h} erreurs
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-muted">Plafond Sandbox</span>
              <span className="font-semibold text-ink">{client.sandbox_daily_limit}/jour</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => onEditContract(client)}
              className="min-h-[36px] border-border bg-background text-ink text-xs"
            >
              <Sliders className="mr-1.5 h-3.5 w-3.5" />
              Modifier tarifs
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onQuickAction(client.company_id, "extend_trial")}
              className="min-h-[36px] border-border bg-background text-ink text-xs"
            >
              <Activity className="mr-1.5 h-3.5 w-3.5" />
              +7j essai
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onQuickAction(client.company_id, "waive_payment")}
              className="min-h-[36px] border-border bg-background text-ink text-xs"
            >
              <Gift className="mr-1.5 h-3.5 w-3.5" />
              Exonerer (0 FCFA)
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                onQuickAction(
                  client.company_id,
                  client.sandbox_blocked ? "unblock_sandbox" : "block_sandbox"
                )
              }
              className="min-h-[36px] border-border bg-background text-ink text-xs"
            >
              <Lock className="mr-1.5 h-3.5 w-3.5" />
              {client.sandbox_blocked ? "Debloquer Sandbox" : "Bloquer Sandbox"}
            </Button>
            {client.access_status === "approved" && (
              <Button
                type="button"
                variant="outline"
                onClick={() => onRevokeProduction(client)}
                className="min-h-[36px] border-destructive/40 bg-background text-destructive-deep dark:text-error text-xs"
              >
                <ShieldAlert className="mr-1.5 h-3.5 w-3.5" />
                Revoquer Production
              </Button>
            )}
          </div>
        </div>

        {/* Cles API du client */}
        <div className="space-y-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-ink">
            <KeyRound className="h-4 w-4 text-muted" />
            <span>Cles API ({clientKeys.length})</span>
          </div>
          {clientKeys.length === 0 ? (
            <p className="text-muted">Aucune cle creee pour cette entreprise.</p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {clientKeys.map((k) => (
                <div key={k.id} className="p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink">{k.name}</p>
                    <span className="font-mono text-[11px] text-muted">
                      {k.prefix}... ({k.environment}) / {k.rate_limit_rpm} req/min
                    </span>
                  </div>
                  <StatusBadge
                    label={k.revoked_at ? "Revoquee" : "Active"}
                    variant={k.revoked_at ? "error" : "success"}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Derniers appels */}
        <div className="space-y-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-ink">
            <Activity className="h-4 w-4 text-muted" />
            <span>Derniers appels API ({clientLogs.length})</span>
          </div>
          {clientLogs.length === 0 ? (
            <p className="text-muted">Aucun appel recent journalise.</p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {clientLogs.map((l) => (
                <div key={l.id} className="p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-ink truncate">
                      {l.method} {l.route}
                    </p>
                    <span className="text-[11px] text-muted">
                      {new Date(l.created_at).toLocaleString("fr-FR")} / {l.duration_ms} ms
                      {l.error_code ? ` / ${l.error_code}` : ""}
                    </span>
                  </div>
                  <StatusBadge
                    label={String(l.status_code)}
                    variant={l.status_code >= 500 ? "error" : l.status_code >= 400 ? "warning" : "success"}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Webhooks sortants */}
        <div className="space-y-2 text-xs pb-6">
          <div className="flex items-center gap-2 font-semibold text-ink">
            <Webhook className="h-4 w-4 text-muted" />
            <span>Notifications Webhooks recentes ({clientWebhooks.length})</span>
          </div>
          {clientWebhooks.length === 0 ? (
            <p className="text-muted">Aucun envoi webhook recent.</p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {clientWebhooks.map((w) => (
                <div key={w.id} className="p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-ink truncate">{w.event}</p>
                    {w.last_error && (
                      <p className="text-[11px] text-destructive-deep dark:text-error truncate">
                        {w.last_error}
                      </p>
                    )}
                  </div>
                  <StatusBadge
                    label={w.status}
                    variant={w.status === "delivered" ? "success" : "warning"}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
