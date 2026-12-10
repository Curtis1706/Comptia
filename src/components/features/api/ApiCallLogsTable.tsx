"use client";

import { useState, Fragment } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetcher } from "@/lib/fetcher";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronDown, ChevronRight, Inbox, Activity } from "lucide-react";
import { cn } from "@/lib/utils";

export function ApiCallLogsTable() {
  const [environment, setEnvironment] = useState<string>("all");
  const [statusGroup, setStatusGroup] = useState<string>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const queryParams = new URLSearchParams();
  if (environment !== "all") queryParams.set("environment", environment);
  if (statusGroup !== "all") queryParams.set("status_group", statusGroup);
  queryParams.set("limit", "40");

  const { data: res, isLoading } = useQuery<any>({
    queryKey: ["settings-api-logs", environment, statusGroup],
    queryFn: () => fetcher(`/api/settings/api-logs?${queryParams.toString()}`),
  });

  const payload = res?.data ?? res;
  const logs = (payload?.logs || []) as any[];
  const hasFilters = environment !== "all" || statusGroup !== "all";

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  return (
    <section className="space-y-4 font-sans tabular-nums">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-ink flex items-center gap-2">
            <Activity className="h-4 w-4 text-ink" aria-hidden="true" />
            <span>Journal des appels API (90 jours)</span>
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Tracabilite temps reel par requete, environnement et temps de reponse.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrer par environnement"
            value={environment}
            onChange={(e) => setEnvironment(e.target.value)}
            className="min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink"
          >
            <option value="all">Tous environnements</option>
            <option value="test">Sandbox (test)</option>
            <option value="live">Production (live)</option>
          </select>

          <select
            aria-label="Filtrer par code statut"
            value={statusGroup}
            onChange={(e) => setStatusGroup(e.target.value)}
            className="min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink"
          >
            <option value="all">Tous statuts HTTP</option>
            <option value="2xx">Succes (2xx)</option>
            <option value="4xx">Erreurs client (4xx)</option>
            <option value="5xx">Erreurs serveur (5xx)</option>
          </select>
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="rounded border border-border bg-background p-8 text-center space-y-2">
          <Inbox className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink">
            {hasFilters ? "Aucun resultat pour ces filtres" : "Aucun appel API enregistre"}
          </p>
          <p className="text-xs text-muted">
            {hasFilters
              ? "Elargissez les criteres d'environnement ou de statut HTTP pour afficher les appels."
              : "Effectuez une premiere requete avec votre cle Sandbox ou Production pour visualiser les traces."}
          </p>
        </div>
      ) : (
        <>
          {/* Cartes empilees sous lg */}
          <div className="space-y-2 lg:hidden">
            {logs.map((log) => {
              const isOk = log.status_code >= 200 && log.status_code < 300;
              const isExpanded = expandedId === log.id;
              return (
                <div key={log.id} className="rounded border border-border bg-background p-3 space-y-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : log.id)}
                    className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-mono font-semibold text-ink">
                        {log.method} {log.route}
                      </span>
                      <span className="block text-[11px] text-muted mt-0.5">
                        {new Date(log.created_at).toLocaleString("fr-FR")} · {log.environment}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded font-mono font-semibold text-[11px] border shrink-0",
                        isOk
                          ? "bg-success/15 text-success-deep border-success/40"
                          : "bg-error/15 text-error-deep border-error/40"
                      )}
                    >
                      {log.status_code}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-border pt-2 space-y-1 text-[11px] text-muted font-mono">
                      <div>request_id : {log.request_id}</div>
                      <div>latence : {log.duration_ms} ms</div>
                      <div>ip : {log.ip_address || "-"}</div>
                      {log.error_code && <div className="text-error-deep">erreur : {log.error_code}</div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Tableau desktop depliable (adapte 21st.dev #22169) */}
          <div className="hidden lg:block rounded border border-border bg-background overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-border bg-background-secondary text-muted uppercase font-semibold">
                  <th className="w-10 px-3 py-2.5"></th>
                  <th className="px-3 py-2.5">Horodatage</th>
                  <th className="px-3 py-2.5">Env</th>
                  <th className="px-3 py-2.5">Requete</th>
                  <th className="px-3 py-2.5 text-center">HTTP</th>
                  <th className="px-3 py-2.5 text-right">Duree</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((log) => {
                  const isOk = log.status_code >= 200 && log.status_code < 300;
                  const isExpanded = expandedId === log.id;
                  return (
                    <Fragment key={log.id}>
                      <tr className="hover:bg-background-secondary/40">
                        <td className="px-2 py-2">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : log.id)}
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
                        <td className="px-3 py-2.5 uppercase font-mono text-[11px] text-ink">
                          {log.environment}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-ink">
                          <span className="font-semibold mr-2">{log.method}</span>
                          <span>{log.route}</span>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded font-mono font-semibold text-[11px] border",
                              isOk
                                ? "bg-success/15 text-success-deep border-success/40"
                                : "bg-error/15 text-error-deep border-error/40"
                            )}
                          >
                            {log.status_code}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-muted">
                          {log.duration_ms} ms
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-background-secondary/50">
                          <td colSpan={6} className="px-6 py-3 font-mono text-[11px] text-muted">
                            <div className="flex flex-wrap gap-6">
                              <span>request_id : <strong className="text-ink">{log.request_id}</strong></span>
                              <span>ip : <strong className="text-ink">{log.ip_address || "-"}</strong></span>
                              <span>api_key_id : <strong className="text-ink">{log.api_key_id || "-"}</strong></span>
                              {log.error_code && (
                                <span className="text-error-deep">error_code : {log.error_code}</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
