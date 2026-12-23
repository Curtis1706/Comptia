"use client";

import { useState } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Download, FileSpreadsheet, TrendingUp, TrendingDown, ShieldCheck, Scale, Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { fetcher } from "@/lib/fetcher";
import { cn } from "@/lib/utils";
import { usePlanCapabilities } from "@/hooks/usePlanCapabilities";
import { PlanGateBanner } from "@/components/features/billing/PlanGateBanner";
import { PlanLockedScreen } from "@/components/features/billing/PlanLockedScreen";

// 5 Onglets principaux
const tabs = [
  { id: "bilan", label: "Bilan" },
  { id: "cdr", label: "Compte de résultat" },
  { id: "dsf", label: "DSF / États SYSCOHADA" },
  { id: "tresorerie", label: "Trésorerie" },
  { id: "ratios", label: "Ratios" },
] as const;

type Tab = (typeof tabs)[number]["id"];
type DsfSubView = "bilan-syscohada" | "sig" | "tafire";

interface StatLine {
  label: string;
  value: number;
}

const fmt = (n: number | undefined | null) =>
  `${new Intl.NumberFormat("fr-FR").format(Math.round(Number(n || 0)))} F CFA`;

const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";

const sumLines = (lines: StatLine[] | undefined) => (lines || []).reduce((s, l) => s + l.value, 0);

const TONE_CLASSES: Record<string, string> = {
  positive: "bg-success/15 text-success-deep",
  negative: "bg-destructive/15 text-destructive-deep",
};

const EmptyState = ({ title, hint }: { title: string; hint: string }) => (
  <div className="border border-dashed border-border rounded p-8 text-center bg-background-secondary">
    <p className="text-sm font-semibold text-ink">{title}</p>
    <p className="text-xs text-muted mt-1">{hint}</p>
  </div>
);

export const Reporting = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isLockedModule, isReadOnlyModule } = usePlanCapabilities();

  const requestedTab = searchParams.get("tab") as Tab;
  const tab = tabs.some((t) => t.id === requestedTab) ? requestedTab : "dsf";

  const currentYear = new Date().getFullYear();
  const years = [currentYear, currentYear - 1, currentYear - 2, currentYear - 3];
  const [exercice, setExercice] = useState<string>(String(currentYear));
  const [dsfSubView, setDsfSubView] = useState<DsfSubView>("bilan-syscohada");
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "xlsx" | null>(null);

  const handleDownloadDsf = async (format: "pdf" | "xlsx") => {
    if (exportingFormat) return;
    setExportingFormat(format);
    try {
      const res = await fetch(`/api/reporting/dsf/export?fiscal_year=${encodeURIComponent(exercice)}&format=${format}`, {
        credentials: "include",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error || "Impossible de générer le fichier DSF.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `DSF-SYSCOHADA-${exercice}.${format}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 100);
      toast.success(`DSF ${exercice} exportée en ${format.toUpperCase()}.`);
    } catch (err: any) {
      toast.error(err?.message || "Erreur lors de l'export DSF.");
    } finally {
      setExportingFormat(null);
    }
  };

  const { data: stats, isLoading: statsLoading } = useQuery<any>({
    queryKey: ["reporting-stats"],
    queryFn: () => fetcher("/api/reporting"),
  });

  const { data: dsfRes, isLoading: dsfLoading } = useQuery<any>({
    queryKey: ["dsf-report", exercice],
    queryFn: () => fetcher(`/api/reporting/dsf?fiscal_year=${parseInt(exercice, 10)}`),
  });

  const setTab = (t: Tab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (t === "dsf") params.delete("tab");
    else params.set("tab", t);
    router.push(`${pathname}?${params.toString()}`);
  };

  const dsfData = dsfRes?.data || dsfRes;

  if (isLockedModule("reporting")) {
    return <PlanLockedScreen module="reporting" />;
  }

  return (
    <div className="space-y-6">
      {isReadOnlyModule("reporting") && (
        <PlanGateBanner
          module="reporting"
          customMessage="Votre entreprise est sur le Plan Gratuit. Vous pouvez consulter et exporter vos états financiers historiques (Bilan, Compte de résultat, DSF). Passez au Plan Pro pour débloquer l'ensemble des modules comptables."
        />
      )}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col">
          <h1 className="text-2xl font-bold tracking-tight text-ink font-sans">Reporting &amp; États Financiers</h1>
          <p className="text-sm text-muted mt-1 font-sans">
            DSF obligatoire DGI / INSAE et états financiers SYSCOHADA révisé, calculés depuis vos écritures validées
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => void handleDownloadDsf("pdf")}
            className="min-h-[44px] px-4 bg-primary text-ink font-semibold text-xs rounded border border-ink/20 hover:bg-primary/90 transition-colors flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
          >
            {exportingFormat === "pdf" ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>Exporter DSF (PDF)</span>
          </button>
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => void handleDownloadDsf("xlsx")}
            className="min-h-[44px] px-4 bg-background text-ink font-semibold text-xs rounded border border-border hover:bg-background-secondary transition-colors flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
          >
            {exportingFormat === "xlsx" ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
            )}
            <span>Exporter DSF (Excel)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-4 bg-background text-ink font-semibold text-xs rounded border border-border hover:bg-background-secondary transition-colors flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <span>Imprimer</span>
          </button>
        </div>
      </div>

      <div className="bg-background border border-border rounded overflow-hidden flex flex-col shadow-xs">
        <div className="border-b border-border bg-background-secondary px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <nav aria-label="Sections comptables" className="flex items-center gap-6 overflow-x-auto scrollbar-none -mb-[1px]">
            {tabs.map((t) => {
              const isActive = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "min-h-[44px] text-xs relative whitespace-nowrap transition-colors cursor-pointer focus:outline-none",
                    isActive ? "font-bold text-ink" : "font-medium text-muted hover:text-ink"
                  )}
                >
                  <span>{t.label}</span>
                  {isActive && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />}
                </button>
              );
            })}
          </nav>

          <div className="py-2.5 self-end sm:self-auto flex items-center gap-2">
            <label htmlFor="select-exercice" className="text-[11px] uppercase tracking-wider text-muted font-bold font-sans">
              Exercice :
            </label>
            <select
              id="select-exercice"
              value={exercice}
              onChange={(e) => setExercice(e.target.value)}
              className="min-h-[44px] px-2.5 bg-background border border-border rounded text-xs font-semibold text-ink cursor-pointer focus:outline-none focus:border-ink"
            >
              {years.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                  {y === currentYear ? " (En cours)" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-4 sm:p-6 bg-background">
          {statsLoading ? (
            <div className="flex h-72 items-center justify-center">
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-ink" aria-hidden="true" />
                <p className="text-xs text-muted">Calcul des états financiers...</p>
              </div>
            </div>
          ) : (
            <>
              {tab === "dsf" && (
                <DsfTabContent
                  data={dsfData}
                  loading={dsfLoading}
                  subView={dsfSubView}
                  setSubView={setDsfSubView}
                  year={exercice}
                />
              )}
              {tab === "bilan" && <BilanTabContent data={stats?.balanceSheet} asOf={stats?.asOfDate} />}
              {tab === "cdr" && <CompteResultatTabContent data={stats?.incomeStatement} />}
              {tab === "tresorerie" && <TresorerieTabContent data={stats?.cashflow} totals={stats?.totals} />}
              {tab === "ratios" && <RatiosTabContent data={stats?.ratios} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 1. DSF / ETATS SYSCOHADA
// =============================================================================
const DsfTabContent = ({
  data,
  loading,
  subView,
  setSubView,
  year,
}: {
  data: any;
  loading: boolean;
  subView: DsfSubView;
  setSubView: (v: DsfSubView) => void;
  year: string;
}) => {
  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-ink" aria-hidden="true" />
      </div>
    );
  }

  const balanced: boolean | undefined = data?.bilan?.equilibre?.estEquilibre;
  const difference: number = data?.bilan?.equilibre?.difference ?? 0;

  const subTabs: Array<{ id: DsfSubView; label: string }> = [
    { id: "bilan-syscohada", label: "Bilan SYSCOHADA" },
    { id: "sig", label: "Compte de Résultat (SIG)" },
    { id: "tafire", label: "TAFIRE (Flux Financiers)" },
  ];

  return (
    <div className="flex flex-col space-y-6">
      <div className="bg-background-secondary border border-border rounded px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-ink shrink-0" aria-hidden="true" />
          <span className="text-xs text-ink">
            <strong className="font-semibold text-ink">DSF SYSCOHADA révisé (DGI Bénin)</strong>, exercice clos le 31/12/{year}. Dépôt légal avant le 30 avril de l&apos;année suivante.
          </span>
        </div>
        {balanced !== undefined && (
          <div
            className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold self-start md:self-auto",
              balanced ? TONE_CLASSES.positive : TONE_CLASSES.negative
            )}
          >
            <Scale className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{balanced ? "Bilan équilibré (Actif = Passif)" : `Écart Actif / Passif : ${fmt(difference)}`}</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {subTabs.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSubView(s.id)}
            className={cn(
              "px-4 min-h-[44px] rounded text-xs transition-colors cursor-pointer",
              subView === s.id
                ? "bg-primary text-ink font-semibold"
                : "bg-background text-muted border border-border hover:bg-background-secondary hover:text-ink font-medium"
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      {!data ? (
        <EmptyState
          title="Aucune donnée pour cet exercice"
          hint="Les états apparaîtront dès que des écritures validées existeront sur la période."
        />
      ) : (
        <>
          {subView === "bilan-syscohada" && <DsfBilanSubView data={data.bilan} year={year} />}
          {subView === "sig" && <DsfSigSubView data={data.compteResultat} />}
          {subView === "tafire" && <DsfTafireSubView data={data.tafire} year={year} />}
        </>
      )}
    </div>
  );
};

const DsfRow = ({ title, amount, detail }: { title: string; amount: number; detail?: string }) => (
  <div className="p-4 flex flex-col gap-0.5 hover:bg-background-secondary/50 transition-colors">
    <div className="flex justify-between items-baseline gap-3">
      <span className="text-xs font-semibold text-ink">{title}</span>
      <span className="font-mono text-xs text-ink font-semibold tabular-nums whitespace-nowrap">{fmt(amount)}</span>
    </div>
    {detail && <div className="text-[11px] text-muted">{detail}</div>}
  </div>
);

const DsfBilanSubView = ({ data, year }: { data: any; year: string }) => {
  const a = data?.actif;
  const p = data?.passif;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="border border-border rounded flex flex-col bg-background overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border bg-background-secondary flex items-center justify-between">
          <span className="text-sm font-bold text-ink uppercase tracking-wide">ACTIF (Emplois)</span>
          <span className="text-xs text-muted font-mono">Exercice {year}</span>
        </div>
        <div className="flex-1 divide-y divide-border">
          <DsfRow
            title="ACTIF IMMOBILISÉ (Classe 2)"
            amount={a?.actifImmobilise?.net ?? 0}
            detail={`Brut : ${fmt(a?.actifImmobilise?.brut)} · Amortissements : ${fmt(a?.actifImmobilise?.amortissements)}`}
          />
          <DsfRow
            title="ACTIF CIRCULANT (Classes 3 et 4)"
            amount={a?.actifCirculant?.net ?? 0}
            detail={`Stocks et créances bruts : ${fmt(a?.actifCirculant?.brut)} · Dépréciations : ${fmt(a?.actifCirculant?.depreciations)}`}
          />
          <DsfRow
            title="TRÉSORERIE-ACTIF (Classe 5)"
            amount={a?.tresorerieActif?.montant ?? 0}
            detail="Disponibilités banques, caisses, Mobile Money"
          />
        </div>
        <div className="bg-primary px-4 py-3 flex items-center justify-between text-ink font-bold border-t border-border">
          <span className="text-xs uppercase tracking-wide font-bold">TOTAL ACTIF</span>
          <span className="font-mono text-sm font-bold tabular-nums">{fmt(a?.totalActif)}</span>
        </div>
      </div>

      <div className="border border-border rounded flex flex-col bg-background overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border bg-background-secondary flex items-center justify-between">
          <span className="text-sm font-bold text-ink uppercase tracking-wide">PASSIF (Ressources)</span>
          <span className="text-xs text-muted font-mono">Exercice {year}</span>
        </div>
        <div className="flex-1 divide-y divide-border">
          <DsfRow
            title="CAPITAUX PROPRES ET RESSOURCES (Classe 1)"
            amount={p?.capitauxPropres?.montant ?? 0}
            detail={`Résultat net de l'exercice : ${fmt(data?.equilibre?.resultatNetExercice)}`}
          />
          <DsfRow
            title="DETTES FINANCIÈRES (Comptes 16, 17, 19)"
            amount={p?.dettesFinancieres?.montant ?? 0}
            detail="Emprunts et provisions financières à long terme"
          />
          <DsfRow
            title="PASSIF CIRCULANT (Classe 4)"
            amount={p?.passifCirculant?.montant ?? 0}
            detail="Fournisseurs, dettes fiscales et sociales"
          />
          <DsfRow
            title="TRÉSORERIE-PASSIF (Compte 56)"
            amount={p?.tresoreriePassif?.montant ?? 0}
            detail="Crédits de trésorerie et découverts"
          />
        </div>
        <div className="bg-primary px-4 py-3 flex items-center justify-between text-ink font-bold border-t border-border">
          <span className="text-xs uppercase tracking-wide font-bold">TOTAL PASSIF</span>
          <span className="font-mono text-sm font-bold tabular-nums">{fmt(p?.totalPassif)}</span>
        </div>
      </div>
    </div>
  );
};

const DsfSigSubView = ({ data }: { data: any }) => {
  const rows: Array<{ code: string; label: string; montant: number; isTotal?: boolean; isSubtotal?: boolean }> =
    data?.sigDetails || [];
  const net: number = data?.resultatNet ?? 0;

  return (
    <div className="flex flex-col border border-border rounded bg-background overflow-hidden">
      <div className="p-4 border-b border-border bg-background-secondary flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-ink">Soldes Intermédiaires de Gestion (SIG SYSCOHADA)</h3>
          <p className="text-xs text-muted mt-0.5">Étapes successives qui mènent de vos ventes à votre résultat net.</p>
        </div>
        <div
          className={cn(
            "px-3 py-1 rounded text-xs font-bold font-mono tabular-nums self-start sm:self-auto",
            net >= 0 ? TONE_CLASSES.positive : TONE_CLASSES.negative
          )}
        >
          Résultat net : {fmt(net)}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="p-6">
          <EmptyState title="Aucune écriture sur cet exercice" hint="Le détail des soldes s'affichera après vos premières écritures validées." />
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[580px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-background-secondary">
              <tr className="border-b border-border text-muted text-[11px] font-semibold uppercase">
                <th className="py-2.5 px-4 w-28">Code</th>
                <th className="py-2.5 px-4">Libellé</th>
                <th className="py-2.5 px-4 text-right w-48">Montant (F CFA)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 text-xs text-ink">
              {rows.map((r, i) => {
                const isSolde = Boolean(r.isTotal || r.isSubtotal);
                return (
                  <tr
                    key={`${r.code}-${i}`}
                    className={cn(isSolde ? "bg-background-secondary font-bold" : "hover:bg-background-secondary/40")}
                  >
                    <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap text-muted">{r.code}</td>
                    <td className="py-2.5 px-4 text-xs">{r.label}</td>
                    <td
                      className={cn(
                        "py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap",
                        r.montant < 0 && "text-destructive-deep"
                      )}
                    >
                      {new Intl.NumberFormat("fr-FR").format(Math.round(r.montant))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const DsfTafireSubView = ({ data, year }: { data: any; year: string }) => {
  const cards = [
    {
      label: "Capacité d'Autofinancement (CAF)",
      value: data?.caf ?? 0,
      explain: "Argent que votre activité génère par elle-même, avant les investissements.",
    },
    {
      label: "Variation du BFR",
      value: data?.variationBFR ?? 0,
      explain: "Argent immobilisé dans les stocks et les créances clients, moins les dettes fournisseurs.",
    },
    {
      label: "Flux de Trésorerie d'Exploitation",
      value: data?.fluxTresorerieExploitation ?? 0,
      explain: "CAF corrigée de la variation du BFR : l'argent réellement dégagé par l'exploitation.",
    },
  ];

  return (
    <div className="flex flex-col space-y-4">
      <div>
        <h3 className="text-sm font-bold text-ink">TAFIRE (Tableau Financier des Ressources et Emplois)</h3>
        <p className="text-xs text-muted mt-0.5">Analyse des flux financiers de l&apos;exercice {year}</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {cards.map((c) => (
          <div key={c.label} className="border border-border rounded p-4 bg-background flex flex-col justify-between gap-3 min-h-44">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-muted font-bold font-sans">{c.label}</span>
              <div className="text-2xl font-bold text-ink mt-2 font-mono tabular-nums">{fmt(c.value)}</div>
            </div>
            <div className="text-[11px] text-muted pt-2 border-t border-border">{c.explain}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

// =============================================================================
// 2. BILAN INTERACTIF
// =============================================================================
const LinesCard = ({ title, lines, emptyText }: { title: string; lines: StatLine[]; emptyText: string }) => (
  <div className="border border-border rounded flex flex-col bg-background overflow-hidden">
    <div className="px-4 py-2.5 bg-background-secondary border-b border-border text-[11px] uppercase tracking-wider text-muted font-bold">
      {title}
    </div>
    <div className="flex-1 divide-y divide-border">
      {lines.length === 0 ? (
        <div className="px-4 py-4 text-xs text-muted">{emptyText}</div>
      ) : (
        lines.map((l, i) => (
          <div key={`${l.label}-${i}`} className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-background-secondary/40 transition-colors">
            <span className="text-xs text-ink">{l.label}</span>
            <span className="font-mono text-xs text-ink tabular-nums font-medium whitespace-nowrap">{fmt(l.value)}</span>
          </div>
        ))
      )}
    </div>
    <div className="px-4 py-3 bg-background-secondary border-t border-border flex items-center justify-between font-bold text-ink">
      <span className="text-xs font-bold">Total</span>
      <span className="font-mono text-xs font-bold tabular-nums">{fmt(sumLines(lines))}</span>
    </div>
  </div>
);

const BilanTabContent = ({ data, asOf }: { data: any; asOf?: string }) => {
  const actif: StatLine[] = data?.actif || [];
  const passif: StatLine[] = data?.passif || [];
  return (
    <div className="flex flex-col space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-border">
        <h2 className="text-sm font-bold text-ink">Bilan au {fmtDate(asOf) || fmtDate(new Date().toISOString())}</h2>
        <span className="text-[11px] text-muted uppercase tracking-wider font-mono">Écritures validées uniquement</span>
      </div>
      {actif.length === 0 && passif.length === 0 ? (
        <EmptyState title="Bilan vide" hint="Validez vos premières écritures comptables pour voir apparaître votre bilan." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <LinesCard title="ACTIF : ce que vous possédez" lines={actif} emptyText="Aucun élément d'actif." />
          <LinesCard title="PASSIF : ce que vous devez" lines={passif} emptyText="Aucun élément de passif." />
        </div>
      )}
    </div>
  );
};

// =============================================================================
// 3. COMPTE DE RESULTAT
// =============================================================================
const CompteResultatTabContent = ({ data }: { data: any }) => {
  const charges: StatLine[] = data?.charges || [];
  const produits: StatLine[] = data?.produits || [];
  const net = sumLines(produits) - sumLines(charges);
  const positive = net >= 0;

  return (
    <div className="flex flex-col space-y-6">
      <div className="flex items-center justify-between pb-2 border-b border-border">
        <h2 className="text-sm font-bold text-ink">Compte de résultat</h2>
        <span className="text-[11px] text-muted uppercase font-mono">Classes 6 et 7</span>
      </div>

      {charges.length === 0 && produits.length === 0 ? (
        <EmptyState title="Aucune charge ni produit" hint="Le compte de résultat se remplit avec vos écritures de ventes et de charges validées." />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <LinesCard title="CHARGES : ce que vous dépensez" lines={charges} emptyText="Aucune charge." />
            <LinesCard title="PRODUITS : ce que vous gagnez" lines={produits} emptyText="Aucun produit." />
          </div>

          <div
            className={cn(
              "border border-border rounded p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4",
              positive ? "bg-success/15" : "bg-destructive/15"
            )}
          >
            <div className="flex items-center gap-3">
              <div className={cn("w-10 h-10 rounded flex items-center justify-center shrink-0 bg-background", positive ? "text-success-deep" : "text-destructive-deep")}>
                {positive ? <TrendingUp className="w-5 h-5" aria-hidden="true" /> : <TrendingDown className="w-5 h-5" aria-hidden="true" />}
              </div>
              <div>
                <span className={cn("text-sm font-bold block", positive ? "text-success-deep" : "text-destructive-deep")}>
                  Résultat net : {positive ? "bénéfice" : "perte"}
                </span>
                <span className="text-xs text-muted">Total des produits moins total des charges</span>
              </div>
            </div>
            <div className={cn("text-2xl font-bold font-mono tabular-nums self-end sm:self-auto", positive ? "text-success-deep" : "text-destructive-deep")}>
              {fmt(net)}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

// =============================================================================
// 4. TRESORERIE
// =============================================================================
const TresorerieTabContent = ({ data, totals }: { data: Array<{ day: string; cash: number }> | undefined; totals: any }) => {
  const points = data || [];
  const hasMovement = points.some((p) => p.cash !== points[0]?.cash);
  const last = points.length ? points[points.length - 1].cash : 0;
  const min = points.length ? Math.min(...points.map((p) => p.cash)) : 0;
  const max = points.length ? Math.max(...points.map((p) => p.cash)) : 0;

  return (
    <div className="flex flex-col space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-border gap-2">
        <h2 className="text-sm font-bold text-ink">Évolution de la trésorerie, 30 derniers jours</h2>
        <span className="text-xs text-muted font-mono">Disponibilités globales : {fmt(totals?.currentCash ?? last)}</span>
      </div>

      {points.length === 0 || (!hasMovement && last === 0) ? (
        <EmptyState title="Aucun mouvement de trésorerie" hint="Les encaissements et décaissements des comptes de classe 5 apparaîtront ici." />
      ) : (
        <div className="border border-border rounded p-4 bg-background flex flex-col gap-4">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={points} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" interval="preserveStartEnd" />
                <YAxis
                  tick={{ fontSize: 11 }}
                  stroke="hsl(var(--muted-foreground))"
                  tickFormatter={(v: number) => new Intl.NumberFormat("fr-FR", { notation: "compact" }).format(v)}
                  width={56}
                />
                <Tooltip formatter={(v: number) => [fmt(v), "Solde"]} labelFormatter={(l) => `Jour ${l}`} />
                <Area type="monotone" dataKey="cash" stroke="hsl(var(--success-deep))" fill="hsl(var(--success-deep))" fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-background-secondary border border-border rounded">
              <span className="text-muted block">Solde actuel</span>
              <span className="font-mono font-semibold text-ink tabular-nums">{fmt(last)}</span>
            </div>
            <div className="p-3 bg-background-secondary border border-border rounded">
              <span className="text-muted block">Point le plus bas</span>
              <span className="font-mono font-semibold text-ink tabular-nums">{fmt(min)}</span>
            </div>
            <div className="p-3 bg-background-secondary border border-border rounded">
              <span className="text-muted block">Point le plus haut</span>
              <span className="font-mono font-semibold text-ink tabular-nums">{fmt(max)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// 5. RATIOS
// =============================================================================
const RatiosTabContent = ({ data }: { data: Array<{ label: string; value: string; desc: string; trend: string; tone?: string; explain?: string }> | undefined }) => {
  const ratios = data || [];
  return (
    <div className="flex flex-col space-y-6">
      <div className="flex items-center justify-between pb-2 border-b border-border">
        <h2 className="text-sm font-bold text-ink">Indicateurs de performance et ratios clés</h2>
        <span className="text-[11px] text-muted font-mono">SYSCOHADA révisé</span>
      </div>

      {ratios.length === 0 ? (
        <EmptyState title="Ratios indisponibles" hint="Ils se calculent à partir de vos écritures validées." />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {ratios.map((r) => (
            <div key={r.label} className="border border-border rounded p-4 bg-background flex flex-col justify-between gap-3 shadow-xs">
              <div className="flex flex-col">
                <span className="text-[11px] uppercase tracking-wider text-muted font-bold font-sans">{r.label}</span>
                <span className="text-2xl font-bold text-ink mt-2 leading-none font-mono tabular-nums break-words">{r.value}</span>
                <span className="text-xs text-muted mt-1">{r.desc}</span>
                {r.explain && <span className="text-[11px] text-muted mt-2">{r.explain}</span>}
              </div>
              <div>
                <span className={cn("inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold", TONE_CLASSES[r.tone || "positive"])}>
                  {r.trend}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Reporting;
