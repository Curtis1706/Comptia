"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  ListFilter,
  Search,
  Filter,
  RefreshCw,
  Play,
  Pause,
  ChevronDown,
  ChevronUp,
  Radio,
  Clock,
  Terminal,
} from "lucide-react";
import { JsonViewer } from "@/components/admin/JsonViewer";

interface AppLogItem {
  id: string;
  level: "info" | "warning" | "error" | "critical";
  message: string;
  source: string | null;
  httpStatus: number | null;
  route: string | null;
  companyId: string | null;
  userId: string | null;
  requestId: string | null;
  context: any;
  createdAt: string;
}

export default function AppLogsPage() {
  const [logs, setLogs] = useState<AppLogItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filtres
  const [q, setQ] = useState("");
  const [selectedLevels, setSelectedLevels] = useState<string[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [userId, setUserId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // Mode live stream polling (5s)
  const [isLiveStreaming, setIsLiveStreaming] = useState(false);
  const liveIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Lignes dépliées
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const fetchLogs = useCallback(
    async (isLoadMore = false) => {
      if (isLoadMore) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({ limit: "50" });
        if (q.trim()) params.set("q", q.trim());
        if (companyId.trim()) params.set("companyId", companyId.trim());
        if (userId.trim()) params.set("userId", userId.trim());
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        for (const lvl of selectedLevels) {
          params.append("level", lvl);
        }
        if (isLoadMore && nextCursor) {
          params.set("cursor", nextCursor);
        }

        const res = await fetch(`/api/admin/logs/app?${params.toString()}`, { credentials: "include" });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Impossible de charger les logs applicatifs.");
        }

        if (isLoadMore) {
          setLogs((prev) => [...prev, ...json.data.items]);
        } else {
          setLogs(json.data.items);
        }
        setNextCursor(json.data.nextCursor);
      } catch (err: any) {
        setError(err.message || "Erreur de chargement des logs.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [q, selectedLevels, companyId, userId, from, to, nextCursor]
  );

  useEffect(() => {
    fetchLogs(false);
  }, [q, selectedLevels, companyId, userId, from, to]);

  // Gestion du live streaming polling 5s
  useEffect(() => {
    if (isLiveStreaming) {
      liveIntervalRef.current = setInterval(() => {
        fetchLogs(false);
      }, 5000);
    } else {
      if (liveIntervalRef.current) {
        clearInterval(liveIntervalRef.current);
        liveIntervalRef.current = null;
      }
    }
    return () => {
      if (liveIntervalRef.current) {
        clearInterval(liveIntervalRef.current);
      }
    };
  }, [isLiveStreaming, fetchLogs]);

  const toggleLevelFilter = (lvl: string) => {
    setSelectedLevels((prev) =>
      prev.includes(lvl) ? prev.filter((l) => l !== lvl) : [...prev, lvl]
    );
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const getLevelBadgeClass = (lvl: string) => {
    switch (lvl) {
      case "critical":
        return "bg-error text-white font-bold";
      case "error":
        return "bg-error/15 text-error font-medium";
      case "warning":
        return "bg-warning/15 text-ink font-medium";
      case "info":
      default:
        return "bg-background-secondary border border-border text-ink";
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Logs Applicatifs</h1>
          <p className="text-sm text-muted mt-1">
            Traçabilité fine des événements du système avec recherche plein texte et filtrage temporel.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          {/* Bouton Live Stream Polling */}
          <button
            onClick={() => setIsLiveStreaming(!isLiveStreaming)}
            className={`inline-flex items-center space-x-2 px-3 py-2 text-xs font-medium rounded transition-colors ${
              isLiveStreaming
                ? "bg-success/20 text-ink border border-success/40"
                : "bg-background border border-border text-ink hover:bg-background-secondary"
            }`}
          >
            {isLiveStreaming ? (
              <>
                <Radio className="w-3.5 h-3.5 text-success animate-pulse" />
                <span>En direct (5s)</span>
                <Pause className="w-3 h-3 text-muted ml-1" />
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-muted" />
                <span>Suivi en direct</span>
              </>
            )}
          </button>

          <button
            onClick={() => fetchLogs(false)}
            disabled={loading}
            className="inline-flex items-center space-x-2 px-3 py-2 text-xs font-medium rounded bg-background border border-border text-ink hover:bg-background-secondary transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {/* Barre de filtres */}
      <div className="p-4 rounded border border-border bg-background space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-muted mb-1">
              Recherche plein texte (Index GIN)
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted" />
              <input
                type="text"
                placeholder="Message, mot-clé, libellé..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="w-full text-xs pl-8 pr-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">ID Entreprise</label>
            <input
              type="text"
              placeholder="company_id..."
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Date début</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Date fin</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>

        {/* Niveaux de sévérité */}
        <div className="flex items-center space-x-2 pt-2 border-t border-border text-xs">
          <span className="text-muted font-medium mr-2">Sévérité :</span>
          {(["info", "warning", "error", "critical"] as const).map((lvl) => {
            const isSelected = selectedLevels.includes(lvl);
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => toggleLevelFilter(lvl)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono transition-colors ${
                  isSelected
                    ? getLevelBadgeClass(lvl)
                    : "bg-background-secondary text-muted hover:text-ink border border-border"
                }`}
              >
                {lvl.toUpperCase()}
              </button>
            );
          })}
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
                <th className="py-2.5 px-3">Date (UTC)</th>
                <th className="py-2.5 px-3">Niveau</th>
                <th className="py-2.5 px-3">Source & Route</th>
                <th className="py-2.5 px-3">Message</th>
                <th className="py-2.5 px-3">HTTP</th>
                <th className="py-2.5 px-3 text-right">Détails</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted font-sans">
                    Chargement des logs applicatifs...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted font-sans">
                    Aucun log applicatif trouvé pour cette période et ces filtres.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const isExpanded = expandedIds.has(log.id);

                  return (
                    <React.Fragment key={log.id}>
                      <tr
                        className={`hover:bg-background-secondary/40 transition-colors cursor-pointer ${
                          isExpanded ? "bg-background-secondary/30" : ""
                        }`}
                        onClick={() => toggleExpand(log.id)}
                      >
                        <td className="py-2.5 px-3 text-[11px] text-muted whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleTimeString("fr-FR", {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                          <span className="text-[10px] block opacity-70">
                            {new Date(log.createdAt).toLocaleDateString("fr-FR")}
                          </span>
                        </td>

                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] ${getLevelBadgeClass(
                              log.level
                            )}`}
                          >
                            {log.level.toUpperCase()}
                          </span>
                        </td>

                        <td className="py-2.5 px-3 text-[11px]">
                          <div className="font-semibold text-ink">{log.source || "-"}</div>
                          {log.route && <div className="text-[10px] text-muted">{log.route}</div>}
                        </td>

                        <td className="py-2.5 px-3 font-sans text-xs text-ink max-w-md truncate">
                          {log.message}
                        </td>

                        <td className="py-2.5 px-3">
                          {log.httpStatus ? (
                            <span
                              className={`inline-flex items-center px-1 py-0.5 rounded text-[10px] ${
                                log.httpStatus >= 400 ? "text-error font-bold" : "text-muted"
                              }`}
                            >
                              {log.httpStatus}
                            </span>
                          ) : (
                            <span className="text-muted">-</span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpand(log.id);
                            }}
                            className="p-1 rounded text-muted hover:text-ink hover:bg-background-secondary transition-colors"
                            title={isExpanded ? "Replier" : "Voir le contexte JSON masqué"}
                          >
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </td>
                      </tr>

                      {/* Ligne dépliée contexte JSON */}
                      {isExpanded && (
                        <tr className="bg-background-secondary/20 border-b border-border font-sans">
                          <td colSpan={6} className="p-4 space-y-3">
                            <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-muted pb-2 border-b border-border">
                              <div>ID: {log.id}</div>
                              {log.companyId && <div>Company: {log.companyId}</div>}
                              {log.userId && <div>User: {log.userId}</div>}
                              {log.requestId && <div>Request: {log.requestId}</div>}
                            </div>

                            <JsonViewer
                              title="Contexte Événement (Masqué)"
                              data={log.context}
                            />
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

        {/* Pied avec pagination par curseur */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-background-secondary/50 text-xs text-muted">
          <div>
            Affichage des événements (fenêtre limitée à 7 jours)
          </div>
          {nextCursor && (
            <button
              onClick={() => fetchLogs(true)}
              disabled={loadingMore}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded border border-border bg-background text-ink hover:bg-background-secondary disabled:opacity-40"
            >
              {loadingMore && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>Charger les logs plus anciens</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
