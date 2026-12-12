"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Activity,
  Clock,
  Database,
  Layers,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Server,
  Zap,
  Info,
} from "lucide-react";

interface LatencyData {
  range: "24h" | "7d";
  global: {
    totalRequests: number;
    errors5xx: number;
    errorRate5xx: number;
    p50: number;
    p95: number;
    p99: number;
    avgDurationMs: number;
  };
  timeline: Array<{
    hour: string;
    requestsCount: number;
    avgDurationMs: number;
    p95Ms: number;
    errors5xx: number;
  }>;
}

interface SlowestRouteItem {
  route: string;
  method: string;
  totalCalls: number;
  avgDurationMs: number;
  p95Ms: number;
  maxDurationMs: number;
  isBottleneck: boolean;
  distribution: {
    under100ms: number;
    between100And300ms: number;
    between300And1000ms: number;
    between1000And3000ms: number;
    over3000ms: number;
  };
}

interface DatabasePerformanceData {
  pool: {
    activeConnections: number;
    maxConnections: number;
    usagePercent: number;
    status: "ok" | "warning" | "critical";
  };
  slowQueriesSummary: Array<{
    model: string;
    operation: string;
    count: number;
    avgDurationMs: number;
    maxDurationMs: number;
  }>;
  recentSlowQueries: Array<{
    id: string;
    model: string | null;
    operation: string | null;
    durationMs: number;
    route: string | null;
    createdAt: string;
  }>;
}

interface QueuesPerformanceData {
  ocr: {
    status: "healthy" | "warning" | "critical";
    pending: number;
    processing: number;
    error: number;
    processed: number;
    oldestPendingAgeMinutes: number;
    oldestPendingDocId: string | null;
    stalled: boolean;
  };
  vatAndFiscalAlerts: {
    status: string;
    message: string;
  };
}

export default function PerformanceMonitoringPage() {
  const [range, setRange] = useState<"24h" | "7d">("24h");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [latency, setLatency] = useState<LatencyData | null>(null);
  const [slowestRoutes, setSlowestRoutes] = useState<SlowestRouteItem[]>([]);
  const [dbData, setDbData] = useState<DatabasePerformanceData | null>(null);
  const [queues, setQueues] = useState<QueuesPerformanceData | null>(null);

  const fetchAllMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [resLat, resSlow, resDb, resQueues] = await Promise.all([
        fetch(`/api/admin/performance/latency?range=${range}`, { credentials: "include" }),
        fetch(`/api/admin/performance/slowest?range=${range}`, { credentials: "include" }),
        fetch("/api/admin/performance/database", { credentials: "include" }),
        fetch("/api/admin/performance/queues", { credentials: "include" }),
      ]);

      const [jsonLat, jsonSlow, jsonDb, jsonQueues] = await Promise.all([
        resLat.json(),
        resSlow.json(),
        resDb.json(),
        resQueues.json(),
      ]);

      if (jsonLat.success) setLatency(jsonLat.data);
      if (jsonSlow.success) setSlowestRoutes(jsonSlow.data.items || []);
      if (jsonDb.success) setDbData(jsonDb.data);
      if (jsonQueues.success) setQueues(jsonQueues.data);
    } catch (err: any) {
      setError(err.message || "Erreur lors du chargement des indicateurs de performance.");
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    fetchAllMetrics();
  }, [fetchAllMetrics]);

  // Seuils visuels pour les percentiles
  const getP95BadgeClass = (p95: number) => {
    if (p95 > 3000) return "text-destructive-deep dark:text-error";
    if (p95 > 1000) return "text-warning-deep dark:text-warning";
    return "text-ink";
  };

  // Seuils visuels pour le pool de connexions
  const getPoolStatusClass = (usage: number) => {
    if (usage > 90) return "text-destructive-deep dark:text-error";
    if (usage > 70) return "text-warning-deep dark:text-warning";
    return "text-success-deep dark:text-success";
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Monitoring des Performances
          </h1>
          <p className="text-sm text-muted mt-1">
            Latence des requêtes, distribution percentiles, charge base de données et santé des files asynchrones.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          {/* Sélecteur de période */}
          <div className="flex rounded border border-border bg-background p-0.5 text-xs">
            <button
              onClick={() => setRange("24h")}
              className={`px-3 py-1 rounded transition-colors font-medium ${
                range === "24h"
                  ? "bg-primary text-ink"
                  : "text-muted hover:text-ink"
              }`}
            >
              Dernières 24 h
            </button>
            <button
              onClick={() => setRange("7d")}
              className={`px-3 py-1 rounded transition-colors font-medium ${
                range === "7d"
                  ? "bg-primary text-ink"
                  : "text-muted hover:text-ink"
              }`}
            >
              Derniers 7 jours
            </button>
          </div>

          <button
            onClick={() => fetchAllMetrics()}
            disabled={loading}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium rounded bg-background border border-border text-ink hover:bg-background-secondary transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 text-xs rounded bg-error/10 border border-error/20 text-error">
          {error}
        </div>
      )}

      {/* Cartes KPI Latence */}
      {latency && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded border border-border bg-background">
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="font-medium">Médiane (p50)</span>
              <span title="50% des requêtes s'exécutent sous cette durée">
                <Info className="w-3.5 h-3.5 text-muted" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono text-ink tabular-nums mt-1">
              {latency.global.p50} ms
            </div>
            <div className="text-[11px] text-muted mt-1">
              Moyenne : {latency.global.avgDurationMs} ms ({latency.global.totalRequests.toLocaleString("fr-FR")} requêtes)
            </div>
          </div>

          <div className="p-4 rounded border border-border bg-background">
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="font-medium">Percentile 95 (p95)</span>
              <span title="95% des requêtes s'exécutent sous cette durée">
                <Info className="w-3.5 h-3.5 text-muted" />
              </span>
            </div>
            <div
              className={`text-2xl font-bold font-mono tabular-nums mt-1 ${getP95BadgeClass(
                latency.global.p95
              )}`}
            >
              {latency.global.p95} ms
            </div>
            <div className="text-[11px] text-muted mt-1">
              Seuil normal &lt; 1000 ms, alerte critique &gt; 3000 ms
            </div>
          </div>

          <div className="p-4 rounded border border-border bg-background">
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="font-medium">Percentile 99 (p99)</span>
              <span title="Latence maximale subie par les 1% de requêtes les plus lentes">
                <Info className="w-3.5 h-3.5 text-muted" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono text-ink tabular-nums mt-1">
              {latency.global.p99} ms
            </div>
            <div className="text-[11px] text-muted mt-1">Pics de latence extrême</div>
          </div>

          <div className="p-4 rounded border border-border bg-background">
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="font-medium">Taux d&apos;Erreurs 5xx</span>
              <span title="Proportion des requêtes en code HTTP 500+">
                <Info className="w-3.5 h-3.5 text-muted" />
              </span>
            </div>
            <div
              className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                latency.global.errorRate5xx > 1 ? "text-error" : "text-ink"
              }`}
            >
              {latency.global.errorRate5xx} %
            </div>
            <div className="text-[11px] text-muted mt-1">
              {latency.global.errors5xx} erreurs serveur au total
            </div>
          </div>
        </div>
      )}

      {/* Top 10 des Routes les Plus Lentes & Histogramme de Distribution */}
      <div className="rounded border border-border bg-background overflow-hidden">
        <div className="px-4 py-3 bg-background-secondary border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wider">
              Top 10 des routes les plus lentes (trié par p95)
            </h3>
            <p className="text-[11px] text-muted mt-0.5">
              Distribution par tranches de latence : &lt;100ms, 100-300ms, 300-1000ms, 1-3s, &gt;3s.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border text-muted bg-background font-medium">
                <th className="py-2.5 px-3">Méthode & Route</th>
                <th className="py-2.5 px-3 text-right">Appels</th>
                <th className="py-2.5 px-3 text-right">Moyenne</th>
                <th className="py-2.5 px-3 text-right">p95</th>
                <th className="py-2.5 px-3 text-right">Max</th>
                <th className="py-2.5 px-3 w-56">Distribution</th>
                <th className="py-2.5 px-3 text-center">Goulot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono text-[11px]">
              {slowestRoutes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-muted font-sans text-xs">
                    Aucune mesure de route enregistrée pour cette période.
                  </td>
                </tr>
              ) : (
                slowestRoutes.map((row, idx) => {
                  const dist = row.distribution;
                  const total = Math.max(1, row.totalCalls);

                  const pctUnder100 = (dist.under100ms / total) * 100;
                  const pct100to300 = (dist.between100And300ms / total) * 100;
                  const pct300to1000 = (dist.between300And1000ms / total) * 100;
                  const pct1000to3000 = (dist.between1000And3000ms / total) * 100;
                  const pctOver3000 = (dist.over3000ms / total) * 100;

                  return (
                    <tr key={`${row.method}-${row.route}-${idx}`} className="hover:bg-background-secondary/40">
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-ink mr-1.5">{row.method}</span>
                        <span className="text-muted">{row.route}</span>
                      </td>

                      <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-ink">
                        {row.totalCalls.toLocaleString("fr-FR")}
                      </td>

                      <td className="py-2.5 px-3 text-right tabular-nums text-muted">
                        {row.avgDurationMs} ms
                      </td>

                      <td
                        className={`py-2.5 px-3 text-right tabular-nums font-bold ${getP95BadgeClass(
                          row.p95Ms
                        )}`}
                      >
                        {row.p95Ms} ms
                      </td>

                      <td className="py-2.5 px-3 text-right tabular-nums text-muted">
                        {row.maxDurationMs} ms
                      </td>

                      <td className="py-2.5 px-3">
                        {/* Histogramme de distribution à 5 couleurs */}
                        <div
                          className="w-full h-3 rounded-full overflow-hidden flex bg-background-secondary border border-border"
                          title={`<100ms: ${dist.under100ms} | 100-300ms: ${dist.between100And300ms} | 300-1s: ${dist.between300And1000ms} | 1-3s: ${dist.between1000And3000ms} | >3s: ${dist.over3000ms}`}
                        >
                          <div style={{ width: `${pctUnder100}%` }} className="bg-success/70" />
                          <div style={{ width: `${pct100to300}%` }} className="bg-primary/70" />
                          <div style={{ width: `${pct300to1000}%` }} className="bg-warning/70" />
                          <div style={{ width: `${pct1000to3000}%` }} className="bg-error/60" />
                          <div style={{ width: `${pctOver3000}%` }} className="bg-error" />
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-center font-sans">
                        {row.isBottleneck ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-error/15 text-error">
                            Goulot
                          </span>
                        ) : (
                          <span className="text-muted text-[10px]">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Panneau Base de Données & Files Asynchrones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Base de données : Pool PostgreSQL & Requêtes Lentes */}
        <div className="space-y-4">
          <div className="rounded border border-border bg-background p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center space-x-2">
                <Database className="w-4 h-4 text-muted" />
                <h3 className="text-xs font-semibold text-ink uppercase tracking-wider">
                  Pool de Connexions PostgreSQL
                </h3>
              </div>
              {dbData && (
                <span
                  className={`text-xs font-mono font-bold ${getPoolStatusClass(
                    dbData.pool.usagePercent
                  )}`}
                >
                  {dbData.pool.usagePercent}% utilisé
                </span>
              )}
            </div>

            {dbData ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">Connexions actives / max</span>
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {dbData.pool.activeConnections} / {dbData.pool.maxConnections}
                  </span>
                </div>

                {/* Jauge visuelle */}
                <div className="w-full h-2.5 rounded-full overflow-hidden bg-background-secondary border border-border">
                  <div
                    style={{ width: `${dbData.pool.usagePercent}%` }}
                    className={`h-full transition-all ${
                      dbData.pool.usagePercent > 90
                        ? "bg-error"
                        : dbData.pool.usagePercent > 70
                        ? "bg-warning"
                        : "bg-success"
                    }`}
                  />
                </div>

                <div className="text-[11px] text-muted">
                  Seuils d&apos;alerte : &gt; 70% avertissement, &gt; 90% saturation critique du pool.
                </div>
              </div>
            ) : (
              <div className="text-xs text-muted italic">Lecture du pool en cours...</div>
            )}
          </div>

          {/* Requêtes Lentes Récemment Consignées */}
          <div className="rounded border border-border bg-background p-4 space-y-3">
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wider text-muted">
              Top des requêtes lentes récentes (&gt; 200 ms)
            </h3>

            {dbData?.slowQueriesSummary.length === 0 ? (
              <div className="py-4 text-center text-xs text-muted italic">
                Aucune requête lente consignée lors des dernières 24h.
              </div>
            ) : (
              <div className="space-y-1.5 text-xs font-mono max-h-52 overflow-y-auto">
                {dbData?.slowQueriesSummary.map((q, idx) => (
                  <div
                    key={`${q.model}-${q.operation}-${idx}`}
                    className="flex items-center justify-between py-1 px-2 rounded bg-background-secondary border border-border"
                  >
                    <div>
                      <span className="font-bold text-ink">{q.model}</span>
                      <span className="text-muted ml-1">.{q.operation}</span>
                    </div>
                    <div className="flex items-center space-x-3 tabular-nums">
                      <span className="text-muted">{q.count} fois</span>
                      <span className="text-error font-semibold">Max: {q.maxDurationMs} ms</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Files Asynchrones : OCR Document & TVA */}
        <div className="rounded border border-border bg-background p-4 space-y-5">
          <div className="flex items-center space-x-2 border-b border-border pb-3">
            <Layers className="w-4 h-4 text-muted" />
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wider">
              État des Files Asynchrones
            </h3>
          </div>

          {/* File 1 : Extraction OCR Document */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">
                1. Extraction OCR des Documents Locataires
              </span>
              {queues && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-medium ${
                    queues.ocr.status === "healthy"
                      ? "bg-success/15 text-ink"
                      : queues.ocr.status === "warning"
                      ? "bg-warning/15 text-ink"
                      : "bg-error/15 text-error font-bold"
                  }`}
                >
                  {queues.ocr.status === "healthy"
                    ? "OPÉRATIONNELLE"
                    : queues.ocr.status === "warning"
                    ? "RALENTISSEMENT"
                    : "BLOQUÉE / CRITIQUE"}
                </span>
              )}
            </div>

            {queues ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs font-mono">
                <div className="p-2 rounded bg-background-secondary border border-border">
                  <div className="text-[10px] text-muted">En attente</div>
                  <div className="font-bold text-ink tabular-nums mt-0.5">
                    {queues.ocr.pending}
                  </div>
                </div>

                <div className="p-2 rounded bg-background-secondary border border-border">
                  <div className="text-[10px] text-muted">En cours</div>
                  <div className="font-bold text-ink tabular-nums mt-0.5">
                    {queues.ocr.processing}
                  </div>
                </div>

                <div className="p-2 rounded bg-background-secondary border border-border">
                  <div className="text-[10px] text-muted">En échec</div>
                  <div className="font-bold text-error tabular-nums mt-0.5">
                    {queues.ocr.error}
                  </div>
                </div>

                <div className="p-2 rounded bg-background-secondary border border-border">
                  <div className="text-[10px] text-muted">Traités</div>
                  <div className="font-bold text-ink tabular-nums mt-0.5">
                    {queues.ocr.processed}
                  </div>
                </div>
              </div>
            ) : null}

            {queues && (
              <div className="text-xs flex items-center justify-between pt-1">
                <span className="text-muted">Plus vieux document en file :</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    queues.ocr.oldestPendingAgeMinutes > 30
                      ? "text-error"
                      : queues.ocr.oldestPendingAgeMinutes > 15
                      ? "text-warning"
                      : "text-ink"
                  }`}
                >
                  {queues.ocr.oldestPendingAgeMinutes} min (seuil alerte: &gt; 15 min)
                </span>
              </div>
            )}
          </div>

          {/* File 2 : TVA & Alertes Fiscales */}
          <div className="space-y-2 pt-3 border-t border-border">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">
                2. Déclarations TVA & Alertes Fiscales
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-background-secondary border border-border text-muted">
                NOT_INSTRUMENTED
              </span>
            </div>

            <div className="p-3 rounded bg-background-secondary border border-border text-xs text-muted space-y-1">
              <p>{queues?.vatAndFiscalAlerts.message}</p>
              <p className="text-[11px] italic">
                Ce module ne requiert pas de file externe d&apos;arrière-plan asynchrone pour son exécution en production.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
