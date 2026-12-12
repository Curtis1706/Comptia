"use client";

import React, { useState, useEffect, useCallback, use } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  RefreshCw,
  Building2,
  Calendar,
  Clock,
  CheckCircle2,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  FileCode,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";

interface ErrorDetail {
  id: string;
  fingerprint: string;
  title: string;
  sampleStack: string | null;
  status: "nouveau" | "en_cours" | "resolu" | "ignore";
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  resolvedByAdminId: string | null;
  impactedCompanies: Array<{
    companyId: string | null;
    companyName: string | null;
    companyIfu: string | null;
    occurrencesCount: number;
  }>;
  timeline24h: Array<{ hour: string; count: number }>;
  recentOccurrences: Array<{
    id: string;
    companyId: string | null;
    userId: string | null;
    route: string | null;
    createdAt: string;
  }>;
}

export default function ErrorGroupDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const [detail, setDetail] = useState<ErrorDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Stack trace repliable & copie
  const [stackExpanded, setStackExpanded] = useState(true);
  const [stackCopied, setStackCopied] = useState(false);

  // Changement de statut
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [targetStatus, setTargetStatus] = useState<string>("en_cours");
  const [statusNote, setStatusNote] = useState("");
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/errors/${id}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Impossible de charger les détails de l'erreur.");
      }
      setDetail(json.data);
    } catch (err: any) {
      setError(err.message || "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleCopyStack = async () => {
    if (!detail?.sampleStack) return;
    try {
      await navigator.clipboard.writeText(detail.sampleStack);
      setStackCopied(true);
      setTimeout(() => setStackCopied(false), 2000);
    } catch {
      // Ignorer
    }
  };

  const handleStatusUpdate = async () => {
    setStatusLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/errors/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          status: targetStatus,
          note: statusNote.trim() || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de mise à jour du statut.");
      }

      setStatusSuccess("Statut mis à jour avec succès et consigné dans l'audit.");
      setTimeout(() => {
        setStatusModalOpen(false);
        setStatusNote("");
        setStatusSuccess(null);
        fetchDetail();
      }, 1000);
    } catch (err: any) {
      setError(err.message || "Erreur lors du changement de statut.");
    } finally {
      setStatusLoading(false);
    }
  };

  if (loading && !detail) {
    return (
      <div className="py-12 text-center text-xs text-muted">
        Chargement du groupe d&apos;erreurs #{id}...
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="space-y-4">
        <Link
          href="/admin/errors"
          className="inline-flex items-center space-x-1 text-xs text-muted hover:text-ink"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Retour à la liste des erreurs</span>
        </Link>
        <div className="p-4 rounded bg-error/10 border border-error/20 text-error text-xs">
          {error}
        </div>
      </div>
    );
  }

  if (!detail) return null;

  return (
    <div className="space-y-6">
      {/* Fil d'Ariane & En-tête */}
      <div className="space-y-2">
        <Link
          href="/admin/errors"
          className="inline-flex items-center space-x-1 text-xs text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Retour aux erreurs regroupées</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pt-1">
          <div>
            <div className="flex items-center space-x-3">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium font-mono ${
                  detail.status === "nouveau"
                    ? "bg-error/15 text-error font-bold"
                    : detail.status === "en_cours"
                    ? "bg-warning/15 text-ink"
                    : detail.status === "resolu"
                    ? "bg-success/15 text-ink"
                    : "bg-background-secondary border border-border text-muted"
                }`}
              >
                {detail.status.toUpperCase()}
              </span>

              <span className="text-xs font-mono text-muted">
                Empreinte : {detail.fingerprint.slice(0, 16)}...
              </span>
            </div>

            <h1 className="text-xl font-bold tracking-tight text-ink mt-1 break-words">
              {detail.title}
            </h1>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={() => {
                setTargetStatus(
                  detail.status === "resolu" ? "nouveau" : detail.status === "nouveau" ? "en_cours" : "resolu"
                );
                setStatusModalOpen(true);
              }}
              className="px-3 py-1.5 text-xs font-medium rounded bg-primary text-ink hover:bg-primary/90 transition-colors shadow-sm"
            >
              Changer le statut
            </button>

            <button
              onClick={() => fetchDetail()}
              className="p-1.5 rounded border border-border bg-background text-ink hover:bg-background-secondary transition-colors"
              title="Actualiser"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Cartes KPI Synthétiques */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded border border-border bg-background">
          <div className="text-xs font-medium text-muted">Total Occurrences</div>
          <div className="text-2xl font-bold text-ink tabular-nums mt-1 font-mono">
            {detail.occurrences.toLocaleString("fr-FR")}
          </div>
          <div className="text-[11px] text-muted mt-1">Cumul depuis la première détection</div>
        </div>

        <div className="p-4 rounded border border-border bg-background">
          <div className="text-xs font-medium text-muted">Entreprises Impactées</div>
          <div className="text-2xl font-bold text-ink tabular-nums mt-1 font-mono">
            {detail.impactedCompanies.length}
          </div>
          <div className="text-[11px] text-muted mt-1">Locataires touchés distincts</div>
        </div>

        <div className="p-4 rounded border border-border bg-background">
          <div className="text-xs font-medium text-muted">Première Détection</div>
          <div className="text-sm font-semibold text-ink mt-1 font-mono">
            {new Date(detail.firstSeenAt).toLocaleString("fr-FR")}
          </div>
          <div className="text-[11px] text-muted mt-1">Date d&apos;apparition initiale</div>
        </div>

        <div className="p-4 rounded border border-border bg-background">
          <div className="text-xs font-medium text-muted">Dernière Détection</div>
          <div className="text-sm font-semibold text-ink mt-1 font-mono">
            {new Date(detail.lastSeenAt).toLocaleString("fr-FR")}
          </div>
          <div className="text-[11px] text-muted mt-1">Occurrence la plus récente</div>
        </div>
      </div>

      {/* Stack Trace d'Exemple */}
      <div className="rounded border border-border bg-background overflow-hidden">
        <div
          className="flex items-center justify-between px-4 py-3 bg-background-secondary border-b border-border cursor-pointer select-none"
          onClick={() => setStackExpanded(!stackExpanded)}
        >
          <div className="flex items-center space-x-2 text-xs font-semibold text-ink">
            <FileCode className="w-4 h-4 text-muted" />
            <span>Trace de la pile d&apos;exécution (Stack Trace Normalisée)</span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleCopyStack();
              }}
              className="inline-flex items-center space-x-1 px-2 py-1 text-[11px] rounded bg-background hover:bg-background-secondary border border-border text-ink"
            >
              {stackCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-success" />
                  <span className="text-success font-medium">Copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-muted" />
                  <span>Copier la stack</span>
                </>
              )}
            </button>

            {stackExpanded ? (
              <ChevronUp className="w-4 h-4 text-muted" />
            ) : (
              <ChevronDown className="w-4 h-4 text-muted" />
            )}
          </div>
        </div>

        {stackExpanded && (
          <div className="p-4 bg-background-secondary/30">
            {detail.sampleStack ? (
              <pre className="p-3 text-[11px] text-ink font-mono whitespace-pre-wrap rounded bg-background border border-border overflow-x-auto leading-relaxed max-h-96">
                {detail.sampleStack}
              </pre>
            ) : (
              <div className="text-xs text-muted italic">Aucune stack trace capturée.</div>
            )}
          </div>
        )}
      </div>

      {/* Fréquence 24h & Répartition Entreprises */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Activité 24h */}
        <div className="rounded border border-border bg-background p-4 space-y-3">
          <h3 className="text-xs font-semibold text-ink uppercase tracking-wider text-muted">
            Activité des dernières 24 heures
          </h3>

          {detail.timeline24h.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted italic">
              Aucune occurrence enregistrée lors des 24 dernières heures.
            </div>
          ) : (
            <div className="space-y-1.5 text-xs font-mono max-h-60 overflow-y-auto">
              {detail.timeline24h.map((slot) => (
                <div
                  key={slot.hour}
                  className="flex items-center justify-between py-1 px-2 rounded hover:bg-background-secondary/40"
                >
                  <span className="text-muted">
                    {new Date(slot.hour).toLocaleTimeString("fr-FR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-ink tabular-nums">{slot.count}</span>
                    <span className="text-[10px] text-muted">occ.</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Entreprises Impactées */}
        <div className="rounded border border-border bg-background p-4 space-y-3">
          <h3 className="text-xs font-semibold text-ink uppercase tracking-wider text-muted">
            Locataires / Entreprises les plus impactés
          </h3>

          {detail.impactedCompanies.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted italic">
              Aucune entreprise spécifique identifiée pour ces occurrences.
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              {detail.impactedCompanies.map((comp, idx) => (
                <div
                  key={comp.companyId || idx}
                  className="flex items-center justify-between py-1.5 px-2.5 rounded bg-background-secondary border border-border"
                >
                  <div>
                    <div className="font-semibold text-ink">
                      {comp.companyName || "Système global"}
                    </div>
                    {comp.companyIfu && (
                      <div className="text-[10px] text-muted font-mono">IFU: {comp.companyIfu}</div>
                    )}
                  </div>
                  <div className="font-mono font-semibold text-ink tabular-nums">
                    {comp.occurrencesCount} occ.
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 20 Dernières Occurrences Individuelles */}
      <div className="rounded border border-border bg-background overflow-hidden">
        <div className="px-4 py-3 bg-background-secondary border-b border-border">
          <h3 className="text-xs font-semibold text-ink uppercase tracking-wider text-muted">
            20 dernières occurrences individuelles
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border text-muted font-medium bg-background">
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Route / URL</th>
                <th className="py-2 px-3">Entreprise</th>
                <th className="py-2 px-3">Utilisateur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono text-[11px]">
              {detail.recentOccurrences.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-muted font-sans">
                    Aucune occurrence récente listée.
                  </td>
                </tr>
              ) : (
                detail.recentOccurrences.map((occ) => (
                  <tr key={occ.id} className="hover:bg-background-secondary/30">
                    <td className="py-2 px-3 text-muted whitespace-nowrap">
                      {new Date(occ.createdAt).toLocaleString("fr-FR")}
                    </td>
                    <td className="py-2 px-3 text-ink">{occ.route || "-"}</td>
                    <td className="py-2 px-3 text-muted">{occ.companyId || "-"}</td>
                    <td className="py-2 px-3 text-muted">{occ.userId || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modale de changement de statut */}
      {statusModalOpen && (
        <div className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded bg-background border border-border p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-ink">Modifier le statut de l&apos;erreur</h3>
            <p className="text-xs text-muted">
              Groupe #{detail.id.slice(0, 10)}. Cette action sera consignée dans la piste d&apos;audit.
            </p>

            {statusSuccess && (
              <div className="p-2.5 text-xs rounded bg-success/10 border border-success/20 text-ink">
                {statusSuccess}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-ink mb-1">Nouveau statut</label>
              <select
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value)}
                className="w-full text-xs p-2 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="nouveau">Nouveau</option>
                <option value="en_cours">En cours de traitement</option>
                <option value="resolu">Résolu</option>
                <option value="ignore">Ignoré (non bloquant)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink mb-1">
                Note / Explication (optionnelle)
              </label>
              <textarea
                rows={3}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Raison du changement de statut, correctif apporté..."
                className="w-full text-xs p-2.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setStatusModalOpen(false)}
                disabled={statusLoading}
                className="px-3 py-1.5 text-xs rounded border border-border text-ink hover:bg-background-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleStatusUpdate}
                disabled={statusLoading}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium rounded bg-primary text-ink hover:bg-primary/90 disabled:opacity-40"
              >
                {statusLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmer</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
