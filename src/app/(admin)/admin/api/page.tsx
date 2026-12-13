"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Webhook,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { StatCard } from "@/components/admin/StatCard";
import { StatusBadge, type StatusVariant } from "@/components/admin/StatusBadge";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { ApiRequestsTable } from "@/components/admin/api/ApiRequestsTable";
import { ApiDecisionDialog } from "@/components/admin/api/ApiDecisionDialog";
import { ApiClientsTable } from "@/components/admin/api/ApiClientsTable";
import { ApiPaymentsTable } from "@/components/admin/api/ApiPaymentsTable";
import { ApiPaymentConfigForm } from "@/components/admin/api/ApiPaymentConfigForm";
import { ApiStatementsTable } from "@/components/admin/api/ApiStatementsTable";
import { ApiClientDetailDrawer } from "@/components/admin/api/ApiClientDetailDrawer";
import { ApiProfilesAdminTable } from "@/components/admin/api/ApiProfilesAdminTable";
import {
  formatXofAdmin,
  type AdminApiBillingPayload,
  type ApiAccessRequestRow,
  type ApiClientSubscriptionRow,
} from "@/components/admin/api/types";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface PartnerAppRow {
  id: string;
  name: string;
  slug: string;
  owner_email: string;
  client_id: string;
  redirect_uris: string[];
  default_scopes: string[];
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
  _count: { links: number; access_tokens: number };
}

interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  environment: "test" | "live";
  preset: string;
  scopes: string[];
  ip_allowlist: string[];
  rate_limit_rpm: number;
  last_used_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  company: { id: string; name: string; ifu: string };
}

interface ApiCallLogRow {
  id: string;
  environment: "test" | "live";
  method: string;
  route: string;
  status_code: number;
  duration_ms: number;
  ip_address: string | null;
  request_id: string;
  error_code: string | null;
  created_at: string;
  company: { id: string; name: string; ifu: string };
}

interface WebhookDeliveryRow {
  id: string;
  event: string;
  status: string;
  http_status: number | null;
  attempts: number;
  last_error: string | null;
  next_retry_at: string | null;
  delivered_at: string | null;
  created_at: string;
  company: { id: string; name: string };
  endpoint: { url: string; environment: "test" | "live" };
}

interface SupervisionPayload {
  kpis: {
    calls24h: number;
    testCalls24h: number;
    liveCalls24h: number;
    errors24h: number;
    errorRate24h: number;
    avgLatencyMs24h: number;
    activeTestKeys: number;
    activeLiveKeys: number;
    partnerAppsTotal: number;
    partnerAppsVerified: number;
    failingWebhooksCount: number;
  };
  partnerApps: PartnerAppRow[];
  apiKeys: ApiKeyRow[];
  callLogs: ApiCallLogRow[];
  webhookDeliveries: WebhookDeliveryRow[];
}

type ActiveTab =
  | "requests"
  | "clients"
  | "profiles"
  | "payments"
  | "statements"
  | "logs"
  | "partners"
  | "keys"
  | "webhooks"
  | "payment_config";

const PRESET_SCOPES: Record<"pos" | "erp_full" | "read_only", string[]> = {
  pos: [
    "company:read",
    "third_parties:read",
    "third_parties:write",
    "invoices:read",
    "invoices:write",
    "invoices:validate",
    "webhooks:read",
  ],
  erp_full: [
    "company:read",
    "third_parties:read",
    "third_parties:write",
    "invoices:read",
    "invoices:write",
    "invoices:validate",
    "accounts:read",
    "accounts:write",
    "accounting:read",
    "accounting:write",
    "accounting:validate",
    "reporting:read",
    "webhooks:read",
    "webhooks:write",
  ],
  read_only: [
    "company:read",
    "third_parties:read",
    "invoices:read",
    "accounts:read",
    "accounting:read",
    "reporting:read",
  ],
};

function getHttpStatusVariant(code: number): StatusVariant {
  if (code >= 500) return "error";
  if (code >= 400) return "warning";
  return "success";
}

function getWebhookStatusLabel(status: string): { label: string; variant: StatusVariant } {
  switch (status) {
    case "delivered":
      return { label: "Livré", variant: "success" };
    case "pending":
      return { label: "En attente", variant: "warning" };
    case "dead_letter":
      return { label: "Abandonné", variant: "error" };
    default:
      return { label: "En échec", variant: "error" };
  }
}

export default function AdminApiSupervisionPage() {
  const [data, setData] = useState<SupervisionPayload | null>(null);
  const [billing, setBilling] = useState<AdminApiBillingPayload | null>(null);
  const [billingMonth, setBillingMonth] = useState<string>(() => {
    const now = new Date(Date.now() + 60 * 60 * 1000);
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("requests");

  // Modales et tiroir facturation API
  const [decisionState, setDecisionState] = useState<{
    mode: "approve_request" | "reject_request" | "edit_subscription";
    requestRow?: ApiAccessRequestRow | null;
    subscriptionRow?: ApiClientSubscriptionRow | null;
  } | null>(null);
  const [inspectedClient, setInspectedClient] =
    useState<ApiClientSubscriptionRow | null>(null);

  // Filtres Logs
  const [envFilter, setEnvFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  // Création PartnerApp
  const [createOpen, setCreateOpen] = useState(false);
  const [creatingPartner, setCreatingPartner] = useState(false);
  const [partnerName, setPartnerName] = useState("");
  const [partnerSlug, setPartnerSlug] = useState("");
  const [partnerEmail, setPartnerEmail] = useState("");
  const [partnerRedirects, setPartnerRedirects] = useState("");
  const [partnerPreset, setPartnerPreset] = useState<"pos" | "erp_full" | "read_only">("erp_full");
  const [partnerVerified, setPartnerVerified] = useState(false);
  const [partnerReason, setPartnerReason] = useState("");
  const [createdPartnerCreds, setCreatedPartnerCreds] = useState<{
    name: string;
    client_id: string;
    client_secret: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Confirmation modale actions sensibles
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    isDestructive: boolean;
    endpoint?: string;
    method?: "POST" | "PATCH";
    payload: Record<string, unknown>;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (envFilter !== "all") qs.set("environment", envFilter);
      if (statusFilter !== "all") qs.set("statusGroup", statusFilter);
      if (searchQuery.trim()) qs.set("q", searchQuery.trim());

      const billingQs = new URLSearchParams({ month: billingMonth });
      if (searchQuery.trim()) billingQs.set("q", searchQuery.trim());

      const [res, billingRes] = await Promise.all([
        fetch(`/api/admin/api-supervision?${qs.toString()}`),
        fetch(`/api/admin/api-billing?${billingQs.toString()}`),
      ]);
      const [json, billingJson] = await Promise.all([
        res.json(),
        billingRes.json(),
      ]);
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Erreur lors du chargement de la supervision API.");
      }
      if (!billingRes.ok || !billingJson.success) {
        throw new Error(billingJson.error || "Erreur lors du chargement de la facturation API.");
      }
      setData(json.data);
      setBilling(billingJson.data);
    } catch (err: any) {
      setError(err.message || "Erreur réseau.");
      toast.error(err.message || "Impossible de charger les données API.");
    } finally {
      setIsLoading(false);
    }
  }, [envFilter, statusFilter, searchQuery, billingMonth]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard?.writeText(value);
      setCopiedField(label);
      toast.success(`${label} copié dans le presse-papiers.`);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      toast.error("Impossible de copier dans le presse-papiers.");
    }
  };

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    const redirectUris = partnerRedirects
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean);

    if (redirectUris.length === 0) {
      toast.error("Renseignez au moins une URL de redirection valide.");
      return;
    }
    if (partnerReason.trim().length < 10) {
      toast.error("Le motif d'audit doit comporter au moins 10 caractères.");
      return;
    }

    setCreatingPartner(true);
    try {
      const res = await fetch("/api/admin/api-supervision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_partner",
          name: partnerName.trim(),
          slug: partnerSlug.trim().toLowerCase(),
          ownerEmail: partnerEmail.trim(),
          redirectUris,
          defaultScopes: PRESET_SCOPES[partnerPreset],
          isVerified: partnerVerified,
          reason: partnerReason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la création du partenaire.");
      }

      toast.success("Application partenaire créée. Copiez le client_secret ci-dessus.");
      setCreatedPartnerCreds({
        name: json.data.app.name,
        client_id: json.data.app.client_id,
        client_secret: json.data.client_secret,
      });
      setCreateOpen(false);
      setPartnerName("");
      setPartnerSlug("");
      setPartnerEmail("");
      setPartnerRedirects("");
      setPartnerReason("");
      await loadData();
    } catch (err: any) {
      toast.error(err.message || "Impossible de créer l'application partenaire.");
    } finally {
      setCreatingPartner(false);
    }
  };

  const handleConfirmAction = async (reason: string) => {
    if (!confirmState) return;
    setActionLoading(true);
    try {
      const res = await fetch(confirmState.endpoint || "/api/admin/api-supervision", {
        method: confirmState.method || "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...confirmState.payload, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Action refusée.");
      }
      toast.success(json.message || "Opération effectuée et enregistrée dans l'audit.");
      setConfirmState(null);
      await loadData();
    } catch (err: any) {
      toast.error(err.message || "Erreur lors de l'exécution de l'action.");
    } finally {
      setActionLoading(false);
    }
  };

  const kpis = data?.kpis;

  return (
    <div className="space-y-6 font-sans tabular-nums">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-ink tracking-tight">
            Supervision API Publique &amp; Partenaires SaaS
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Trafic API v1, gestion OAuth 2.0 des éditeurs tiers, clés actives et livraisons webhooks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void loadData()}
            disabled={isLoading}
            className="min-h-[44px] border-border bg-background text-ink text-xs gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Actualiser</span>
          </Button>
          <Button
            type="button"
            onClick={() => {
              setActiveTab("partners");
              setCreateOpen(true);
            }}
            className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold gap-1.5"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Nouveau Partenaire</span>
          </Button>
        </div>
      </div>

      {/* Secret PartnerApp généré (affichage unique) */}
      {createdPartnerCreds && (
        <div className="rounded-xl border border-primary/60 bg-primary/15 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink">
                Identifiants OAuth 2.0 générés : {createdPartnerCreds.name}
              </p>
              <p className="text-xs text-muted mt-0.5">
                Copiez le <code className="font-mono text-ink">client_secret</code> immédiatement : il est chiffré en base et ne sera plus jamais réaffiché.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreatedPartnerCreds(null)}
              className="p-2 text-muted hover:text-ink"
              title="Fermer cet encart"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2">
              <div className="min-w-0">
                <span className="text-muted block text-[11px]">client_id</span>
                <code className="font-mono text-ink break-all">{createdPartnerCreds.client_id}</code>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy("client_id", createdPartnerCreds.client_id)}
                className="min-h-[36px] px-2 text-ink hover:bg-background-secondary rounded shrink-0"
                title="Copier le client_id"
              >
                {copiedField === "client_id" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2">
              <div className="min-w-0">
                <span className="text-muted block text-[11px]">client_secret (unique)</span>
                <code className="font-mono text-ink break-all">{createdPartnerCreds.client_secret}</code>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy("client_secret", createdPartnerCreds.client_secret)}
                className="min-h-[36px] px-2 text-ink hover:bg-background-secondary rounded shrink-0"
                title="Copier le client_secret"
              >
                {copiedField === "client_secret" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Erreur globale */}
      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/15 p-4 text-xs text-destructive-deep dark:text-error flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Cartes KPI Facturation & Supervision */}
      {isLoading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Demandes en attente"
              value={billing?.kpis.pending_requests ?? 0}
              explanation="Entreprises qui demandent l'ouverture du Mode Reel (Production)"
              variant={(billing?.kpis.pending_requests ?? 0) > 0 ? "warning" : "default"}
              icon={<ShieldCheck className="w-4 h-4" />}
            />
            <StatCard
              title="Preuves a verifier"
              value={billing?.kpis.pending_payments ?? 0}
              explanation="Justificatifs Mobile Money ou virement en attente de validation"
              variant={(billing?.kpis.pending_payments ?? 0) > 0 ? "warning" : "default"}
              icon={<KeyRound className="w-4 h-4" />}
            />
            <StatCard
              title="Clients API actifs"
              value={billing?.kpis.active_clients ?? 0}
              explanation="Dossiers autorises en essai, actifs, en grace ou en verif paiement"
              icon={<Activity className="w-4 h-4" />}
            />
            <StatCard
              title="Revenu attendu du mois"
              value={formatXofAdmin(billing?.kpis.expected_monthly_revenue_xof ?? 0)}
              explanation={`Forfaits + ${billing?.kpis.overage_invoices_month ?? 0} facture(s) en depassement sur ${billing?.billing_month ?? ""}`}
              icon={<Webhook className="w-4 h-4" />}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Appels API (24 h)"
              value={kpis?.calls24h ?? 0}
              explanation={`${kpis?.testCalls24h ?? 0} en Sandbox · ${kpis?.liveCalls24h ?? 0} en Production (latence moy. ${kpis?.avgLatencyMs24h ?? 0} ms)`}
              icon={<Activity className="w-4 h-4" />}
            />
            <StatCard
              title="Taux d'erreurs 4xx / 5xx"
              value={`${kpis?.errorRate24h ?? 0}%`}
              explanation={`${kpis?.errors24h ?? 0} requête(s) en erreur HTTP >= 400 sur les dernières 24 heures`}
              variant={(kpis?.errorRate24h ?? 0) > 15 ? "warning" : "default"}
              icon={<AlertCircle className="w-4 h-4" />}
            />
            <StatCard
              title="Clés API & Partenaires"
              value={`${(kpis?.activeTestKeys ?? 0) + (kpis?.activeLiveKeys ?? 0)} / ${kpis?.partnerAppsTotal ?? 0}`}
              explanation={`${kpis?.activeTestKeys ?? 0} clés test, ${kpis?.activeLiveKeys ?? 0} clés live actives · ${kpis?.partnerAppsVerified ?? 0} SaaS vérifié(s)`}
              icon={<KeyRound className="w-4 h-4" />}
            />
            <StatCard
              title="Webhooks à surveiller"
              value={kpis?.failingWebhooksCount ?? 0}
              explanation="Livraisons en attente de retry ou abandonnées (dead_letter)"
              variant={(kpis?.failingWebhooksCount ?? 0) > 0 ? "warning" : "default"}
              icon={<Webhook className="w-4 h-4" />}
            />
          </div>
        </div>
      )}

      {/* Onglets */}
      <div className="border-b border-border flex flex-wrap gap-1.5 text-xs font-medium">
        {(
          [
            {
              id: "requests",
              label: `Demandes (${billing?.kpis.pending_requests ?? 0})`,
            },
            {
              id: "clients",
              label: `Clients API (${billing?.clients.length ?? 0})`,
            },
            {
              id: "profiles",
              label: `Profils & Filiales (${billing?.profiles?.length ?? 0})`,
            },
            {
              id: "payments",
              label: `Preuves de paiement (${billing?.kpis.pending_payments ?? 0})`,
            },
            {
              id: "statements",
              label: "Releves mensuels",
            },
            { id: "logs", label: `Activite API (${data?.callLogs.length ?? 0})` },
            { id: "partners", label: `Partenaires (${data?.partnerApps.length ?? 0})` },
            { id: "keys", label: `Cles API (${data?.apiKeys.length ?? 0})` },
            { id: "webhooks", label: `Webhooks (${data?.webhookDeliveries.length ?? 0})` },
            { id: "payment_config", label: "Coordonnees paiement" },
          ] as Array<{ id: ActiveTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[44px] px-3.5 rounded-t-lg transition-colors cursor-pointer ${
              activeTab === tab.id
                ? "bg-primary/20 text-ink font-semibold"
                : "text-muted hover:text-ink hover:bg-background-secondary"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Onglet Demandes d'acces */}
      {activeTab === "requests" && (
        <ApiRequestsTable
          requests={billing?.requests ?? []}
          onApprove={(row) =>
            setDecisionState({ mode: "approve_request", requestRow: row })
          }
          onReject={(row) =>
            setDecisionState({ mode: "reject_request", requestRow: row })
          }
        />
      )}

      {/* Onglet Clients API */}
      {activeTab === "clients" && (
        <ApiClientsTable
          clients={billing?.clients ?? []}
          onInspectClient={(row) => setInspectedClient(row)}
          onEditContract={(row) =>
            setDecisionState({ mode: "edit_subscription", subscriptionRow: row })
          }
          onRevokeProduction={(row) =>
            setConfirmState({
              title: `Revoquer l'acces Production : ${row.company.name}`,
              description:
                "Toutes les cles Production (clw_live_) et jetons partenaires de cette entreprise seront revoques immediatement.",
              confirmLabel: "Revoquer l'acces Production",
              isDestructive: true,
              endpoint: `/api/admin/api-billing/subscriptions/${row.company_id}`,
              method: "PATCH",
              payload: { action: "revoke_production" },
            })
          }
          onReinstateProduction={(row) =>
            setConfirmState({
              title: `Reautoriser l'acces Production : ${row.company.name}`,
              description:
                "L'entreprise pourra de nouveau emettre et utiliser ses cles Production selon son contrat.",
              confirmLabel: "Autoriser la Production",
              isDestructive: false,
              endpoint: `/api/admin/api-billing/subscriptions/${row.company_id}`,
              method: "PATCH",
              payload: { action: "reinstate_production" },
            })
          }
          onToggleSandboxBlock={(row) =>
            setConfirmState({
              title: row.sandbox_blocked
                ? `Debloquer le Sandbox : ${row.company.name}`
                : `Bloquer le Sandbox : ${row.company.name}`,
              description: row.sandbox_blocked
                ? "Le client pourra de nouveau effectuer des tests Sandbox gratuits."
                : "Les appels avec une cle Sandbox seront rejetes avec le code API_SANDBOX_BLOCKED.",
              confirmLabel: row.sandbox_blocked ? "Debloquer" : "Bloquer le Sandbox",
              isDestructive: !row.sandbox_blocked,
              endpoint: `/api/admin/api-billing/subscriptions/${row.company_id}`,
              method: "PATCH",
              payload: {
                action: row.sandbox_blocked ? "unblock_sandbox" : "block_sandbox",
              },
            })
          }
        />
      )}

      {/* Onglet Profils & Filiales Multi-IFU */}
      {activeTab === "profiles" && (
        <ApiProfilesAdminTable
          profiles={billing?.profiles ?? []}
          onUpdated={() => void loadData()}
          onRevokeProfile={(row) =>
            setConfirmState({
              title: `Revoquer le profil : ${row.branch_name || row.name}`,
              description:
                "Seules les cles clw_live_ rattachees a ce profil/filiale seront revoquees. Les autres etablissements et la comptabilite web du client restent intacts.",
              confirmLabel: "Revoquer ce profil",
              isDestructive: true,
              endpoint: `/api/admin/api-billing/profiles/${row.id}`,
              method: "PATCH",
              payload: { action: "revoke" },
            })
          }
          onReactivateProfile={(row) =>
            setConfirmState({
              title: `Reactiver le profil : ${row.branch_name || row.name}`,
              description:
                "Le profil pourra de nouveau emettre de nouvelles cles Production (les anciennes cles revoquees devront etre regenerees).",
              confirmLabel: "Reactiver ce profil",
              isDestructive: false,
              endpoint: `/api/admin/api-billing/profiles/${row.id}`,
              method: "PATCH",
              payload: { action: "reactivate" },
            })
          }
        />
      )}

      {/* Onglet Preuves de paiement */}
      {activeTab === "payments" && (
        <ApiPaymentsTable
          payments={billing?.payments ?? []}
          onUpdated={() => void loadData()}
        />
      )}

      {/* Onglet Releves mensuels Option A / B */}
      {activeTab === "statements" && billing && (
        <ApiStatementsTable
          billingMonth={billingMonth}
          onMonthChange={(m) => setBillingMonth(m)}
          partnerStatements={billing.statements.partner_consolidated}
          directStatements={billing.statements.direct_establishments}
        />
      )}

      {/* Onglet Coordonnees officielles de paiement */}
      {activeTab === "payment_config" && billing && (
        <ApiPaymentConfigForm
          config={billing.payment_config}
          onSaved={() => void loadData()}
        />
      )}

      {/* Onglet 1 : Journal d'appels API */}
      {activeTab === "logs" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer par route, entreprise, request_id ou code erreur..."
                className="w-full min-h-[44px] pl-9 pr-3 bg-background border border-border rounded-lg text-xs text-ink placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <select
              aria-label="Environnement API"
              value={envFilter}
              onChange={(e) => setEnvFilter(e.target.value)}
              className="min-h-[44px] px-3 bg-background border border-border rounded-lg text-xs text-ink"
            >
              <option value="all">Tous environnements</option>
              <option value="test">Sandbox (test)</option>
              <option value="live">Production (live)</option>
            </select>
            <select
              aria-label="Statut HTTP"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[44px] px-3 bg-background border border-border rounded-lg text-xs text-ink"
            >
              <option value="all">Tous statuts</option>
              <option value="2xx">Succès (2xx)</option>
              <option value="4xx">Erreurs client (4xx)</option>
              <option value="5xx">Erreurs serveur (5xx)</option>
            </select>
          </div>

          {!data || data.callLogs.length === 0 ? (
            <div className="rounded-xl border border-border bg-background-secondary p-8 text-center text-xs text-muted">
              {envFilter !== "all" || statusFilter !== "all" || searchQuery.trim()
                ? "Aucun appel API ne correspond à ces filtres."
                : "Aucun appel API v1 enregistré pour le moment."}
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-background-secondary overflow-hidden">
              {/* Vue desktop */}
              <div className="hidden lg:block">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted">
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Entreprise</th>
                      <th className="py-3 px-4 font-semibold">Env.</th>
                      <th className="py-3 px-4 font-semibold">Endpoint</th>
                      <th className="py-3 px-4 font-semibold">Statut</th>
                      <th className="py-3 px-4 font-semibold text-right">Durée</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-background">
                    {data.callLogs.map((log) => {
                      const isExpanded = expandedLogId === log.id;
                      return (
                        <React.Fragment key={log.id}>
                          <tr
                            onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                            className="hover:bg-background-secondary/70 cursor-pointer transition-colors"
                          >
                            <td className="py-3 px-4 font-mono text-muted whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                                {new Date(log.created_at).toLocaleString("fr-FR")}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-medium text-ink">
                              {log.company.name}
                            </td>
                            <td className="py-3 px-4">
                              <StatusBadge
                                label={log.environment === "live" ? "Production" : "Sandbox"}
                                variant={log.environment === "live" ? "primary" : "neutral"}
                              />
                            </td>
                            <td className="py-3 px-4 font-mono text-ink">
                              <span className="font-semibold mr-1.5">{log.method}</span>
                              {log.route}
                            </td>
                            <td className="py-3 px-4">
                              <StatusBadge
                                label={`${log.status_code}${log.error_code ? ` · ${log.error_code}` : ""}`}
                                variant={getHttpStatusVariant(log.status_code)}
                              />
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-ink">
                              {log.duration_ms} ms
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-background-secondary/50">
                              <td colSpan={6} className="px-6 py-3 text-xs text-muted">
                                <div className="flex flex-wrap gap-6">
                                  <span>
                                    <strong className="text-ink">Request ID :</strong>{" "}
                                    <code className="font-mono">{log.request_id}</code>
                                  </span>
                                  <span>
                                    <strong className="text-ink">IP source :</strong>{" "}
                                    <code className="font-mono">{log.ip_address || "Inconnue"}</code>
                                  </span>
                                  <span>
                                    <strong className="text-ink">IFU :</strong>{" "}
                                    <code className="font-mono">{log.company.ifu}</code>
                                  </span>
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

              {/* Cartes mobiles / tablettes */}
              <div className="lg:hidden divide-y divide-border bg-background">
                {data.callLogs.map((log) => (
                  <div key={log.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{log.company.name}</span>
                      <StatusBadge
                        label={`${log.status_code}`}
                        variant={getHttpStatusVariant(log.status_code)}
                      />
                    </div>
                    <div className="font-mono text-ink break-all">
                      {log.method} {log.route}
                    </div>
                    <div className="flex items-center justify-between text-muted">
                      <span>{log.environment === "live" ? "Production" : "Sandbox"}</span>
                      <span>{log.duration_ms} ms · {new Date(log.created_at).toLocaleString("fr-FR")}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Onglet 2 : Partenaires SaaS OAuth 2.0 */}
      {activeTab === "partners" && (
        <div className="space-y-4">
          {!data || data.partnerApps.length === 0 ? (
            <div className="rounded-xl border border-border bg-background-secondary p-8 text-center space-y-3">
              <Link2 className="w-8 h-8 text-muted mx-auto" />
              <p className="text-sm font-semibold text-ink">Aucune application partenaire enregistrée</p>
              <p className="text-xs text-muted max-w-md mx-auto">
                Créez ici une application OAuth 2.0 pour permettre à un ERP ou SaaS partenaire (Lovable, Odoo, etc.) de connecter vos entreprises clientes.
              </p>
              <Button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
              >
                Créer la première PartnerApp
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {data.partnerApps.map((app) => (
                <div
                  key={app.id}
                  className="rounded-xl border border-border bg-background-secondary p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                >
                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-ink">{app.name}</span>
                      <code className="px-2 py-0.5 rounded bg-background border border-border font-mono text-muted">
                        {app.slug}
                      </code>
                      <StatusBadge
                        label={app.is_active ? "Active" : "Désactivée"}
                        variant={app.is_active ? "success" : "error"}
                      />
                      <StatusBadge
                        label={app.is_verified ? "Vérifiée (Provisionnement autorisé)" : "Non vérifiée"}
                        variant={app.is_verified ? "primary" : "warning"}
                      />
                    </div>
                    <div className="text-muted space-y-1">
                      <div>
                        Client ID : <code className="font-mono text-ink">{app.client_id}</code> · Contact : {app.owner_email}
                      </div>
                      <div>
                        Redirect URIs : <code className="font-mono text-ink">{app.redirect_uris.join(", ")}</code>
                      </div>
                      <div>
                        Entreprises liées : <strong className="text-ink">{app._count.links}</strong> · Jetons émis : <strong className="text-ink">{app._count.access_tokens}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        setConfirmState({
                          title: app.is_verified
                            ? `Retirer la vérification de ${app.name}`
                            : `Vérifier ${app.name}`,
                          description: app.is_verified
                            ? "Ce partenaire ne pourra plus provisionner automatiquement de nouvelles entreprises via POST /api/v1/partner/companies."
                            : "Autorise ce partenaire vérifié à provisionner des entreprises clientes via l'API partenaire.",
                          confirmLabel: app.is_verified ? "Retirer" : "Vérifier",
                          isDestructive: app.is_verified,
                          payload: {
                            action: "toggle_partner",
                            partnerAppId: app.id,
                            field: "is_verified",
                            value: !app.is_verified,
                          },
                        })
                      }
                      className="min-h-[44px] border-border bg-background text-ink text-xs gap-1.5"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{app.is_verified ? "Révoquer vérif." : "Vérifier"}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        setConfirmState({
                          title: app.is_active ? `Désactiver ${app.name}` : `Réactiver ${app.name}`,
                          description: app.is_active
                            ? "Bloque immédiatement l'émission de jetons OAuth 2.0 pour cette application partenaire."
                            : "Rétablit les autorisations OAuth 2.0 de cette application partenaire.",
                          confirmLabel: app.is_active ? "Désactiver" : "Réactiver",
                          isDestructive: app.is_active,
                          payload: {
                            action: "toggle_partner",
                            partnerAppId: app.id,
                            field: "is_active",
                            value: !app.is_active,
                          },
                        })
                      }
                      className="min-h-[44px] border-border bg-background text-ink text-xs"
                    >
                      {app.is_active ? "Désactiver" : "Réactiver"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Onglet 3 : Clés API clients */}
      {activeTab === "keys" && (
        <div className="rounded-xl border border-border bg-background-secondary overflow-hidden">
          {!data || data.apiKeys.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">
              Aucune clé API créée par les entreprises clientes.
            </div>
          ) : (
            <div className="divide-y divide-border bg-background">
              {data.apiKeys.map((k) => (
                <div
                  key={k.id}
                  className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{k.name}</span>
                      <code className="px-2 py-0.5 rounded bg-background-secondary border border-border font-mono text-ink">
                        {k.prefix}...
                      </code>
                      <StatusBadge
                        label={k.environment === "live" ? "Production" : "Sandbox"}
                        variant={k.environment === "live" ? "primary" : "neutral"}
                      />
                      <StatusBadge
                        label={k.revoked_at ? "Révoquée" : "Active"}
                        variant={k.revoked_at ? "error" : "success"}
                      />
                    </div>
                    <div className="text-muted">
                      Entreprise : <strong className="text-ink">{k.company.name}</strong> ({k.company.ifu}) · Profil : <code className="font-mono">{k.preset}</code> · Dernier usage : {k.last_used_at ? new Date(k.last_used_at).toLocaleString("fr-FR") : "Jamais"}
                    </div>
                  </div>

                  {!k.revoked_at && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        setConfirmState({
                          title: `Révoquer la clé ${k.prefix}...`,
                          description: `La clé "${k.name}" de l'entreprise ${k.company.name} sera immédiatement inutilisable.`,
                          confirmLabel: "Révoquer la clé",
                          isDestructive: true,
                          payload: { action: "revoke_key", apiKeyId: k.id },
                        })
                      }
                      className="min-h-[44px] border-destructive/40 text-destructive-deep hover:bg-destructive/10 text-xs gap-1.5 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Révoquer</span>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Onglet 4 : Livraisons Webhooks */}
      {activeTab === "webhooks" && (
        <div className="rounded-xl border border-border bg-background-secondary overflow-hidden">
          {!data || data.webhookDeliveries.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">
              Aucune livraison webhook enregistrée pour le moment.
            </div>
          ) : (
            <div className="divide-y divide-border bg-background">
              {data.webhookDeliveries.map((wh) => {
                const badge = getWebhookStatusLabel(wh.status);
                return (
                  <div
                    key={wh.id}
                    className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="font-mono font-semibold text-ink">{wh.event}</code>
                        <StatusBadge label={badge.label} variant={badge.variant} />
                        {wh.http_status && (
                          <span className="font-mono text-muted">HTTP {wh.http_status}</span>
                        )}
                      </div>
                      <div className="text-muted break-all">
                        <strong className="text-ink">{wh.company.name}</strong> → <code className="font-mono">{wh.endpoint.url}</code> · Tentatives : {wh.attempts}
                        {wh.last_error ? ` · Erreur : ${wh.last_error}` : ""}
                      </div>
                    </div>

                    {wh.status !== "delivered" && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          setConfirmState({
                            title: `Relancer le webhook ${wh.event}`,
                            description: `Force une nouvelle tentative de livraison vers ${wh.endpoint.url}.`,
                            confirmLabel: "Relancer",
                            isDestructive: false,
                            payload: { action: "retry_webhook", deliveryId: wh.id },
                          })
                        }
                        className="min-h-[44px] border-border bg-background text-ink text-xs gap-1.5 shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Relancer</span>
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modale création PartnerApp */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-partner-title"
        >
          <form
            onSubmit={handleCreatePartner}
            className="w-full max-w-lg rounded-xl border border-border bg-background-secondary p-6 space-y-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 id="create-partner-title" className="text-base font-bold text-ink">
                Nouvelle Application Partenaire (OAuth 2.0)
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-2 text-muted hover:text-ink"
                title="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-ink mb-1">Nom de l&apos;application</label>
                <input
                  type="text"
                  required
                  value={partnerName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPartnerName(val);
                    if (!partnerSlug) {
                      setPartnerSlug(
                        val
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, "-")
                          .replace(/^-|-$/g, "")
                      );
                    }
                  }}
                  placeholder="Ex: Kilimandjaro ERP"
                  className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-background text-ink"
                />
              </div>
              <div>
                <label className="block font-medium text-ink mb-1">Slug technique</label>
                <input
                  type="text"
                  required
                  value={partnerSlug}
                  onChange={(e) => setPartnerSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                  placeholder="kilimandjaro-erp"
                  className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-background text-ink font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-ink mb-1">Email développeur partenaire</label>
                <input
                  type="email"
                  required
                  value={partnerEmail}
                  onChange={(e) => setPartnerEmail(e.target.value)}
                  placeholder="tech@partenaire.bj"
                  className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-background text-ink"
                />
              </div>
              <div>
                <label className="block font-medium text-ink mb-1">Profil de scopes par défaut</label>
                <select
                  value={partnerPreset}
                  onChange={(e) => setPartnerPreset(e.target.value as any)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-background text-ink"
                >
                  <option value="erp_full">ERP Complet</option>
                  <option value="pos">Caisse / Point de vente</option>
                  <option value="read_only">Lecture seule</option>
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-medium text-ink mb-1">
                Redirect URIs autorisées (une par ligne ou séparées par virgule)
              </label>
              <textarea
                rows={2}
                required
                value={partnerRedirects}
                onChange={(e) => setPartnerRedirects(e.target.value)}
                placeholder="https://mon-erp.com/oauth/callback"
                className="w-full p-3 rounded-lg border border-border bg-background text-ink font-mono"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={partnerVerified}
                onChange={(e) => setPartnerVerified(e.target.checked)}
                className="w-4 h-4"
              />
              <span>Partenaire vérifié (autoriser la création d&apos;entreprises via API)</span>
            </label>

            <div className="text-xs">
              <label className="block font-medium text-ink mb-1">
                Motif d&apos;audit formel (min. 10 caractères)
              </label>
              <input
                type="text"
                required
                minLength={10}
                value={partnerReason}
                onChange={(e) => setPartnerReason(e.target.value)}
                placeholder="Ex: Ouverture accès partenaire OAuth2 pour intégration ERP"
                className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-background text-ink"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={creatingPartner}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                Annuler
              </Button>
              <Button
                type="submit"
                disabled={creatingPartner}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold gap-1.5"
              >
                {creatingPartner && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Créer l&apos;application</span>
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Dialogue de confirmation auditée */}
      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || ""}
        description={confirmState?.description || ""}
        confirmLabel={confirmState?.confirmLabel || "Confirmer"}
        isDestructive={Boolean(confirmState?.isDestructive)}
        isLoading={actionLoading}
        requireReason={true}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState(null)}
      />

      {/* Dialogue decision / edition contrat API */}
      <ApiDecisionDialog
        open={Boolean(decisionState)}
        onOpenChange={(o) => !o && setDecisionState(null)}
        mode={decisionState?.mode ?? "approve_request"}
        requestRow={decisionState?.requestRow}
        subscriptionRow={decisionState?.subscriptionRow}
        partners={billing?.partners ?? []}
        onCompleted={() => void loadData()}
      />

      {/* Tiroir fiche technique & actions client API */}
      <ApiClientDetailDrawer
        client={inspectedClient}
        onClose={() => setInspectedClient(null)}
        apiKeys={data?.apiKeys ?? []}
        callLogs={data?.callLogs ?? []}
        webhookDeliveries={data?.webhookDeliveries ?? []}
        onEditContract={(row) => {
          setInspectedClient(null);
          setDecisionState({ mode: "edit_subscription", subscriptionRow: row });
        }}
        onQuickAction={(companyId, quickAction) => {
          setInspectedClient(null);
          const labels = {
            extend_trial: "Prolonger l'essai gratuit de 7 jours",
            waive_payment: "Exonerer le client (0 FCFA, actif 12 mois)",
            block_sandbox: "Bloquer l'acces Sandbox (abus)",
            unblock_sandbox: "Debloquer l'acces Sandbox",
          };
          setConfirmState({
            title: labels[quickAction],
            description: "Cette action sera appliquee immediatement et enregistree dans l'audit.",
            confirmLabel: "Confirmer",
            isDestructive: quickAction === "block_sandbox",
            endpoint: `/api/admin/api-billing/subscriptions/${companyId}`,
            method: "PATCH",
            payload: { action: quickAction },
          });
        }}
        onRevokeProduction={(row) => {
          setInspectedClient(null);
          setConfirmState({
            title: `Revoquer l'acces Production : ${row.company.name}`,
            description:
              "Toutes les cles Production (clw_live_) et jetons partenaires de cette entreprise seront revoques immediatement.",
            confirmLabel: "Revoquer l'acces Production",
            isDestructive: true,
            endpoint: `/api/admin/api-billing/subscriptions/${row.company_id}`,
            method: "PATCH",
            payload: { action: "revoke_production" },
          });
        }}
      />
    </div>
  );
}
