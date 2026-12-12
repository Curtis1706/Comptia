"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  AlertOctagon,
  Search,
  Filter,
  RefreshCw,
  Clock,
  ArrowUpDown,
  Building2,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";

interface ErrorGroupSummary {
  id: string;
  fingerprint: string;
  title: string;
  status: "nouveau" | "en_cours" | "resolu" | "ignore";
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  resolvedByAdminId: string | null;
  companiesCount: number;
}

export default function ErrorGroupsPage() {
  const [groups, setGroups] = useState<ErrorGroupSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtres
  const [status, setStatus] = useState<string>("");
  const [q, setQ] = useState("");
  const [sortBy, setSortBy] = useState<"last_seen_at" | "occurrences">("last_seen_at");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
        sortBy,
        sortDir,
      });
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());

      const res = await fetch(`/api/admin/errors?${params.toString()}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Impossible de charger les groupes d'erreurs.");
      }
      setGroups(json.data.items);
      setTotal(json.data.total);
      setTotalPages(json.data.totalPages);
    } catch (err: any) {
      setError(err.message || "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, status, q, sortBy, sortDir]);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const getStatusBadge = (st: string) => {
    switch (st) {
      case "nouveau":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-error/15 text-error">
            Nouveau
          </span>
        );
      case "en_cours":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-warning/15 text-ink">
            En cours
          </span>
        );
      case "resolu":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-success/15 text-ink">
            Résolu
          </span>
        );
      case "ignore":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-background-secondary border border-border text-muted">
            Ignoré
          </span>
        );
      default:
        return <span className="text-muted text-[11px]">{st}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Erreurs Regroupées</h1>
          <p className="text-sm text-muted mt-1">
            Détection automatique et agrégation par cause racine (empreinte normalisée SHA-256).
          </p>
        </div>
        <button
          onClick={() => fetchGroups()}
          disabled={loading}
          className="inline-flex items-center space-x-2 px-3 py-2 text-xs font-medium rounded bg-background border border-border text-ink hover:bg-background-secondary transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Filtres & Tri */}
      <div className="p-4 rounded border border-border bg-background space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-muted mb-1">Recherche par titre</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted" />
              <input
                type="text"
                placeholder="Message d'erreur, exception..."
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                className="w-full text-xs pl-8 pr-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Statut</label>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Tous les statuts</option>
              <option value="nouveau">Nouveau</option>
              <option value="en_cours">En cours</option>
              <option value="resolu">Résolu</option>
              <option value="ignore">Ignoré</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Trier par</label>
            <select
              value={`${sortBy}-${sortDir}`}
              onChange={(e) => {
                const [sb, sd] = e.target.value.split("-") as [
                  "last_seen_at" | "occurrences",
                  "desc" | "asc"
                ];
                setSortBy(sb);
                setSortDir(sd);
                setPage(1);
              }}
              className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="last_seen_at-desc">Dernière détection (récent)</option>
              <option value="occurrences-desc">Fréquence (plus d&apos;occurrences)</option>
              <option value="last_seen_at-asc">Première détection (ancien)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Erreur */}
      {error && (
        <div className="p-3 text-xs rounded bg-error/10 border border-error/20 text-error">
          {error}
        </div>
      )}

      {/* Tableau des erreurs */}
      <div className="rounded border border-border bg-background overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-background-secondary text-muted uppercase text-[10px] tracking-wider font-semibold">
                <th className="py-2.5 px-3">Statut</th>
                <th className="py-2.5 px-3">Titre de l&apos;erreur</th>
                <th className="py-2.5 px-3 text-right">Occurrences</th>
                <th className="py-2.5 px-3">Entreprises</th>
                <th className="py-2.5 px-3">Première vue</th>
                <th className="py-2.5 px-3">Dernière vue</th>
                <th className="py-2.5 px-3 text-right">Détail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && groups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted">
                    Chargement des groupes d&apos;erreurs...
                  </td>
                </tr>
              ) : groups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted">
                    Aucun groupe d&apos;erreur trouvé.
                  </td>
                </tr>
              ) : (
                groups.map((group) => (
                  <tr
                    key={group.id}
                    className="hover:bg-background-secondary/40 transition-colors"
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {getStatusBadge(group.status)}
                    </td>

                    <td className="py-2.5 px-3 max-w-md">
                      <Link
                        href={`/admin/errors/${group.id}`}
                        className="font-medium text-ink hover:text-primary transition-colors block truncate"
                        title={group.title}
                      >
                        {group.title}
                      </Link>
                      <span className="font-mono text-[10px] text-muted truncate block">
                        SHA: {group.fingerprint.slice(0, 16)}...
                      </span>
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-ink tabular-nums whitespace-nowrap">
                      {group.occurrences.toLocaleString("fr-FR")}
                    </td>

                    <td className="py-2.5 px-3 font-mono text-muted whitespace-nowrap">
                      <span className="inline-flex items-center space-x-1">
                        <Building2 className="w-3.5 h-3.5 text-muted" />
                        <span className="font-semibold text-ink tabular-nums">{group.companiesCount}</span>
                      </span>
                    </td>

                    <td className="py-2.5 px-3 font-mono text-[11px] text-muted whitespace-nowrap">
                      {new Date(group.firstSeenAt).toLocaleDateString("fr-FR")}
                    </td>

                    <td className="py-2.5 px-3 font-mono text-[11px] text-muted whitespace-nowrap">
                      {new Date(group.lastSeenAt).toLocaleString("fr-FR")}
                    </td>

                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <Link
                        href={`/admin/errors/${group.id}`}
                        className="inline-flex items-center space-x-1 px-2.5 py-1 rounded bg-background border border-border text-ink hover:bg-background-secondary transition-colors text-[11px]"
                      >
                        <span>Diagnostiquer</span>
                        <ExternalLink className="w-3 h-3 text-muted" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-background-secondary/50 text-xs text-muted">
          <div>
            Total : <span className="font-medium text-ink tabular-nums">{total}</span> groupes d&apos;erreurs distincts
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
    </div>
  );
}
