"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldCheck,
  Search,
  Filter,
  Download,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Clock,
  User,
  ArrowRight,
  Globe,
  Terminal,
} from "lucide-react";

interface AuditLogItem {
  id: string;
  adminId: string;
  adminName: string;
  adminEmail: string;
  adminRole: string;
  action: string;
  targetType: string;
  targetId: string;
  previousState: Record<string, any> | null;
  newState: Record<string, any> | null;
  reason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filtres
  const [adminId, setAdminId] = useState("");
  const [action, setAction] = useState("");
  const [targetType, setTargetType] = useState("");
  const [targetId, setTargetId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // Lignes dépliées
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const fetchLogs = useCallback(
    async (isLoadMore = false) => {
      if (isLoadMore) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({ limit: "40" });
        if (adminId.trim()) params.set("adminId", adminId.trim());
        if (action) params.set("action", action);
        if (targetType) params.set("targetType", targetType);
        if (targetId.trim()) params.set("targetId", targetId.trim());
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        if (isLoadMore && nextCursor) params.set("cursor", nextCursor);

        const res = await fetch(`/api/admin/audit?${params.toString()}`, { credentials: "include" });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Impossible de charger l'audit admin.");
        }

        if (isLoadMore) {
          setLogs((prev) => [...prev, ...json.data.items]);
        } else {
          setLogs(json.data.items);
        }

        setNextCursor(json.data.nextCursor);
        setTotal(json.data.total);
      } catch (err: any) {
        setError(err.message || "Erreur de chargement de la piste d'audit.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [adminId, action, targetType, targetId, from, to, nextCursor]
  );

  useEffect(() => {
    fetchLogs(false);
  }, [adminId, action, targetType, targetId, from, to]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExportCsv = () => {
    const params = new URLSearchParams();
    if (adminId.trim()) params.set("adminId", adminId.trim());
    if (action) params.set("action", action);
    if (targetType) params.set("targetType", targetType);
    if (from) params.set("from", from);
    if (to) params.set("to", to);

    window.open(`/api/admin/audit/export?${params.toString()}`, "_blank");
  };

  // Calcule le diff lisible champ par champ entre previousState et newState
  const renderStateDiff = (
    prev: Record<string, any> | null,
    next: Record<string, any> | null
  ) => {
    if (!prev && !next) {
      return <div className="text-muted italic text-[11px]">Aucun changement d&apos;état consigné.</div>;
    }

    const prevObj = prev || {};
    const nextObj = next || {};
    const allKeys = Array.from(new Set([...Object.keys(prevObj), ...Object.keys(nextObj)]));

    const changedKeys = allKeys.filter(
      (k) => JSON.stringify(prevObj[k]) !== JSON.stringify(nextObj[k])
    );

    if (changedKeys.length === 0) {
      return <div className="text-muted italic text-[11px]">États identiques ou inchangés.</div>;
    }

    return (
      <div className="space-y-2 text-xs font-mono">
        {changedKeys.map((key) => {
          const oldVal = prevObj[key];
          const newVal = nextObj[key];

          const formatVal = (v: any) => {
            if (v === undefined) return "<non défini>";
            if (v === null) return "null";
            if (typeof v === "object") return JSON.stringify(v);
            return String(v);
          };

          return (
            <div key={key} className="flex flex-col sm:flex-row sm:items-baseline gap-1 py-1 border-b border-border/40">
              <span className="font-semibold text-ink w-36 shrink-0">{key} :</span>
              <div className="flex items-center space-x-2 flex-wrap">
                <span className="px-1.5 py-0.5 rounded bg-error/10 text-error line-through">
                  {formatVal(oldVal)}
                </span>
                <ArrowRight className="w-3 h-3 text-muted shrink-0" />
                <span className="px-1.5 py-0.5 rounded bg-success/15 text-ink font-semibold">
                  {formatVal(newVal)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Piste d&apos;Audit Administrateur</h1>
          <p className="text-sm text-muted mt-1">
            Journal immuable des actions et modifications réalisées par l&apos;équipe administrative.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => fetchLogs(false)}
            disabled={loading}
            className="inline-flex items-center space-x-2 px-3 py-2 text-xs font-medium rounded bg-background border border-border text-ink hover:bg-background-secondary transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Actualiser</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="inline-flex items-center space-x-2 px-3 py-2 text-xs font-medium rounded bg-primary text-ink hover:bg-primary/90 transition-colors shadow-sm"
          >
            <Download className="w-3.5 h-3.5 text-ink" />
            <span>Exporter en CSV</span>
          </button>
        </div>
      </div>

      {/* Barre de filtres */}
      <div className="p-4 rounded border border-border bg-background space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Action</label>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value)}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Toutes les actions</option>
              <option value="COMPANY_SUSPEND">COMPANY_SUSPEND</option>
              <option value="COMPANY_ACTIVATE">COMPANY_ACTIVATE</option>
              <option value="COMPANY_PLAN_OVERRIDE">COMPANY_PLAN_OVERRIDE</option>
              <option value="COMPANY_TRIAL_EXTEND">COMPANY_TRIAL_EXTEND</option>
              <option value="COMPANY_MECEF_RESET">COMPANY_MECEF_RESET</option>
              <option value="USER_PASSWORD_RESET">USER_PASSWORD_RESET</option>
              <option value="USER_FORCE_LOGOUT">USER_FORCE_LOGOUT</option>
              <option value="USER_DEACTIVATE">USER_DEACTIVATE</option>
              <option value="USER_ROLE_CHANGE">USER_ROLE_CHANGE</option>
              <option value="MECEF_RETRY_TRANSMISSION">MECEF_RETRY_TRANSMISSION</option>
              <option value="ERROR_GROUP_STATUS_CHANGE">ERROR_GROUP_STATUS_CHANGE</option>
              <option value="AUDIT_EXPORT">AUDIT_EXPORT</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Type de cible</label>
            <input
              type="text"
              placeholder="Ex: Company, User, Invoice..."
              value={targetType}
              onChange={(e) => setTargetType(e.target.value)}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">ID Cible</label>
            <input
              type="text"
              placeholder="ID exact de la cible..."
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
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
      </div>

      {/* Erreur */}
      {error && (
        <div className="p-3 text-xs rounded bg-error/10 border border-error/20 text-error">
          {error}
        </div>
      )}

      {/* Tableau d'audit */}
      <div className="rounded border border-border bg-background overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-background-secondary text-muted uppercase text-[10px] tracking-wider font-semibold">
                <th className="py-2.5 px-3">Date (UTC)</th>
                <th className="py-2.5 px-3">Administrateur</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Cible</th>
                <th className="py-2.5 px-3">Motif d&apos;audit</th>
                <th className="py-2.5 px-3">Origine (IP)</th>
                <th className="py-2.5 px-3 text-right">Diff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted">
                    Chargement de la piste d&apos;audit...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted">
                    Aucune action d&apos;audit trouvée pour ces filtres.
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
                        <td className="py-2.5 px-3 font-mono text-[11px] text-muted whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString("fr-FR")}
                        </td>

                        <td className="py-2.5 px-3 font-medium text-ink">
                          <div>{log.adminName}</div>
                          <div className="text-[10px] text-muted font-mono">{log.adminEmail}</div>
                        </td>

                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-background-secondary border border-border text-ink">
                            {log.action}
                          </span>
                        </td>

                        <td className="py-2.5 px-3 font-mono text-[11px]">
                          <span className="text-muted">{log.targetType}</span>
                          <span className="text-ink ml-1 font-semibold">#{log.targetId.slice(0, 10)}</span>
                        </td>

                        <td className="py-2.5 px-3 max-w-xs truncate text-ink">
                          {log.reason || <span className="text-muted italic">Aucun motif</span>}
                        </td>

                        <td className="py-2.5 px-3 font-mono text-[11px] text-muted whitespace-nowrap">
                          {log.ipAddress || "-"}
                        </td>

                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpand(log.id);
                            }}
                            className="p-1 rounded text-muted hover:text-ink hover:bg-background-secondary transition-colors"
                            title={isExpanded ? "Replier" : "Voir le diff avant / après"}
                          >
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </td>
                      </tr>

                      {/* Panneau de diff lisible */}
                      {isExpanded && (
                        <tr className="bg-background-secondary/20 border-b border-border">
                          <td colSpan={7} className="p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pb-2 border-b border-border">
                              <div className="flex items-center space-x-4">
                                <span className="text-muted">
                                  ID Audit : <span className="font-mono text-ink">{log.id}</span>
                                </span>
                                <span className="text-muted">
                                  Rôle admin : <span className="font-mono text-ink">{log.adminRole}</span>
                                </span>
                              </div>
                              <div className="text-muted font-mono text-[11px] truncate max-w-md">
                                User-Agent : {log.userAgent || "N/A"}
                              </div>
                            </div>

                            <div className="rounded border border-border bg-background p-3">
                              <h4 className="text-xs font-semibold text-ink mb-2">
                                Différences d&apos;état (Avant vs Après) :
                              </h4>
                              {renderStateDiff(log.previousState, log.newState)}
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

        {/* Pied de tableau avec pagination par curseur */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-background-secondary/50 text-xs text-muted">
          <div>
            Total : <span className="font-medium text-ink tabular-nums">{total}</span> actions consignées
          </div>
          {nextCursor && (
            <button
              onClick={() => fetchLogs(true)}
              disabled={loadingMore}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded border border-border bg-background text-ink hover:bg-background-secondary disabled:opacity-40"
            >
              {loadingMore && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>Charger les actions suivantes</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
