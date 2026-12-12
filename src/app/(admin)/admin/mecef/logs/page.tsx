"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  FileText,
  Search,
  Filter,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Send,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
} from "lucide-react";
import { JsonViewer } from "@/components/admin/JsonViewer";
import Link from "next/link";

interface MecefLogItem {
  id: string;
  companyId: string;
  companyName: string;
  companyIfu: string | null;
  invoiceId: string | null;
  invoiceRef: string | null;
  invoiceStatus: string | null;
  invoiceTotalTtc: number | null;
  mode: string;
  method: string;
  endpoint: string;
  httpStatus: number | null;
  errorCode: string | null;
  errorDesc: string | null;
  durationMs: number | null;
  createdAt: string;
  requestBody: any;
  responseBody: any;
}

export default function MecefLogsPage() {
  const [logs, setLogs] = useState<MecefLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtres
  const [invoiceRef, setInvoiceRef] = useState("");
  const [httpStatus, setHttpStatus] = useState("");
  const [hasError, setHasError] = useState("");
  const [minDurationMs, setMinDurationMs] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // Lignes dépliées
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  // Modale Retransmission
  const [retryModalLog, setRetryModalLog] = useState<MecefLogItem | null>(null);
  const [retryReason, setRetryReason] = useState("");
  const [retryLoading, setRetryLoading] = useState(false);
  const [retrySuccess, setRetrySuccess] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
      });
      if (invoiceRef.trim()) params.set("invoiceRef", invoiceRef.trim());
      if (httpStatus.trim()) params.set("httpStatus", httpStatus.trim());
      if (hasError) params.set("hasError", hasError);
      if (minDurationMs.trim()) params.set("minDurationMs", minDurationMs.trim());
      if (from) params.set("from", from);
      if (to) params.set("to", to);

      const res = await fetch(`/api/admin/mecef/logs?${params.toString()}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Impossible de charger les logs e-MECeF.");
      }
      setLogs(json.data.items);
      setTotal(json.data.total);
      setTotalPages(json.data.totalPages);
    } catch (err: any) {
      setError(err.message || "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, invoiceRef, httpStatus, hasError, minDurationMs, from, to]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRetrySubmit = async () => {
    if (!retryModalLog?.invoiceId) return;
    if (retryReason.trim().length < 10) {
      setRetryError("Le motif d'audit doit comporter au moins 10 caractères.");
      return;
    }

    setRetryLoading(true);
    setRetryError(null);
    setRetrySuccess(null);

    try {
      const res = await fetch("/api/admin/mecef/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          invoice_id: retryModalLog.invoiceId,
          reason: retryReason.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la retransmission.");
      }

      setRetrySuccess("Demande de retransmission transmise avec succès à la DGI.");
      setTimeout(() => {
        setRetryModalLog(null);
        setRetryReason("");
        setRetrySuccess(null);
        fetchLogs();
      }, 1500);
    } catch (err: any) {
      setRetryError(err.message || "Erreur lors de la retransmission.");
    } finally {
      setRetryLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Journal des appels e-MECeF</h1>
          <p className="text-sm text-muted mt-1">
            Traçabilité exhaustive et inspection des échanges avec l&apos;API DGI e-MECeF.
          </p>
        </div>
        <button
          onClick={() => fetchLogs()}
          disabled={loading}
          className="inline-flex items-center space-x-2 px-3 py-2 text-xs font-medium rounded bg-background border border-border text-ink hover:bg-background-secondary transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Barre de filtres */}
      <div className="p-4 rounded border border-border bg-background space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Réf. Facture</label>
            <input
              type="text"
              placeholder="Ex: FAC-2026-..."
              value={invoiceRef}
              onChange={(e) => {
                setInvoiceRef(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Code HTTP</label>
            <input
              type="number"
              placeholder="Ex: 200, 400, 500"
              value={httpStatus}
              onChange={(e) => {
                setHttpStatus(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Résultat</label>
            <select
              value={hasError}
              onChange={(e) => {
                setHasError(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Tous les résultats</option>
              <option value="false">Succès uniquement</option>
              <option value="true">Erreurs uniquement</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Latence min (ms)</label>
            <input
              type="number"
              placeholder="Ex: 500"
              value={minDurationMs}
              onChange={(e) => {
                setMinDurationMs(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Date début</label>
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Date fin</label>
            <input
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>
      </div>

      {/* Erreur */}
      {error && (
        <div className="p-3 text-xs rounded bg-error/10 border border-error/20 text-error">
          {error}
        </div>
      )}

      {/* Tableau des logs */}
      <div className="rounded border border-border bg-background overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-background-secondary text-muted uppercase text-[10px] tracking-wider font-semibold">
                <th className="py-2.5 px-3">Date & Heure</th>
                <th className="py-2.5 px-3">Entreprise</th>
                <th className="py-2.5 px-3">Facture</th>
                <th className="py-2.5 px-3">Endpoint & Méthode</th>
                <th className="py-2.5 px-3">Statut HTTP</th>
                <th className="py-2.5 px-3">Latence</th>
                <th className="py-2.5 px-3">Erreur DGI</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted">
                    Chargement des journaux e-MECeF...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted">
                    Aucun appel e-MECeF trouvé avec ces filtres.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const isExpanded = expandedIds.has(log.id);
                  const isError = (log.httpStatus && log.httpStatus >= 400) || Boolean(log.errorCode);
                  const canRetry =
                    Boolean(log.invoiceId) &&
                    log.invoiceStatus !== "confirmed" &&
                    log.invoiceStatus !== "normalised";

                  return (
                    <React.Fragment key={log.id}>
                      <tr
                        className={`hover:bg-background-secondary/40 transition-colors cursor-pointer ${
                          isExpanded ? "bg-background-secondary/30" : ""
                        }`}
                        onClick={() => toggleExpand(log.id)}
                      >
                        <td className="py-2.5 px-3 font-mono text-[11px] text-muted whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString("fr-FR")}
                        </td>

                        <td className="py-2.5 px-3 font-medium text-ink">
                          <div>{log.companyName}</div>
                          {log.companyIfu && (
                            <div className="text-[10px] text-muted font-mono">IFU: {log.companyIfu}</div>
                          )}
                        </td>

                        <td className="py-2.5 px-3">
                          {log.invoiceRef ? (
                            <span className="font-mono text-ink font-medium">{log.invoiceRef}</span>
                          ) : (
                            <span className="text-muted italic">Non liée</span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 font-mono text-[11px]">
                          <span className="font-semibold text-ink mr-1.5">{log.method}</span>
                          <span className="text-muted">{log.endpoint}</span>
                        </td>

                        <td className="py-2.5 px-3">
                          {log.httpStatus ? (
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-medium ${
                                log.httpStatus >= 200 && log.httpStatus < 300
                                  ? "bg-success/15 text-ink"
                                  : log.httpStatus >= 400
                                  ? "bg-error/15 text-error"
                                  : "bg-warning/15 text-ink"
                              }`}
                            >
                              {log.httpStatus}
                            </span>
                          ) : (
                            <span className="text-muted">-</span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 font-mono tabular-nums text-muted">
                          {log.durationMs !== null ? `${log.durationMs} ms` : "-"}
                        </td>

                        <td className="py-2.5 px-3 max-w-xs truncate">
                          {log.errorCode || log.errorDesc ? (
                            <div className="text-error text-[11px] truncate" title={log.errorDesc || log.errorCode || ""}>
                              {log.errorCode ? `[${log.errorCode}] ` : ""}
                              {log.errorDesc || "Erreur"}
                            </div>
                          ) : (
                            <span className="text-muted text-[11px]">-</span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1" onClick={(e) => e.stopPropagation()}>
                          {canRetry && (
                            <button
                              type="button"
                              onClick={() => {
                                setRetryModalLog(log);
                                setRetryReason("");
                                setRetryError(null);
                              }}
                              className="inline-flex items-center space-x-1 px-2 py-1 text-[11px] rounded bg-primary/10 hover:bg-primary/20 text-ink font-medium border border-primary/20 transition-colors"
                              title="Retransmettre à la DGI"
                            >
                              <Send className="w-3 h-3 text-ink" />
                              <span>Renvoyer</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => toggleExpand(log.id)}
                            className="p-1 rounded text-muted hover:text-ink hover:bg-background-secondary transition-colors"
                            title={isExpanded ? "Replier" : "Déplier les payloads"}
                          >
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </td>
                      </tr>

                      {/* Détail déplié avec payloads masqués */}
                      {isExpanded && (
                        <tr className="bg-background-secondary/20 border-b border-border">
                          <td colSpan={8} className="p-4 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border text-xs">
                              <div className="flex items-center space-x-4">
                                <div>
                                  <span className="text-muted">Mode : </span>
                                  <span className="font-mono font-medium text-ink">{log.mode}</span>
                                </div>
                                <div>
                                  <span className="text-muted">Statut facture : </span>
                                  <span className="font-mono text-ink">{log.invoiceStatus || "N/A"}</span>
                                </div>
                                {log.invoiceTotalTtc !== null && (
                                  <div>
                                    <span className="text-muted">Montant TTC : </span>
                                    <span className="font-mono text-ink tabular-nums">
                                      {log.invoiceTotalTtc.toLocaleString("fr-FR")} FCFA
                                    </span>
                                  </div>
                                )}
                              </div>

                              {log.invoiceId && (
                                <Link
                                  href={`/admin/companies/${log.companyId}`}
                                  className="inline-flex items-center space-x-1 text-xs text-primary hover:underline"
                                >
                                  <span>Voir l&apos;entreprise / facture</span>
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <JsonViewer
                                title="Payload Requête Envoyée (Masqué)"
                                data={log.requestBody}
                              />
                              <JsonViewer
                                title="Réponse Reçue de la DGI (Masqué)"
                                data={log.responseBody}
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-background-secondary/50 text-xs text-muted">
          <div>
            Total : <span className="font-medium text-ink tabular-nums">{total}</span> requêtes e-MECeF
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-2.5 py-1 rounded border border-border bg-background text-ink hover:bg-background-secondary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Précédent
            </button>
            <span className="tabular-nums text-ink font-medium">
              Page {page} / {Math.max(1, totalPages)}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-2.5 py-1 rounded border border-border bg-background text-ink hover:bg-background-secondary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Suivant
            </button>
          </div>
        </div>
      </div>

      {/* Modale de retransmission */}
      {retryModalLog && (
        <div className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded bg-background border border-border p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-ink">Retransmettre à la DGI e-MECeF</h3>
            <p className="text-xs text-muted">
              Facture <span className="font-mono font-medium text-ink">{retryModalLog.invoiceRef}</span> ({retryModalLog.companyName}).
              Cette opération retransmet la facture pour normalisation fiscale.
            </p>

            {retryError && (
              <div className="p-2.5 text-xs rounded bg-error/10 border border-error/20 text-error">
                {retryError}
              </div>
            )}

            {retrySuccess && (
              <div className="p-2.5 text-xs rounded bg-success/10 border border-success/20 text-ink">
                {retrySuccess}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-ink mb-1">
                Motif obligatoire (audit trail ≥ 10 caractères)
              </label>
              <textarea
                rows={3}
                value={retryReason}
                onChange={(e) => setRetryReason(e.target.value)}
                placeholder="Explication claire du renvoi (ex: timeout serveur DGI résolu, correction connexion)..."
                className="w-full text-xs p-2.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <span className="text-[11px] text-muted">
                {retryReason.length}/10 caractères minimum
              </span>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setRetryModalLog(null)}
                disabled={retryLoading}
                className="px-3 py-1.5 text-xs rounded border border-border text-ink hover:bg-background-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleRetrySubmit}
                disabled={retryLoading || retryReason.trim().length < 10}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium rounded bg-primary text-ink hover:bg-primary/90 disabled:opacity-40"
              >
                {retryLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmer la retransmission</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
