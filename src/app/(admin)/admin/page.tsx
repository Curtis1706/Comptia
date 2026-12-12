"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Building2,
  Users,
  Receipt,
  CheckCircle,
  TrendingUp,
  AlertTriangle,
  RefreshCw,
  Clock,
  ArrowRight,
  ShieldAlert,
  CreditCard,
  Activity,
  Layers,
} from "lucide-react";
import { StatCard } from "@/components/admin/StatCard";
import { Button } from "@/components/ui/button";

interface AlertItem {
  id: string;
  severity: "critical" | "warning";
  kind: string;
  message: string;
  count?: number;
  href: string;
}

interface OverviewData {
  liveCompanies: number;
  signups: {
    today: number;
    last7d: number;
    last30d: number;
    series30d: { date: string; count: number }[];
  };
  invoices24h: {
    total: number;
    normalized: number;
    awaiting_manual_normalization: number;
    verification_failed: number;
  };
  dgiSuccessRate24h: number | null;
  mrrXof: number;
  alerts: AlertItem[];
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  const loadMetrics = useCallback(async (fresh: boolean = false) => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/admin/metrics/overview${fresh ? "?fresh=true" : ""}`);
      const json = await res.json();
      if (json.success && json.data) {
        setData(json.data);
        const now = new Date();
        setLastUpdated(
          now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
        );
      }
    } catch (err) {
      console.error("Erreur lors de la récupération des métriques :", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
    // Rafraîchissement automatique toutes les 60 secondes
    const interval = setInterval(() => {
      loadMetrics();
    }, 60_000);
    return () => clearInterval(interval);
  }, [loadMetrics]);

  const maxSeriesCount = data?.signups.series30d
    ? Math.max(...data.signups.series30d.map((s) => s.count), 1)
    : 1;

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Supervision Générale</h1>
          <p className="text-sm text-muted">
            Vue consolidée des activités, de la santé e-MECeF et des flux financiers Ceilow.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {lastUpdated && (
            <span className="text-xs text-muted tabular-nums flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Mis à jour à {lastUpdated}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadMetrics(true)}
            disabled={isLoading}
            className="border-border text-xs gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Actualiser
          </Button>
        </div>
      </div>

      {/* Bannière d'alertes critiques */}
      {data?.alerts && data.alerts.length > 0 && (
        <div className="space-y-2">
          {data.alerts.map((alert) => {
            const isCritical = alert.severity === "critical";
            return (
              <div
                key={alert.id}
                className={`flex items-start justify-between rounded-lg border p-4 text-xs transition-colors ${
                  isCritical
                    ? "border-destructive/40 bg-destructive/15 text-destructive-deep dark:text-error"
                    : "border-warning/40 bg-warning/15 text-warning-deep dark:text-warning"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold uppercase tracking-wider mr-2">
                      [{isCritical ? "Alerte Critique" : "Avertissement"}]
                    </span>
                    <span>{alert.message}</span>
                  </div>
                </div>

                <Link
                  href={alert.href}
                  className="ml-4 shrink-0 font-medium underline inline-flex items-center gap-1 hover:opacity-80"
                >
                  Intervenir
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            );
          })}
        </div>
      )}

      {/* Grille principale de StatCard */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {/* 1. Live Companies */}
        <StatCard
          title="Entreprises actives en direct"
          value={data?.liveCompanies ?? 0}
          subtitle="Dernière activité <= 15 min"
          icon={<Building2 className="h-4 w-4" />}
          variant="success"
        />

        {/* 2. Inscriptions */}
        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-2">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-medium">Inscriptions</span>
            <Users className="h-4 w-4 text-ink" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-ink tabular-nums">
              +{data?.signups.today ?? 0}
            </span>
            <span className="text-xs text-muted">aujourd'hui</span>
          </div>
          <div className="flex items-center justify-between text-2xs text-muted pt-1 border-t border-border/50 tabular-nums">
            <span>7 jours : <strong>{data?.signups.last7d ?? 0}</strong></span>
            <span>30 jours : <strong>{data?.signups.last30d ?? 0}</strong></span>
          </div>
        </div>

        {/* 3. Factures 24h */}
        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-2">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-medium">Factures (24 h)</span>
            <Receipt className="h-4 w-4 text-ink" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-ink tabular-nums">
            {data?.invoices24h.total ?? 0}
          </div>
          <div className="grid grid-cols-3 gap-1 text-3xs text-muted pt-1 border-t border-border/50 tabular-nums">
            <span className="text-success-deep font-semibold dark:text-success">
              {data?.invoices24h.normalized ?? 0} cert.
            </span>
            <span className="text-warning-deep font-semibold dark:text-warning">
              {data?.invoices24h.awaiting_manual_normalization ?? 0} att.
            </span>
            <span className="text-destructive-deep font-semibold dark:text-error">
              {data?.invoices24h.verification_failed ?? 0} éch.
            </span>
          </div>
        </div>

        {/* 4. Taux de succès DGI 24h */}
        <StatCard
          title="Taux de succès DGI (24 h)"
          value={
            data?.dgiSuccessRate24h !== null && data?.dgiSuccessRate24h !== undefined
              ? `${data.dgiSuccessRate24h}%`
              : "100%"
          }
          subtitle="Réponses HTTP 200 / total"
          icon={<CheckCircle className="h-4 w-4" />}
          variant={
            data?.dgiSuccessRate24h === null || (data?.dgiSuccessRate24h ?? 100) >= 95
              ? "success"
              : (data?.dgiSuccessRate24h ?? 0) >= 90
              ? "warning"
              : "error"
          }
        />

        {/* 5. MRR mensualisé */}
        <StatCard
          title="MRR Récurrent"
          value={
            data?.mrrXof !== undefined
              ? `${data.mrrXof.toLocaleString("fr-FR")} F`
              : "0 F"
          }
          subtitle="Somme des abonnements actifs"
          icon={<CreditCard className="h-4 w-4" />}
          variant="primary"
        />
      </div>

      {/* Mini-courbe / Histogramme des inscriptions sur 30 jours */}
      {data?.signups.series30d && (
        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-ink">Inscriptions des 30 derniers jours</h3>
              <p className="text-xs text-muted">Dynamique d'acquisition nette de nouveaux locataires.</p>
            </div>
            <span className="text-xs font-semibold text-ink tabular-nums">
              Total 30j : {data.signups.last30d} entreprise{data.signups.last30d > 1 ? "s" : ""}
            </span>
          </div>

          <div className="h-28 flex items-end gap-1 pt-2">
            {data.signups.series30d.map((s, idx) => {
              const heightPct = Math.round((s.count / maxSeriesCount) * 100);
              return (
                <div
                  key={s.date}
                  className="flex-1 flex flex-col items-center justify-end h-full group relative"
                >
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full mb-1 z-10 whitespace-nowrap bg-ink text-background text-3xs px-1.5 py-0.5 rounded pointer-events-none shadow font-mono">
                    {s.date} : {s.count}
                  </div>
                  <div
                    className="w-full bg-primary/80 hover:bg-primary transition-colors rounded-t"
                    style={{ height: `${Math.max(heightPct, s.count > 0 ? 8 : 2)}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-3xs text-muted font-mono pt-1 border-t border-border/40">
            <span>{data.signups.series30d[0]?.date}</span>
            <span>{data.signups.series30d[data.signups.series30d.length - 1]?.date}</span>
          </div>
        </div>
      )}

      {/* Raccourcis de navigation directe */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/admin/companies"
          className="p-4 rounded-xl border border-border bg-background-secondary hover:border-primary/50 transition-colors group flex items-center justify-between"
        >
          <div className="space-y-1">
            <h4 className="text-xs font-semibold text-ink group-hover:text-primary transition-colors flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" />
              Répertoire Entreprises
            </h4>
            <p className="text-2xs text-muted">Suspendre, forcer les plans, prolonger les essais.</p>
          </div>
          <ArrowRight className="h-4 w-4 text-muted group-hover:text-primary transition-colors" />
        </Link>

        <Link
          href="/admin/users"
          className="p-4 rounded-xl border border-border bg-background-secondary hover:border-primary/50 transition-colors group flex items-center justify-between"
        >
          <div className="space-y-1">
            <h4 className="text-xs font-semibold text-ink group-hover:text-primary transition-colors flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              Gestion Utilisateurs
            </h4>
            <p className="text-2xs text-muted">Déconnexion de force, réinitialisation de mot de passe.</p>
          </div>
          <ArrowRight className="h-4 w-4 text-muted group-hover:text-primary transition-colors" />
        </Link>

        <Link
          href="/admin/mecef"
          className="p-4 rounded-xl border border-border bg-background-secondary hover:border-primary/50 transition-colors group flex items-center justify-between"
        >
          <div className="space-y-1">
            <h4 className="text-xs font-semibold text-ink group-hover:text-primary transition-colors flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5" />
              Régulation e-MECeF
            </h4>
            <p className="text-2xs text-muted">Retransmission unitaire et par lot des factures bloquées.</p>
          </div>
          <ArrowRight className="h-4 w-4 text-muted group-hover:text-primary transition-colors" />
        </Link>
      </div>
    </div>
  );
}
