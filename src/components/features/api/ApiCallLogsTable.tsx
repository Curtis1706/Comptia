"use client";

import { useState, Fragment, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetcher } from "@/lib/fetcher";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Inbox,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ApiLogKeyRef {
  id: string;
  name: string;
  prefix: string;
  environment: "test" | "live";
  fiscal_profile: {
    id: string;
    name: string;
    branch_name: string | null;
    ifu: string;
  } | null;
}

interface ApiLogRow {
  id: string;
  environment: "test" | "live";
  method: string;
  route: string;
  status_code: number;
  duration_ms: number;
  ip_address: string | null;
  request_id: string;
  error_code: string | null;
  api_key_id: string | null;
  created_at: string;
  api_key: Omit<ApiLogKeyRef, "environment"> | null;
}

interface ApiLogsPayload {
  logs: ApiLogRow[];
  keys: ApiLogKeyRef[];
  stats: {
    total: number;
    success_count: number;
    error_count: number;
    avg_duration_ms: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

const ERROR_GUIDANCE: Record<string, { cause: string; fix: string }> = {
  UNAUTHORIZED: {
    cause: "Jeton d'authentification absent ou invalide.",
    fix: "Verifiez l'en-tete Authorization: Bearer clw_... sans espaces ni guillemets.",
  },
  INVALID_API_KEY: {
    cause: "Cle API revoquee, expiree ou mal recopiee.",
    fix: "Generez une nouvelle cle active dans la section Cles d'acces API.",
  },
  FORBIDDEN_SCOPE: {
    cause: "La cle utilisee ne possede pas la permission requise par cette route.",
    fix: "Creez une cle avec le profil pos ou erp_full, ou ajoutez le scope manquant.",
  },
  API_PRODUCTION_NOT_APPROVED: {
    cause: "Acces Production non approuve ou revoque.",
    fix: "Utilisez une cle Sandbox (clw_test_) pour tester ou demandez l'acces Production.",
  },
  API_SUBSCRIPTION_SUSPENDED: {
    cause: "L'abonnement API est suspendu en attente de reglement.",
    fix: "Deposez une preuve de paiement dans Parametres > Integrations pour reactiver l'emission.",
  },
  API_PROFILE_REVOKED: {
    cause: "L'etablissement ou la filiale rattachee a cette cle a ete revoque.",
    fix: "Consultez le motif sur la fiche du profil ou utilisez la cle d'une autre filiale.",
  },
  API_PROFILE_SUSPENDED: {
    cause: "L'essai ou le cycle de facturation de cette filiale est expire.",
    fix: "Deposez le justificatif de reglement sur la fiche de cet etablissement.",
  },
  MECEF_NOT_CONFIGURED: {
    cause: "Aucun jeton e-MECeF DGI valide n'est configure pour ce profil Live.",
    fix: "Renseignez et testez le jeton DGI sur le profil concerne ou via PUT /api/v1/company/mecef.",
  },
  MECEF_IFU_MISMATCH: {
    cause: "Le jeton e-MECeF DGI ne correspond pas au numero IFU de ce profil.",
    fix: "Recuperez le jeton associe au bon IFU sur votre espace SyGMEF DGI.",
  },
  MECEF_TOKEN_INVALID: {
    cause: "La DGI a refuse le jeton e-MECeF (expire ou mauvais environnement Test/Prod).",
    fix: "Verifiez que le jeton provient bien du portail SyGMEF Production et cliquez sur Tester la connexion.",
  },
  MECEF_DGI_UNREACHABLE: {
    cause: "Le serveur DGI SyGMEF a mis trop de temps a repondre.",
    fix: "Utilisez normalization_mode: 'async' ou relancez via POST /api/v1/invoices/{id}/retry-mecef.",
  },
  SANDBOX_DAILY_LIMIT_REACHED: {
    cause: "Plafond journalier de factures simulees atteint dans le Sandbox.",
    fix: "Reinitialisez le Sandbox ou patientez jusqu'au lendemain.",
  },
  RATE_LIMIT_EXCEEDED: {
    cause: "Trop de requetes envoyees sur une minute.",
    fix: "Respectez le delai indique dans Retry-After et espacez vos appels.",
  },
  IDEMPOTENCY_CONFLICT: {
    cause: "Une meme Idempotency-Key a ete reutilisee avec un contenu JSON different.",
    fix: "Generez un nouvel UUID v4 distinct pour chaque nouvelle operation POST.",
  },
  IDEMPOTENCY_IN_PROGRESS: {
    cause: "Deux requetes identiques ont ete envoyees simultanement.",
    fix: "Attendez la fin de la premiere requete puis reessayez avec la meme cle d'idempotence.",
  },
  VALIDATION_ERROR: {
    cause: "Un champ du payload JSON ne respecte pas le format attendu.",
    fix: "Controlez les champs requis (IFU a 13 chiffres, montants positifs, tax_group valide).",
  },
  INVOICE_IMMUTABLE: {
    cause: "Tentative de modifier ou supprimer une facture deja soumise ou certifiee DGI.",
    fix: "Creez une facture d'avoir (type: credit_note) liee a la facture d'origine.",
  },
  MISSING_CLIENT_EMAIL: {
    cause: "Aucun e-mail disponible pour envoyer la facture PDF.",
    fix: "Passez une adresse e-mail valide dans le champ to de la requete /send-email.",
  },
  RESOURCE_NOT_FOUND: {
    cause: "Ressource introuvable ou appartenant a un autre etablissement / filiale.",
    fix: "Verifiez que l'identifiant existe bien dans l'environnement et la filiale de votre cle API.",
  },
};

function getHttpStatusMeta(code: number) {
  if (code >= 200 && code < 300) {
    return {
      label: "Succes",
      pillCls: "bg-success/15 text-success-deep border-success/40",
    };
  }
  if (code >= 400 && code < 500) {
    return {
      label: "Erreur client",
      pillCls: "bg-warning/15 text-warning-deep border-warning/40",
    };
  }
  return {
    label: "Erreur serveur",
    pillCls: "bg-destructive/15 text-destructive-deep border-destructive/40",
  };
}

function getGuidance(log: ApiLogRow): { cause: string; fix: string } | null {
  if (log.error_code && ERROR_GUIDANCE[log.error_code]) {
    return ERROR_GUIDANCE[log.error_code];
  }
  if (log.status_code === 404) return ERROR_GUIDANCE.RESOURCE_NOT_FOUND;
  if (log.status_code === 401) return ERROR_GUIDANCE.UNAUTHORIZED;
  if (log.status_code === 403) return ERROR_GUIDANCE.FORBIDDEN_SCOPE;
  if (log.status_code === 422) return ERROR_GUIDANCE.VALIDATION_ERROR;
  if (log.status_code >= 500) {
    return {
      cause: "Incident technique temporaire lors du traitement de la requete.",
      fix: "Reessayez avec la meme Idempotency-Key et transmettez le request_id au support si l'erreur persiste.",
    };
  }
  return null;
}

export function ApiCallLogsTable() {
  const [environment, setEnvironment] = useState<string>("all");
  const [statusGroup, setStatusGroup] = useState<string>("all");
  const [method, setMethod] = useState<string>("all");
  const [apiKeyId, setApiKeyId] = useState<string>("all");
  const [searchInput, setSearchInput] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(20);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchTerm(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const queryParams = new URLSearchParams();
  if (environment !== "all") queryParams.set("environment", environment);
  if (statusGroup !== "all") queryParams.set("status_group", statusGroup);
  if (method !== "all") queryParams.set("method", method);
  if (apiKeyId !== "all") queryParams.set("api_key_id", apiKeyId);
  if (searchTerm) queryParams.set("search", searchTerm);
  queryParams.set("page", String(page));
  queryParams.set("limit", String(limit));

  const { data, isLoading, isFetching, isError, refetch } = useQuery<ApiLogsPayload>({
    queryKey: [
      "settings-api-logs",
      environment,
      statusGroup,
      method,
      apiKeyId,
      searchTerm,
      page,
      limit,
    ],
    queryFn: () => fetcher<ApiLogsPayload>(`/api/settings/api-logs?${queryParams.toString()}`),
  });

  const logs = data?.logs || [];
  const keys = data?.keys || [];
  const stats = data?.stats || { total: 0, success_count: 0, error_count: 0, avg_duration_ms: 0 };
  const pagination = data?.pagination || { page: 1, limit, total: 0, total_pages: 1 };

  const hasFilters =
    environment !== "all" ||
    statusGroup !== "all" ||
    method !== "all" ||
    apiKeyId !== "all" ||
    Boolean(searchTerm);

  const successRate =
    stats.total > 0 ? Math.round((stats.success_count / stats.total) * 100) : 100;

  const resetFilters = () => {
    setEnvironment("all");
    setStatusGroup("all");
    setMethod("all");
    setApiKeyId("all");
    setSearchInput("");
    setSearchTerm("");
    setPage(1);
  };

  const handleCopyRequestId = async (requestId: string) => {
    try {
      await navigator.clipboard.writeText(requestId);
      setCopiedId(requestId);
      toast.success("Identifiant de requete copie.");
      setTimeout(() => setCopiedId((curr) => (curr === requestId ? null : curr)), 1800);
    } catch {
      toast.error("Impossible de copier l'identifiant.");
    }
  };

  if (isLoading) {
    return (
      <section className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-56 w-full" />
      </section>
    );
  }

  if (isError) {
    return (
      <section className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
        <span className="text-ink">
          Impossible de charger le journal des appels API pour le moment.
        </span>
        <Button
          type="button"
          variant="outline"
          onClick={() => void refetch()}
          className="min-h-[44px] border-border bg-background text-ink"
        >
          Reessayer
        </Button>
      </section>
    );
  }

  const startIndex = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endIndex = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <section className="space-y-4 font-sans tabular-nums">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-ink flex items-center gap-2">
            <Activity className="h-4 w-4 text-ink" aria-hidden="true" />
            <span>Journal detaille des appels API (90 jours)</span>
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Diagnostiquez chaque requete envoyee par votre caisse ou ERP, identifiez la cle utilisee et lisez le correctif propose en cas d&apos;erreur.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="min-h-[44px] border-border bg-background text-ink text-xs font-medium self-start sm:self-auto"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5 mr-1.5", isFetching && "animate-spin")}
            aria-hidden="true"
          />
          Actualiser
        </Button>
      </div>

      {/* KPI explicatifs de synthese */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="rounded-lg border border-border bg-background-secondary p-3 space-y-0.5">
          <span className="text-[11px] text-muted block">Appels trouves</span>
          <strong className="text-lg font-bold text-ink block">{stats.total}</strong>
          <span className="text-[11px] text-muted block">Sur les criteres actifs</span>
        </div>
        <div className="rounded-lg border border-border bg-background-secondary p-3 space-y-0.5">
          <span className="text-[11px] text-muted block">Taux de reussite</span>
          <strong className="text-lg font-bold text-success-deep block">{successRate}%</strong>
          <span className="text-[11px] text-muted block">
            {stats.success_count} reponse(s) 2xx valides
          </span>
        </div>
        <div className="rounded-lg border border-border bg-background-secondary p-3 space-y-0.5">
          <span className="text-[11px] text-muted block">Appels en erreur</span>
          <strong
            className={cn(
              "text-lg font-bold block",
              stats.error_count > 0 ? "text-warning-deep" : "text-ink"
            )}
          >
            {stats.error_count}
          </strong>
          <span className="text-[11px] text-muted block">Codes HTTP 4xx et 5xx</span>
        </div>
        <div className="rounded-lg border border-border bg-background-secondary p-3 space-y-0.5">
          <span className="text-[11px] text-muted block">Latence moyenne</span>
          <strong className="text-lg font-bold text-ink block">{stats.avg_duration_ms} ms</strong>
          <span className="text-[11px] text-muted block">Temps de traitement serveur</span>
        </div>
      </div>

      {/* Barre de filtres */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 text-xs">
        <div className="relative sm:col-span-2 lg:col-span-4">
          <Search
            className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Route (/v1/invoices), request_id, code erreur..."
            className="w-full min-h-[44px] pl-9 pr-3 rounded border border-border bg-background text-xs text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <select
          aria-label="Filtrer par environnement"
          value={environment}
          onChange={(e) => {
            setEnvironment(e.target.value);
            setPage(1);
          }}
          className="lg:col-span-2 min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="all">Tous env.</option>
          <option value="test">Sandbox (test)</option>
          <option value="live">Production (live)</option>
        </select>

        <select
          aria-label="Filtrer par code statut HTTP"
          value={statusGroup}
          onChange={(e) => {
            setStatusGroup(e.target.value);
            setPage(1);
          }}
          className="lg:col-span-2 min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="all">Tous statuts</option>
          <option value="2xx">Succes (2xx)</option>
          <option value="4xx">Erreurs client (4xx)</option>
          <option value="5xx">Erreurs serveur (5xx)</option>
        </select>

        <select
          aria-label="Filtrer par methode HTTP"
          value={method}
          onChange={(e) => {
            setMethod(e.target.value);
            setPage(1);
          }}
          className="lg:col-span-2 min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="all">Toutes methodes</option>
          <option value="POST">POST</option>
          <option value="GET">GET</option>
          <option value="PUT">PUT</option>
          <option value="PATCH">PATCH</option>
          <option value="DELETE">DELETE</option>
        </select>

        <select
          aria-label="Filtrer par cle API ou filiale"
          value={apiKeyId}
          onChange={(e) => {
            setApiKeyId(e.target.value);
            setPage(1);
          }}
          className="lg:col-span-2 min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="all">Toutes cles API</option>
          {keys.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name} ({k.prefix}...)
            </option>
          ))}
        </select>
      </div>

      {logs.length === 0 ? (
        <div className="rounded border border-border bg-background p-8 text-center space-y-3">
          <Inbox className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-ink">
              {hasFilters ? "Aucun resultat pour ces filtres" : "Aucun appel API enregistre"}
            </p>
            <p className="text-xs text-muted max-w-md mx-auto">
              {hasFilters
                ? "Aucune requete ne correspond a votre recherche ou aux filtres selectionnes."
                : "Effectuez une premiere requete avec votre cle Sandbox ou Production pour visualiser les traces detaillees."}
            </p>
          </div>
          {hasFilters && (
            <Button
              type="button"
              variant="outline"
              onClick={resetFilters}
              className="min-h-[44px] border-border text-ink text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
              Reinitialiser les filtres
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* Cartes empilees mobiles sous lg */}
          <div className="space-y-2.5 lg:hidden">
            {logs.map((log) => {
              const statusMeta = getHttpStatusMeta(log.status_code);
              const guidance = getGuidance(log);
              const isExpanded = expandedId === log.id;
              return (
                <div
                  key={log.id}
                  className="rounded-lg border border-border bg-background p-3.5 space-y-2.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : log.id)}
                    aria-expanded={isExpanded}
                    className="w-full min-h-[44px] flex items-start justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-ink">{log.method}</span>
                        <span className="font-mono text-ink break-all">{log.route}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                        <span>{new Date(log.created_at).toLocaleString("fr-FR")}</span>
                        <span>|</span>
                        <span className="font-medium text-ink">
                          {log.environment === "live" ? "Production" : "Sandbox"}
                        </span>
                        <span>|</span>
                        <span>{log.duration_ms} ms</span>
                      </div>
                      {log.api_key && (
                        <p className="text-[11px] text-muted">
                          Cle : {log.api_key.name}
                          {log.api_key.fiscal_profile
                            ? ` (${log.api_key.fiscal_profile.branch_name || log.api_key.fiscal_profile.name})`
                            : ""}
                        </p>
                      )}
                    </div>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded font-mono font-semibold text-[11px] border shrink-0",
                        statusMeta.pillCls
                      )}
                    >
                      {log.status_code}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-border pt-3 space-y-2.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-muted break-all">
                          request_id : <strong className="text-ink">{log.request_id}</strong>
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => void handleCopyRequestId(log.request_id)}
                          className="min-h-[44px] text-[11px] px-2.5"
                        >
                          {copiedId === log.request_id ? (
                            <>
                              <Check className="w-3 h-3 mr-1 text-success-deep" />
                              Copie
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 mr-1" />
                              Copier ID
                            </>
                          )}
                        </Button>
                      </div>
                      <div className="text-muted space-y-0.5">
                        <div>IP appelante : {log.ip_address || "-"}</div>
                        {log.error_code && (
                          <div className="font-mono font-semibold text-destructive-deep">
                            Code erreur : {log.error_code}
                          </div>
                        )}
                      </div>
                      {guidance && (
                        <div className="rounded border border-warning/40 bg-warning/10 p-2.5 space-y-1 text-ink">
                          <div className="font-semibold flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-warning-deep shrink-0" />
                            <span>Diagnostic et solution</span>
                          </div>
                          <p className="text-muted">Cause : {guidance.cause}</p>
                          <p>Correctif : {guidance.fix}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Tableau desktop depliable >= lg */}
          <div className="hidden lg:block rounded-lg border border-border bg-background overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-border bg-background-secondary text-muted uppercase font-semibold">
                  <th className="w-10 px-3 py-2.5"></th>
                  <th className="px-3 py-2.5">Horodatage</th>
                  <th className="px-3 py-2.5">Env.</th>
                  <th className="px-3 py-2.5">Cle / Filiale</th>
                  <th className="px-3 py-2.5">Requete &amp; Erreur</th>
                  <th className="px-3 py-2.5 text-center">HTTP</th>
                  <th className="px-3 py-2.5 text-right">Duree</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((log) => {
                  const statusMeta = getHttpStatusMeta(log.status_code);
                  const guidance = getGuidance(log);
                  const isExpanded = expandedId === log.id;
                  return (
                    <Fragment key={log.id}>
                      <tr
                        onClick={() => setExpandedId(isExpanded ? null : log.id)}
                        className="hover:bg-background-secondary/40 cursor-pointer transition-colors"
                      >
                        <td className="px-2 py-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedId(isExpanded ? null : log.id);
                            }}
                            aria-label={isExpanded ? "Replier les details" : "Deplier les details"}
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-muted whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString("fr-FR")}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="rounded border border-border bg-background-secondary px-2 py-0.5 font-mono text-[11px] text-ink">
                            {log.environment === "live" ? "Live" : "Test"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          {log.api_key ? (
                            <div>
                              <span className="font-medium text-ink block">{log.api_key.name}</span>
                              <span className="text-[11px] text-muted">
                                {log.api_key.fiscal_profile
                                  ? `${log.api_key.fiscal_profile.branch_name || log.api_key.fiscal_profile.name} (${log.api_key.fiscal_profile.ifu})`
                                  : `${log.api_key.prefix}...`}
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted">OAuth / Non identifie</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-ink">
                          <div>
                            <span className="font-semibold mr-2">{log.method}</span>
                            <span>{log.route}</span>
                          </div>
                          {log.error_code && (
                            <span className="text-[11px] text-destructive-deep block mt-0.5">
                              {log.error_code}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded font-mono font-semibold text-[11px] border",
                              statusMeta.pillCls
                            )}
                          >
                            {log.status_code}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-muted whitespace-nowrap">
                          {log.duration_ms} ms
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-background-secondary/50">
                          <td colSpan={7} className="px-6 py-4 text-xs space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap gap-6 font-mono text-[11px] text-muted">
                                <span>
                                  request_id : <strong className="text-ink">{log.request_id}</strong>
                                </span>
                                <span>
                                  ip : <strong className="text-ink">{log.ip_address || "-"}</strong>
                                </span>
                                <span>
                                  statut : <strong className="text-ink">{log.status_code} ({statusMeta.label})</strong>
                                </span>
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleCopyRequestId(log.request_id);
                                }}
                                className="min-h-[44px] text-xs px-3"
                              >
                                {copiedId === log.request_id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 mr-1.5 text-success-deep" />
                                    Copie
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5 mr-1.5" />
                                    Copier request_id
                                  </>
                                )}
                              </Button>
                            </div>

                            {guidance && (
                              <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 space-y-1 text-xs text-ink">
                                <div className="font-semibold flex items-center gap-1.5">
                                  <AlertTriangle className="w-4 h-4 text-warning-deep shrink-0" />
                                  <span>Pourquoi cette erreur et comment la corriger</span>
                                </div>
                                <p className="text-muted">Cause probable : {guidance.cause}</p>
                                <p>Action recommandee : {guidance.fix}</p>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Barre de pagination */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1 text-xs">
            <div className="flex items-center gap-3 text-muted">
              <span>
                Affichage {startIndex} a {endIndex} sur {pagination.total} appel(s)
              </span>
              <select
                aria-label="Lignes par page"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="min-h-[44px] rounded border border-border bg-background px-2.5 text-xs text-ink"
              >
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                <ChevronLeft className="w-4 h-4 mr-1" aria-hidden="true" />
                Precedent
              </Button>
              <span className="px-2 font-medium text-ink">
                Page {pagination.page} / {pagination.total_pages}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={pagination.page >= pagination.total_pages}
                onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                Suivant
                <ChevronRight className="w-4 h-4 ml-1" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
