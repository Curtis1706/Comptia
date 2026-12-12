"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  BarChart3,
  TrendingUp,
  Filter,
  Users,
  AlertTriangle,
  RefreshCw,
  HelpCircle,
  ArrowRight,
  Clock,
  Layers,
  ChevronRight,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { useToast } from "@/components/ui/use-toast";

export default function AdminMetricsPage() {
  const { toast } = useToast();

  const [isLoading, setIsLoading] = useState(true);

  // Données des 4 modules de métriques
  const [adoptionData, setAdoptionData] = useState<any>(null);
  const [funnelData, setFunnelData] = useState<any>(null);
  const [retentionData, setRetentionData] = useState<any>(null);
  const [underusedData, setUnderusedData] = useState<any>(null);

  // Sélecteur de cohorte entonnoir
  const [selectedFunnelCohortIndex, setSelectedFunnelCohortIndex] = useState(0);

  // Modale définition
  const [definitionModal, setDefinitionModal] = useState<{
    open: boolean;
    title: string;
    content: string;
    formula?: string;
  }>({
    open: false,
    title: "",
    content: "",
  });

  const loadAllMetrics = useCallback(async () => {
    setIsLoading(true);
    try {
      const [adoptRes, funnelRes, retRes, underRes] = await Promise.all([
        fetch("/api/admin/metrics/adoption?range=30"),
        fetch("/api/admin/metrics/funnel"),
        fetch("/api/admin/metrics/retention"),
        fetch("/api/admin/metrics/underused"),
      ]);

      const [adoptJson, funnelJson, retJson, underJson] = await Promise.all([
        adoptRes.json(),
        funnelRes.json(),
        retRes.json(),
        underRes.json(),
      ]);

      if (adoptJson.success) setAdoptionData(adoptJson.data);
      if (funnelJson.success) setFunnelData(funnelJson.data);
      if (retJson.success) setRetentionData(retJson.data);
      if (underJson.success) setUnderusedData(underJson.data);
    } catch (err: any) {
      console.error(err);
      toast({
        title: "Erreur",
        description: "Impossible de charger les métriques produit",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAllMetrics();
  }, [loadAllMetrics]);

  const openDefinition = (title: string, content: string, formula?: string) => {
    setDefinitionModal({
      open: true,
      title,
      content,
      formula,
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-6 w-48 bg-border/50 rounded" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-64 bg-background-secondary rounded-xl border border-border" />
          <div className="h-64 bg-background-secondary rounded-xl border border-border" />
        </div>
      </div>
    );
  }

  const selectedCohort = funnelData?.cohorts?.[selectedFunnelCohortIndex] || null;

  return (
    <div className="space-y-8">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-ink">Métriques Produit & Adoption</h1>
            <span className="text-xs bg-primary/20 text-ink border border-primary/30 px-2 py-0.5 rounded-full font-semibold">
              Module 9
            </span>
          </div>
          <p className="text-xs text-muted mt-1">
            Indicateurs stratégiques d'adoption par pilier, entonnoir d'activation, matrice de rétention et détection de sous-utilisation.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => loadAllMetrics()}
          className="border-border text-xs gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Actualiser les métriques
        </Button>
      </div>

      {/* 1. ADOPTION PAR PILIER (30 JOURS) */}
      <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-border pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-ink">Taux d'Adoption par Pilier Métier</h2>
              <span className="text-2xs text-muted font-mono">(Fenêtre glissante 30 jours)</span>
            </div>
            <p className="text-xs text-muted">
              Mesure l'utilisation active des fonctionnalités clés parmi les {adoptionData?.totalActiveCompanies || 0} entreprises
              actives.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              openDefinition(
                "Taux d'adoption par pilier",
                "Pourcentage d'entreprises ayant effectué au moins une action financière réelle sur le module dans les 30 derniers jours (hors entreprises suspendues).",
                "Taux = (Entreprises actives du pilier / Total entreprises actives) × 100"
              )
            }
            className="h-7 text-2xs border-border gap-1"
          >
            <HelpCircle className="h-3 w-3" />
            Voir la définition
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {adoptionData?.pillars?.map((p: any) => (
            <div
              key={p.id}
              className={`p-4 rounded-lg border text-xs space-y-2.5 transition-colors ${
                p.isMeasurable ? "border-border bg-background" : "border-border/60 bg-background/50 opacity-75"
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-semibold text-ink block">{p.name}</span>
                  <span className="text-2xs text-muted">{p.definition}</span>
                </div>
                <div className="text-right shrink-0 ml-3">
                  {p.isMeasurable ? (
                    <span className="text-lg font-bold text-ink tabular-nums">{p.ratePercent}%</span>
                  ) : (
                    <span className="text-2xs font-semibold text-muted bg-border/40 px-2 py-0.5 rounded">
                      Non mesurable
                    </span>
                  )}
                </div>
              </div>

              {p.isMeasurable ? (
                <div>
                  <div className="h-2 w-full rounded-full bg-border overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(p.ratePercent, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-2xs text-muted mt-1 tabular-nums">
                    <span>{p.activeCount} entreprises utilisatrices</span>
                    <span>sur {adoptionData.totalActiveCompanies}</span>
                  </div>
                </div>
              ) : (
                <div className="p-2 rounded bg-background border border-border/50 text-2xs text-muted flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 text-warning shrink-0" />
                  <span>{p.notice}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 2. ENTONNOIR D'ACTIVATION (FUNNEL) */}
      <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-ink">Entonnoir d'Activation Client (Funnel)</h2>
              <span className="text-2xs text-muted font-mono">Inscription → 1ère Facture → 1er Rapprochement → 1ère TVA</span>
            </div>
            <p className="text-xs text-muted">
              Taux de conversion et délais médians entre les grandes étapes de démarrage d'une entreprise.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {funnelData?.cohorts?.length > 0 && (
              <select
                value={selectedFunnelCohortIndex}
                onChange={(e) => setSelectedFunnelCohortIndex(Number(e.target.value))}
                className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary font-mono"
              >
                {funnelData.cohorts.map((c: any, idx: number) => (
                  <option key={c.cohort} value={idx}>
                    Cohorte {c.cohort} ({c.registeredCount} inscrits)
                  </option>
                ))}
              </select>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                openDefinition(
                  "Entonnoir d'activation",
                  "Mesure la progression séquentielle des cohortes à travers 4 jalons critiques. Une entreprise compte dès que l'événement a eu lieu, indépendamment de l'ordre réel.",
                  "Délai médian = valeur médiane en jours entre la réalisation des étapes successives."
                )
              }
              className="h-7 text-2xs border-border gap-1"
            >
              <HelpCircle className="h-3 w-3" />
              Définition
            </Button>
          </div>
        </div>

        {selectedCohort ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {selectedCohort.steps.map((st: any, idx: number) => {
                return (
                  <div
                    key={st.stepNumber}
                    className="p-4 rounded-lg border border-border bg-background space-y-2 relative"
                  >
                    <div className="flex items-center justify-between text-2xs text-muted">
                      <span className="font-mono font-semibold">Étape {st.stepNumber}</span>
                      {idx > 0 && (
                        <span className="text-ink font-semibold bg-primary/20 px-1.5 py-0.5 rounded">
                          {st.conversionFromPrevious}% de l'étape préc.
                        </span>
                      )}
                    </div>

                    <div className="font-semibold text-ink text-xs">{st.name}</div>

                    <div className="flex items-baseline justify-between pt-1">
                      <div className="text-xl font-bold text-ink tabular-nums">{st.count}</div>
                      <div className="text-xs text-muted tabular-nums">
                        {st.conversionFromRegistration}% du total
                      </div>
                    </div>

                    {idx > 0 && (
                      <div className="pt-2 border-t border-border/50 flex items-center justify-between text-2xs text-muted">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3 text-muted" />
                          Délai médian :
                        </span>
                        <strong className="text-ink font-mono tabular-nums">
                          {st.medianDelayDays} j
                        </strong>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-muted">Aucune cohorte d'inscription disponible.</div>
        )}
      </div>

      {/* 3. MATRICE TRIANGULAIRE DE RÉTENTION */}
      <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-ink">Matrice de Rétention (Cohortes × Jalons)</h2>
              <span className="text-2xs text-muted font-mono">J+7, J+30, J+90</span>
            </div>
            <p className="text-xs text-muted">
              Pourcentage d'entreprises effectuant une activité dans la fenêtre [Jn-3 ; Jn+3] suivant l'inscription.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              openDefinition(
                "Matrice triangulaire de rétention",
                "Mesure la persistance d'usage à J+7, J+30 et J+90 jours. Les cellules futures ou non encore échues sont strictement à null (—) pour éviter tout biais statistique.",
                "Rétention = (Entreprises avec activité dans [Jn-3 ; Jn+3] / Entreprises échues de la cohorte) × 100"
              )
            }
            className="h-7 text-2xs border-border gap-1"
          >
            <HelpCircle className="h-3 w-3" />
            Définition
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border text-2xs uppercase tracking-wider text-muted bg-background/50">
                <th className="py-2.5 px-4 font-semibold">Cohorte d'inscription</th>
                <th className="py-2.5 px-4 font-semibold">Effectif inscrit</th>
                <th className="py-2.5 px-4 font-semibold text-center">Rétention J+7</th>
                <th className="py-2.5 px-4 font-semibold text-center">Rétention J+30</th>
                <th className="py-2.5 px-4 font-semibold text-center">Rétention J+90</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {retentionData?.cohorts?.map((c: any) => {
                const r7 = c.retention?.["J+7"];
                const r30 = c.retention?.["J+30"];
                const r90 = c.retention?.["J+90"];

                const getCellColor = (val: number | null) => {
                  if (val === null) return "text-muted bg-background/30 font-normal";
                  if (val >= 70) return "text-ink font-bold bg-success/25";
                  if (val >= 40) return "text-ink font-semibold bg-primary/20";
                  return "text-ink font-medium bg-warning/20";
                };

                return (
                  <tr key={c.cohort} className="hover:bg-background/40">
                    <td className="py-3 px-4 font-mono font-semibold text-ink">{c.cohort}</td>
                    <td className="py-3 px-4 tabular-nums text-muted">{c.totalCompanies} entreprises</td>
                    <td className={`py-3 px-4 text-center tabular-nums font-mono ${getCellColor(r7)}`}>
                      {r7 !== null ? `${r7}%` : "—"}
                    </td>
                    <td className={`py-3 px-4 text-center tabular-nums font-mono ${getCellColor(r30)}`}>
                      {r30 !== null ? `${r30}%` : "—"}
                    </td>
                    <td className={`py-3 px-4 text-center tabular-nums font-mono ${getCellColor(r90)}`}>
                      {r90 !== null ? `${r90}%` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="text-2xs text-muted border-t border-border/50 pt-2">
          Note : Les cellules marquées « — » correspondent aux périodes non encore échues pour la cohorte concernée.
        </p>
      </div>

      {/* 4. TABLEAU SECTEUR × PILIER AVEC SOUS-UTILISATION */}
      <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-ink">Adoption Sectorielle & Sous-Utilisation</h2>
              <span className="text-2xs text-muted font-mono">Écarts &gt; 20 points sous la moyenne</span>
            </div>
            <p className="text-xs text-muted">
              Identification des secteurs d'activité sous-utilisant les piliers par rapport à la moyenne globale Ceilow.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              openDefinition(
                "Sous-utilisation sectorielle",
                "Un pilier est signalé en avertissement (fond ambre et texte d'alerte) dès lors que son taux d'adoption dans un secteur spécifique accuse un retard de plus de 20 points de pourcentage par rapport à la moyenne plateforme.",
                "Écart = Taux sectoriel (%) - Moyenne globale (%). Si Écart ≤ -20.0 pts → Signalé."
              )
            }
            className="h-7 text-2xs border-border gap-1"
          >
            <HelpCircle className="h-3 w-3" />
            Définition
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border text-2xs uppercase tracking-wider text-muted bg-background/50">
                <th className="py-2.5 px-4 font-semibold">Secteur d'activité</th>
                <th className="py-2.5 px-4 font-semibold">Effectif</th>
                <th className="py-2.5 px-4 font-semibold text-center">Facturation</th>
                <th className="py-2.5 px-4 font-semibold text-center">Comptabilité</th>
                <th className="py-2.5 px-4 font-semibold text-center">TVA</th>
                <th className="py-2.5 px-4 font-semibold text-center">Rapprochement</th>
                <th className="py-2.5 px-4 font-semibold text-center">Paie</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {underusedData?.sectors?.map((s: any) => {
                const renderCell = (pillarKey: string) => {
                  const pData = s.pillars?.[pillarKey];
                  if (!pData) return <span>—</span>;
                  const isUnder = pData.isUnderused;

                  return (
                    <div
                      className={`py-1 px-2 rounded font-mono tabular-nums text-center ${
                        isUnder
                          ? "bg-warning/20 text-warning font-bold border border-warning/40"
                          : "text-ink"
                      }`}
                      title={`Taux: ${pData.rate}% (Écart: ${pData.gap > 0 ? "+" : ""}${pData.gap} pts)`}
                    >
                      <span>{pData.rate}%</span>
                      {isUnder && (
                        <span className="block text-[10px] text-warning font-normal">
                          {pData.gap} pts
                        </span>
                      )}
                    </div>
                  );
                };

                return (
                  <tr key={s.sectorKey} className="hover:bg-background/40">
                    <td className="py-3 px-4 font-semibold text-ink">{s.sectorLabel}</td>
                    <td className="py-3 px-4 text-muted tabular-nums">{s.companyCount}</td>
                    <td className="py-3 px-4">{renderCell("invoicing")}</td>
                    <td className="py-3 px-4">{renderCell("accounting")}</td>
                    <td className="py-3 px-4">{renderCell("vat")}</td>
                    <td className="py-3 px-4">{renderCell("reconciliation")}</td>
                    <td className="py-3 px-4">{renderCell("payroll")}</td>
                  </tr>
                );
              })}

              {/* Ligne Moyenne Plateforme */}
              {underusedData?.platformAverages && (
                <tr className="bg-primary/10 font-semibold border-t-2 border-border text-ink">
                  <td className="py-3 px-4">Moyenne Plateforme</td>
                  <td className="py-3 px-4 text-muted">Réf.</td>
                  <td className="py-3 px-4 text-center font-mono tabular-nums">
                    {underusedData.platformAverages.invoicing}%
                  </td>
                  <td className="py-3 px-4 text-center font-mono tabular-nums">
                    {underusedData.platformAverages.accounting}%
                  </td>
                  <td className="py-3 px-4 text-center font-mono tabular-nums">
                    {underusedData.platformAverages.vat}%
                  </td>
                  <td className="py-3 px-4 text-center font-mono tabular-nums">
                    {underusedData.platformAverages.reconciliation}%
                  </td>
                  <td className="py-3 px-4 text-center font-mono tabular-nums">
                    {underusedData.platformAverages.payroll}%
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODALE D'EXPLICATION / DÉFINITION */}
      {definitionModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-background-secondary p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-semibold text-ink">{definitionModal.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDefinitionModal({ open: false, title: "", content: "" })}
                className="text-muted hover:text-ink text-xs font-semibold"
              >
                Fermer
              </button>
            </div>

            <p className="text-xs text-ink leading-relaxed">{definitionModal.content}</p>

            {definitionModal.formula && (
              <div className="p-3 rounded-lg border border-border bg-background space-y-1">
                <span className="text-2xs font-semibold text-muted uppercase tracking-wider block">
                  Formule appliquée
                </span>
                <code className="text-xs font-mono text-ink block bg-background-secondary p-2 rounded">
                  {definitionModal.formula}
                </code>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button
                size="sm"
                onClick={() => setDefinitionModal({ open: false, title: "", content: "" })}
                className="bg-primary text-ink hover:bg-primary/90 text-xs font-medium"
              >
                Compris
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
