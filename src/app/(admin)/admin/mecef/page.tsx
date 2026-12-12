"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  KeyRound,
  RefreshCw,
  Send,
  AlertTriangle,
  CheckCircle,
  Clock,
  Building2,
  TrendingDown,
  Activity,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge, StatusVariant } from "@/components/admin/StatusBadge";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { useToast } from "@/components/ui/use-toast";

interface StuckInvoice {
  id: string;
  reference: string;
  company: {
    id: string;
    name: string;
    ifu: string;
  };
  total_ttc: number;
  mecef_status: string;
  created_at: string;
  age_hours: number;
  attempts_count: number;
  last_error: string | null;
}

export default function AdminMecefPage() {
  const { toast } = useToast();
  const [range, setRange] = useState<"24h" | "7d">("24h");
  const [stats, setStats] = useState<any>(null);
  const [stuckInvoices, setStuckInvoices] = useState<StuckInvoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Multi-sélection pour retry-batch
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchRetryOpen, setBatchRetryOpen] = useState(false);
  const [singleRetryId, setSingleRetryId] = useState<string | null>(null);
  const [singleRetryOpen, setSingleRetryOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [statsRes, stuckRes] = await Promise.all([
        fetch(`/api/admin/mecef/stats?range=${range}`),
        fetch("/api/admin/mecef/stuck"),
      ]);

      const statsJson = await statsRes.json();
      const stuckJson = await stuckRes.json();

      if (statsJson.success) setStats(statsJson.data);
      if (stuckJson.success) setStuckInvoices(stuckJson.data.items || []);
    } catch (err) {
      console.error(err);
      toast({
        title: "Erreur",
        description: "Impossible de charger les données e-MECeF",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [range, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleSelectAll = () => {
    if (selectedIds.length === stuckInvoices.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(stuckInvoices.map((i) => i.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Retransmission unitaire
  const handleSingleRetry = async (reason: string) => {
    if (!singleRetryId) return;
    setActionLoading(true);
    try {
      const res = await fetch("/api/admin/mecef/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId: singleRetryId, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la retransmission");
      }
      toast({
        title: "Facture retransmise",
        description: json.message || "La facture a été certifiée avec succès par la DGI.",
      });
      setSingleRetryOpen(false);
      setSingleRetryId(null);
      await loadData();
    } catch (err: any) {
      toast({
        title: "Erreur de retransmission",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Retransmission groupée
  const handleBatchRetry = async (reason: string) => {
    if (selectedIds.length === 0) return;
    setActionLoading(true);
    try {
      const res = await fetch("/api/admin/mecef/retry-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceIds: selectedIds, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la retransmission groupée");
      }

      const { summary } = json.data;
      toast({
        title: "Lot traité",
        description: `${summary.normalized} normalisée(s), ${summary.still_failing} en échec, ${summary.skipped} ignorée(s).`,
      });
      setSelectedIds([]);
      setBatchRetryOpen(false);
      await loadData();
    } catch (err: any) {
      toast({
        title: "Erreur lot",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const maxBucketValue = stats?.hourly_distribution
    ? Math.max(...stats.hourly_distribution.map((b: any) => b.total), 1)
    : 1;

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">e-MECeF Régulation</h1>
          <p className="text-sm text-muted">
            Surveillance du flux de facturation certifiée DGI Bénin, diagnostic et retransmission des factures bloquées.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-border bg-background p-0.5 text-xs">
            <button
              onClick={() => setRange("24h")}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                range === "24h"
                  ? "bg-ink text-background"
                  : "text-muted hover:text-ink"
              }`}
            >
              24 heures
            </button>
            <button
              onClick={() => setRange("7d")}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                range === "7d"
                  ? "bg-ink text-background"
                  : "text-muted hover:text-ink"
              }`}
            >
              7 jours
            </button>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData()}
            disabled={isLoading}
            className="border-border text-xs gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Actualiser
          </Button>
        </div>
      </div>

      {/* Cartes compteurs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-1">
          <div className="flex items-center gap-2 text-muted text-xs">
            <CheckCircle className="h-4 w-4 text-success-deep dark:text-success" />
            Normalisées ({range})
          </div>
          <div className="text-2xl font-bold tracking-tight text-ink tabular-nums">
            {stats?.flows.normalized ?? 0}
          </div>
          <p className="text-2xs text-muted">Certifiées sans incident par la DGI</p>
        </div>

        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-1">
          <div className="flex items-center gap-2 text-muted text-xs">
            <Clock className="h-4 w-4 text-warning-deep dark:text-warning" />
            En attente manuelle
          </div>
          <div className="text-2xl font-bold tracking-tight text-warning-deep dark:text-warning tabular-nums">
            {stats?.flows.awaiting_manual_normalization ?? 0}
          </div>
          <p className="text-2xs text-muted">Nécessitent une régulation administrative</p>
        </div>

        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-1">
          <div className="flex items-center gap-2 text-muted text-xs">
            <AlertTriangle className="h-4 w-4 text-destructive-deep dark:text-error" />
            Échecs de vérification
          </div>
          <div className="text-2xl font-bold tracking-tight text-destructive-deep dark:text-error tabular-nums">
            {stats?.flows.verification_failed ?? 0}
          </div>
          <p className="text-2xs text-muted">Rejets techniques ou timeouts DGI</p>
        </div>

        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-1">
          <div className="flex items-center gap-2 text-muted text-xs">
            <TrendingDown className="h-4 w-4" />
            Taux de rejet DGI
          </div>
          <div className="text-2xl font-bold tracking-tight text-ink tabular-nums">
            {stats?.global_reject_rate !== null && stats?.global_reject_rate !== undefined
              ? `${stats.global_reject_rate}%`
              : "0%"}
          </div>
          <p className="text-2xs text-muted">Appels HTTP non-200 sur MecefLog</p>
        </div>
      </div>

      {/* Histogramme horaire sobre */}
      {stats?.hourly_distribution && (
        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-3">
          <h3 className="text-sm font-semibold text-ink">
            Distribution horaire des émissions DGI ({range})
          </h3>
          <p className="text-xs text-muted">
            Volume des appels émis vers les serveurs e-MECeF de la DGI et part des rejets.
          </p>

          <div className="h-40 flex items-end gap-1.5 pt-4">
            {stats.hourly_distribution.map((b: any, index: number) => {
              const heightPct = Math.round((b.total / maxBucketValue) * 100);
              const failedPct = b.total > 0 ? Math.round((b.failed / b.total) * 100) : 0;
              return (
                <div key={index} className="flex-1 flex flex-col items-center gap-1 group relative h-full justify-end">
                  {/* Tooltip simple au survol */}
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full mb-1 z-10 whitespace-nowrap bg-ink text-background text-2xs px-2 py-1 rounded pointer-events-none shadow">
                    {b.hour} : {b.total} appels ({b.failed} rejet{b.failed > 1 ? "s" : ""})
                  </div>
                  <div className="w-full bg-border rounded-t flex flex-col justify-end overflow-hidden" style={{ height: `${Math.max(heightPct, 4)}%` }}>
                    {b.failed > 0 && (
                      <div className="w-full bg-error" style={{ height: `${failedPct}%` }} />
                    )}
                    <div className="w-full bg-ink/70" style={{ height: `${100 - failedPct}%` }} />
                  </div>
                  <span className="text-3xs text-muted font-mono">{b.hour}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tableau Factures en souffrance */}
      <div className="rounded-xl border border-border bg-background-secondary overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Factures en souffrance ({stuckInvoices.length})
            </h3>
            <p className="text-xs text-muted">
              Factures nécessitant une retransmission ou confirmation auprès de la DGI.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {selectedIds.length > 0 && (
              <Button
                size="sm"
                onClick={() => setBatchRetryOpen(true)}
                className="bg-primary text-ink hover:bg-primary/90 text-xs font-semibold gap-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                Retransmettre la sélection ({selectedIds.length})
              </Button>
            )}
          </div>
        </div>

        {stuckInvoices.length === 0 ? (
          <div className="p-12 text-center text-xs text-muted space-y-2">
            <CheckCircle className="mx-auto h-8 w-8 text-success" />
            <div className="font-semibold text-ink text-sm">Toutes les factures sont synchronisées</div>
            <p>Aucune facture en attente de régulation ni en rejet sur la plateforme.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border text-muted font-medium bg-background/50">
                  <th className="p-3 w-10">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === stuckInvoices.length && stuckInvoices.length > 0}
                      onChange={toggleSelectAll}
                      className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5"
                    />
                  </th>
                  <th className="p-3">Référence</th>
                  <th className="p-3">Entreprise</th>
                  <th className="p-3 text-right">Montant TTC</th>
                  <th className="p-3">Statut e-MECeF</th>
                  <th className="p-3">Ancienneté</th>
                  <th className="p-3">Dernière erreur DGI</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {stuckInvoices.map((inv) => {
                  const isSelected = selectedIds.includes(inv.id);
                  return (
                    <tr key={inv.id} className={isSelected ? "bg-primary/5" : "hover:bg-background/40"}>
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(inv.id)}
                          className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5"
                        />
                      </td>
                      <td className="p-3 font-mono font-semibold text-ink">
                        {inv.reference}
                      </td>
                      <td className="p-3">
                        <Link
                          href={`/admin/companies/${inv.company.id}`}
                          className="font-medium text-ink hover:underline"
                        >
                          {inv.company.name}
                        </Link>
                        <div className="text-2xs text-muted font-mono">IFU: {inv.company.ifu}</div>
                      </td>
                      <td className="p-3 text-right font-mono font-semibold text-ink tabular-nums">
                        {inv.total_ttc.toLocaleString("fr-FR")} FCFA
                      </td>
                      <td className="p-3">
                        <StatusBadge
                          label={
                            inv.mecef_status === "awaiting_manual_normalization"
                              ? "En attente"
                              : "Échec"
                          }
                          variant={inv.mecef_status === "awaiting_manual_normalization" ? "warning" : "error"}
                        />
                      </td>
                      <td className="p-3 tabular-nums text-muted">
                        {inv.age_hours < 24
                          ? `${inv.age_hours} h`
                          : `${(inv.age_hours / 24).toFixed(1)} j`}
                      </td>
                      <td className="p-3 text-muted max-w-xs truncate font-mono text-2xs" title={inv.last_error || "Aucun détail"}>
                        {inv.last_error || "Erreur de transmission"}
                      </td>
                      <td className="p-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSingleRetryId(inv.id);
                            setSingleRetryOpen(true);
                          }}
                          className="h-7 text-xs border-border gap-1"
                        >
                          <Send className="h-3 w-3" />
                          Retransmettre
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Tableau de connectivité par entreprise */}
      {stats?.connectivity && stats.connectivity.length > 0 && (
        <div className="rounded-xl border border-border bg-background-secondary overflow-hidden">
          <div className="p-4 border-b border-border">
            <h3 className="text-sm font-semibold text-ink">Statut de connectivité DGI par entreprise</h3>
            <p className="text-xs text-muted">Vérification de l'assignation des NIM et validité machine.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border text-muted font-medium bg-background/50">
                  <th className="p-3">Entreprise</th>
                  <th className="p-3">IFU</th>
                  <th className="p-3">NIM Masqué</th>
                  <th className="p-3">Mode</th>
                  <th className="p-3">Statut Jeton Machine</th>
                  <th className="p-3 text-right">Dernière activité</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {stats.connectivity.map((c: any) => (
                  <tr key={c.id} className="hover:bg-background/40">
                    <td className="p-3 font-medium text-ink">
                      <Link href={`/admin/companies/${c.id}`} className="hover:underline">
                        {c.name}
                      </Link>
                    </td>
                    <td className="p-3 font-mono text-muted tabular-nums">{c.ifu}</td>
                    <td className="p-3 font-mono font-medium text-ink">
                      {c.nim_masked || <span className="text-muted italic">Non configuré</span>}
                    </td>
                    <td className="p-3 capitalize text-muted">{c.mode}</td>
                    <td className="p-3">
                      <StatusBadge
                        label={c.token_valid ? "Actif & Connecté" : "Jeton Invalide"}
                        variant={c.token_valid ? "success" : "error"}
                      />
                    </td>
                    <td className="p-3 text-right tabular-nums text-muted">
                      {new Date(c.last_activity_at).toLocaleDateString("fr-FR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confirmations avec motif >= 10 car */}

      {/* 1. Retry unitaire */}
      <ConfirmDialog
        open={singleRetryOpen}
        onOpenChange={setSingleRetryOpen}
        title="Retransmettre la facture vers la DGI"
        description="Cette action relance le pipeline de certification e-MECeF officiel auprès du serveur DGI. En cas de succès, la facture recevra son code et son QR code définitifs."
        confirmLabel="Confirmer la retransmission"
        isLoading={actionLoading}
        onConfirm={handleSingleRetry}
      />

      {/* 2. Retry batch */}
      <ConfirmDialog
        open={batchRetryOpen}
        onOpenChange={setBatchRetryOpen}
        title={`Retransmettre le lot de ${selectedIds.length} factures`}
        description="Les factures sélectionnées seront traitées séquentiellement avec une régulation de débit (5 requêtes/seconde). Les factures déjà normalisées seront automatiquement ignorées."
        confirmLabel="Lancer le traitement par lot"
        isLoading={actionLoading}
        onConfirm={handleBatchRetry}
      />
    </div>
  );
}
