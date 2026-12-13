"use client";

import { useState, useMemo } from "react";
import {
  Plus,
  Search,
  Download,
  Upload,
  MoreVertical,
  CheckCircle2,
  Trash2,
  ChevronDown,
  AlertCircle,
  FileText,
  Lock,
  Copy,
  RotateCcw,
  Eye,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { JournalEntryModal, type JournalEntryInitialData } from "@/components/accounting/JournalEntryModal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PermissionGate } from "@/components/PermissionGate";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/use-debounce";
import { formatCFA, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { detectAndParseCSV } from "@/lib/csv-parser";
import { AccountingNav } from "@/components/accounting/AccountingNav";
import { usePlanCapabilities } from "@/hooks/usePlanCapabilities";
import { PlanGateBanner } from "@/components/features/billing/PlanGateBanner";
import { PlanLockedScreen } from "@/components/features/billing/PlanLockedScreen";
import { toast } from "sonner";

const JOURNAL_CONFIG: Record<string, { label: string; badge: string }> = {
  purchases: { label: "Achats (ACH)", badge: "Achats" },
  sales: { label: "Ventes (VTE)", badge: "Ventes" },
  bank: { label: "Banque (BQ)", badge: "Banque" },
  payroll: { label: "Paie (PAY)", badge: "Paie" },
  cash: { label: "Caisse (CA)", badge: "Caisse" },
  od: { label: "Opérations Diverses (OD)", badge: "OD" },
};

type CleanStatus = "draft" | "validated" | "locked";

const getCleanStatus = (status: string): CleanStatus => {
  if (status === "draft") return "draft";
  if (status === "locked") return "locked";
  return "validated";
};

export const Comptabilite = () => {
  const { isLockedModule, isReadOnlyModule, canWriteModule } = usePlanCapabilities();
  const canWriteAccounting = canWriteModule("accounting_entries");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query, 400);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [journalFilter, setJournalFilter] = useState<string>("all");
  const [periodFilter, setPeriodFilter] = useState<string>("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [duplicateSource, setDuplicateSource] = useState<JournalEntryInitialData | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    variant: "destructive" | "default";
    action: () => Promise<void>;
  } | null>(null);
  const [isConfirmLoading, setIsConfirmLoading] = useState(false);
  const [selectedEntries, setSelectedEntries] = useState<string[]>([]);
  const [expandedPieces, setExpandedPieces] = useState<Record<string, boolean>>({});
  const [csvErrors, setCsvErrors] = useState<{ message: string; lines?: string[] } | null>(null);

  const queryClient = useQueryClient();

  // Chargement des données réelles avec total
  const { data, isLoading } = useQuery<{ entries: any[]; total: number }>({
    queryKey: ["accounting-entries", debouncedQuery, page, pageSize, statusFilter, journalFilter],
    queryFn: async () => {
      const url = `/api/accounting/entries?page=${page}&limit=${pageSize}${
        debouncedQuery ? `&search=${encodeURIComponent(debouncedQuery)}` : ""
      }${statusFilter !== "all" ? `&status=${statusFilter}` : ""}${
        journalFilter !== "all" ? `&journal=${journalFilter}` : ""
      }`;
      const res = await fetch(url, { credentials: "include" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Erreur de chargement des écritures");
      }
      return {
        entries: json.data || [],
        total: typeof json.total === "number" ? json.total : (json.data?.length || 0),
      };
    },
  });

  const entries: any[] = data?.entries || [];
  const totalEntries: number = data?.total || 0;

  // Toggle affichage repliable/dépliable d'une pièce
  const togglePiece = (id: string) => {
    setExpandedPieces((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  // Liste plate des lignes pour exports
  const allLines = useMemo(() => {
    return entries.flatMap((entry: any) =>
      (entry.lines || []).map((line: any) => ({
        ...line,
        date: entry.date,
        piece: entry.reference,
        status: entry.status,
        entry_id: entry.id,
      }))
    );
  }, [entries]);

  // Calculs synthétiques pour les 4 cartes d'équilibre (Partie double)
  const { totalDebit, totalCredit, ecart, isBalanced, draftsCount } = useMemo(() => {
    let tDebit = 0;
    let tCredit = 0;
    let drafts = 0;

    entries.forEach((entry: any) => {
      if (entry.status === "draft") drafts++;
      (entry.lines || []).forEach((line: any) => {
        tDebit += Number(line.debit || 0);
        tCredit += Number(line.credit || 0);
      });
    });

    const diff = Math.round((tDebit - tCredit) * 100) / 100;
    return {
      totalDebit: tDebit,
      totalCredit: tCredit,
      ecart: diff,
      isBalanced: Math.abs(diff) === 0,
      draftsCount: drafts,
    };
  }, [entries]);

  // Sélection unitaire
  const toggleSelectEntry = (id: string) => {
    setSelectedEntries((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Sélection globale
  const isAllSelected =
    entries.length > 0 && entries.every((e) => selectedEntries.includes(e.id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedEntries([]);
    } else {
      setSelectedEntries(entries.map((e) => e.id));
    }
  };

  // Validation groupée
  const handleBulkValidate = async () => {
    if (selectedEntries.length === 0) return;
    try {
      const res = await fetch("/api/accounting/entries/bulk-validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ids: selectedEntries }),
      });
      const result = await res.json();
      if (result.success) {
        toast.success(result.message || "Écritures validées avec succès");
        setSelectedEntries([]);
        queryClient.invalidateQueries({ queryKey: ["accounting-entries"] });
      } else {
        toast.error(result.error || "Erreur lors de la validation");
      }
    } catch {
      toast.error("Erreur réseau lors de la validation");
    }
  };

  // Suppression groupée des brouillons
  const handleBulkDelete = () => {
    const draftIds = entries
      .filter((e) => selectedEntries.includes(e.id) && e.status === "draft")
      .map((e) => e.id);

    if (draftIds.length === 0) {
      toast.info("Aucune écriture brouillon à supprimer parmi la sélection");
      return;
    }

    setConfirmState({
      title: `Supprimer ${draftIds.length} écriture(s) brouillon`,
      description: `Cette action supprimera définitivement ${draftIds.length} brouillon(s) sélectionné(s).`,
      confirmLabel: "Supprimer",
      variant: "destructive",
      action: async () => {
        try {
          let deletedCount = 0;
          for (const id of draftIds) {
            const res = await fetch(`/api/accounting/entries/${id}`, {
              method: "DELETE",
              credentials: "include",
            });
            const result = await res.json();
            if (result.success) deletedCount++;
          }

          toast.success(`${deletedCount} écriture(s) supprimée(s)`);
          setSelectedEntries([]);
          queryClient.invalidateQueries({ queryKey: ["accounting-entries"] });
        } catch {
          toast.error("Erreur réseau lors de la suppression groupée");
        }
      },
    });
  };

  // Validation individuelle
  const handleValidateEntry = async (id: string) => {
    try {
      const res = await fetch(`/api/accounting/entries/${id}/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      const result = await res.json();
      if (result.success) {
        toast.success(result.message || "Écriture validée définitivement");
        queryClient.invalidateQueries({ queryKey: ["accounting-entries"] });
      } else {
        toast.error(result.error || "Erreur lors de la validation");
      }
    } catch {
      toast.error("Erreur réseau lors de la validation");
    }
  };

  // Extourne
  const handleReverseEntry = (id: string) => {
    setConfirmState({
      title: "Extourner cette écriture",
      description:
        "Une écriture inverse sera créée pour annuler comptablement cette pièce sans effacer la piste d'audit.",
      confirmLabel: "Créer l'extourne",
      variant: "default",
      action: async () => {
        try {
          const res = await fetch(`/api/accounting/entries/${id}/reverse`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
          });
          const result = await res.json();
          if (result.success) {
            toast.success(result.message || "Écriture d'extourne créée avec succès");
            queryClient.invalidateQueries({ queryKey: ["accounting-entries"] });
          } else {
            toast.error(result.error || "Impossible d'extourner cette écriture");
          }
        } catch {
          toast.error("Erreur réseau lors de l'extourne");
        }
      },
    });
  };

  // Duplication
  const handleDuplicateEntry = (entry: any) => {
    const validJournals = ["purchases", "sales", "bank", "cash", "payroll", "od"] as const;
    const journal = validJournals.includes(entry.journal) ? entry.journal : "od";
    const lines = Array.isArray(entry.lines)
      ? entry.lines.map((l: any) => ({
          account_code: l.account_code || l.account?.code || "",
          description: l.description || "",
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          third_party: l.third_party || undefined,
        }))
      : [];

    setDuplicateSource({
      date: new Date().toISOString().split("T")[0],
      journal,
      description: entry.description ? `Copie - ${entry.description}` : "",
      lines,
    });
    toast.info(`Pièce ${entry.reference} pré-remplie pour duplication`);
    setIsModalOpen(true);
  };

  // Suppression d'un brouillon
  const handleDeleteEntry = (id: string) => {
    setConfirmState({
      title: "Supprimer cette écriture brouillon",
      description: "Le brouillon sélectionné sera supprimé définitivement.",
      confirmLabel: "Supprimer",
      variant: "destructive",
      action: async () => {
        try {
          const res = await fetch(`/api/accounting/entries/${id}`, {
            method: "DELETE",
            credentials: "include",
          });
          const result = await res.json();
          if (result.success) {
            toast.success(result.message || "Brouillon supprimé");
            queryClient.invalidateQueries({ queryKey: ["accounting-entries"] });
          } else {
            toast.error(result.error || "Erreur lors de la suppression");
          }
        } catch {
          toast.error("Erreur réseau lors de la suppression");
        }
      },
    });
  };

  // Export CSV
  const handleExportCSV = (idsToExport?: string[]) => {
    const targetEntries = idsToExport && idsToExport.length > 0
      ? entries.filter((e) => idsToExport.includes(e.id))
      : entries;

    if (targetEntries.length === 0) {
      toast.info("Aucune écriture à exporter");
      return;
    }

    const headers = [
      "Date",
      "Piece",
      "Journal",
      "Compte",
      "Libelle",
      "Debit",
      "Credit",
      "Statut",
    ];
    const csvRows = targetEntries.flatMap((entry: any) =>
      (entry.lines || []).map((l: any) => [
        formatDate(entry.date),
        `"${entry.reference || ""}"`,
        `"${entry.journal || ""}"`,
        `"${l.account_code || ""}"`,
        `"${(l.description || entry.description || "").replace(/"/g, '""')}"`,
        l.debit || 0,
        l.credit || 0,
        `"${entry.status || ""}"`,
      ].join(","))
    );

    const blob = new Blob([[headers.join(","), ...csvRows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `journal-comptable-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success(`${targetEntries.length} pièce(s) exportée(s) en CSV`);
  };

  // Import CSV
  const handleImportCSV = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setCsvErrors(null);
    const reader = new FileReader();
    reader.onload = async (e) => {
      const text = e.target?.result as string;
      if (!text || !text.trim()) {
        setCsvErrors({ message: "Le fichier CSV sélectionné est vide" });
        return;
      }

      const parseResult = detectAndParseCSV(text);
      if (parseResult.entries.length === 0) {
        setCsvErrors({
          message: "Impossible d'extraire des écritures valides du fichier CSV",
          lines: [
            "Vérifiez que le fichier comporte les colonnes Date, Compte, Libellé, Débit et Crédit.",
            "Vérifiez que le séparateur utilisé est une virgule (,) ou un point-virgule (;).",
          ],
        });
        return;
      }

      try {
        const res = await fetch("/api/accounting/entries/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ entries: parseResult.entries }),
        });
        const result = await res.json();
        if (result.success) {
          const count = result.data?.count ?? parseResult.entries.length;
          toast.success(`${count} écriture${count > 1 ? "s" : ""} importée${count > 1 ? "s" : ""} avec succès`);
          queryClient.invalidateQueries({ queryKey: ["accounting-entries"] });
        } else {
          setCsvErrors({
            message: result.error || "Erreur retournée par le serveur lors de l'importation",
            lines: result.errors?.map((err: any) => `${err.field ? `${err.field}: ` : ""}${err.message}`) || [],
          });
        }
      } catch {
        setCsvErrors({ message: "Erreur de connexion avec le serveur lors de l'envoi du fichier CSV" });
      } finally {
        event.target.value = "";
      }
    };
    reader.readAsText(file);
  };

  // Bornes de pagination
  const startIdx = totalEntries === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(page * pageSize, totalEntries);
  const totalPages = Math.ceil(totalEntries / pageSize) || 1;

  if (isLockedModule("accounting_entries")) {
    return (
      <div className="space-y-4 max-w-[1600px] mx-auto pb-12 font-sans">
        <AccountingNav />
        <PlanLockedScreen module="accounting_entries" />
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto pb-12 font-sans">
      <AccountingNav />
      {isReadOnlyModule("accounting_entries") && (
        <PlanGateBanner module="accounting_entries" />
      )}

      {/* ========================================================================= */}
      {/* 1. EN-TÊTE DE PAGE (FORMAT STRICT DU DESIGN HTML)                         */}
      {/* ========================================================================= */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink font-sans">
            Journal des opérations
          </h1>
          <p className="text-sm text-text-muted mt-0.5">
            Toutes vos écritures comptables centralisées · Référentiel SYSCOHADA Révisé
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <PermissionGate module="accounting_entries" level="write">
            <input
              type="file"
              id="csv-import-file"
              className="hidden"
              accept=".csv"
              onChange={handleImportCSV}
            />
            <Button
              variant="outline"
              size="sm"
              disabled={!canWriteAccounting}
              onClick={() => document.getElementById("csv-import-file")?.click()}
              className="h-9 px-3 rounded bg-background text-ink border border-border hover:bg-background-secondary text-xs font-semibold"
            >
              <Upload className="w-4 h-4 mr-1.5 text-text-muted" />
              Importer CSV
            </Button>
          </PermissionGate>

          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExportCSV()}
            className="h-9 px-3 rounded bg-background text-ink border border-border hover:bg-background-secondary text-xs font-semibold"
          >
            <Download className="w-4 h-4 mr-1.5 text-text-muted" />
            Exporter
          </Button>

          <PermissionGate module="accounting_entries" level="write">
            <Button
              size="sm"
              disabled={!canWriteAccounting}
              onClick={() => {
                setDuplicateSource(null);
                setIsModalOpen(true);
              }}
              className="h-9 px-4 rounded bg-primary text-ink border border-ink/20 hover:brightness-95 font-semibold text-xs active:scale-[0.99] transition-all"
            >
              <Plus className="w-4 h-4 mr-1.5 stroke-[2.5]" />
              Nouvelle opération
            </Button>
          </PermissionGate>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* BANNIÈRE D'ERREUR D'IMPORT CSV SI APPLICABLE                             */}
      {/* ========================================================================= */}
      {csvErrors && (
        <div className="bg-error/10 border border-error/30 rounded p-4 text-ink relative">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-error shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold text-ink">Échec de l'importation CSV</h4>
                <p className="text-xs text-text-muted mt-0.5">{csvErrors.message}</p>
                {csvErrors.lines && csvErrors.lines.length > 0 && (
                  <ul className="mt-2 text-xs list-disc list-inside space-y-1 text-ink/90 font-mono">
                    {csvErrors.lines.map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <button
              onClick={() => setCsvErrors(null)}
              className="text-text-muted hover:text-ink p-1 rounded"
              title="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. LES 4 CARTES SYNTHÉTIQUES D'ÉQUILIBRE (FORMAT CARRÉ ROUNDED DU DESIGN) */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Carte 1 : Total Débit */}
        <div className="bg-background rounded p-4 border border-border flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-text-muted">
              Total Débit
            </span>
            <span className="px-1.5 py-0.5 rounded bg-background-secondary text-text-muted text-[10px] font-semibold">
              Mois
            </span>
          </div>
          <div className="mt-2">
            <div className="font-mono text-[22px] leading-tight font-bold tracking-tight text-ink tabular-nums">
              {formatCFA(totalDebit)}
            </div>
            <div className="text-xs text-text-muted mt-0.5">
              {allLines.length} imputations enregistrées
            </div>
          </div>
        </div>

        {/* Carte 2 : Total Crédit */}
        <div className="bg-background rounded p-4 border border-border flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-text-muted">
              Total Crédit
            </span>
            <span className="px-1.5 py-0.5 rounded bg-background-secondary text-text-muted text-[10px] font-semibold">
              Mois
            </span>
          </div>
          <div className="mt-2">
            <div className="font-mono text-[22px] leading-tight font-bold tracking-tight text-ink tabular-nums">
              {formatCFA(totalCredit)}
            </div>
            <div className="text-xs text-text-muted mt-0.5">
              Partie double respectée
            </div>
          </div>
        </div>

        {/* Carte 3 : Écart arithmétique (Balance) */}
        <div className="bg-background rounded p-4 border border-border flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-text-muted">
              Écart arithmétique
            </span>
            <span
              className={cn(
                "w-2 h-2 rounded-full",
                isBalanced ? "bg-success-deep" : "bg-error-deep"
              )}
            />
          </div>
          <div className="mt-2">
            <div className="flex items-center gap-1.5 font-bold text-lg text-ink font-mono">
              {isBalanced ? (
                <div className="flex items-center gap-1.5 text-success-deep">
                  <CheckCircle2 className="w-5 h-5 text-success-deep" />
                  <span>Équilibré</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-error-deep">
                  <AlertCircle className="w-5 h-5 text-error-deep" />
                  <span>Déséquilibré</span>
                </div>
              )}
            </div>
            <div className="text-xs text-text-muted mt-0.5 font-mono">
              Différence : {formatCFA(Math.abs(ecart))}
            </div>
          </div>
        </div>

        {/* Carte 4 : Brouillons à valider */}
        <div className="bg-background rounded p-4 border border-border flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-text-muted">
              Brouillons à valider
            </span>
            <span className="w-2 h-2 rounded-full bg-warning-deep" />
          </div>
          <div className="mt-2">
            <div className="font-mono text-[22px] leading-tight font-bold tracking-tight text-ink tabular-nums">
              {draftsCount} pièces
            </div>
            <div className="text-xs text-text-muted mt-0.5">
              En attente d'imputation définitive
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. BARRE DE FILTRAGE ET SÉLECTION (FORMAT DU DESIGN)                     */}
      {/* ========================================================================= */}
      <div className="bg-background rounded border border-border p-2 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2 shadow-sm">
        <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2">
          {/* Recherche */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher par libellé, compte, pièce..."
              className="pl-8 h-9 rounded bg-background border-border text-xs text-ink placeholder:text-text-muted focus-visible:ring-1 focus-visible:ring-primary"
            />
          </div>

          {/* Filtre Journal */}
          <div className="sm:w-44">
            <select
              value={journalFilter}
              onChange={(e) => {
                setJournalFilter(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 px-3 rounded bg-background border border-border text-xs text-ink focus:outline-none focus:border-ink/50"
            >
              <option value="all">Tous les journaux</option>
              <option value="purchases">Achats (ACH)</option>
              <option value="sales">Ventes (VTE)</option>
              <option value="bank">Banque (BQ)</option>
              <option value="payroll">Paie / Salaires (PAY)</option>
              <option value="cash">Caisse (CA)</option>
            </select>
          </div>

          {/* Filtre Statut */}
          <div className="sm:w-40">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 px-3 rounded bg-background border border-border text-xs text-ink focus:outline-none focus:border-ink/50"
            >
              <option value="all">Tous les statuts</option>
              <option value="validated">Validée</option>
              <option value="draft">Brouillon</option>
              <option value="locked">Verrouillée</option>
            </select>
          </div>

          {/* Filtre Période */}
          <div className="sm:w-56">
            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              className="w-full h-9 px-3 rounded bg-background border border-border text-xs text-ink focus:outline-none focus:border-ink/50"
            >
              <option value="all">Exercice 2026 (Complet)</option>
              <option value="current">Exercice 2026 (Mois en cours)</option>
            </select>
          </div>
        </div>

        {/* Bouton d'action groupée direct */}
        <div className="flex items-center justify-end border-t lg:border-t-0 pt-2 lg:pt-0 border-border">
          <PermissionGate module="accounting_entries" level="validate">
            <button
              disabled={selectedEntries.length === 0}
              onClick={handleBulkValidate}
              className={cn(
                "h-9 px-3 rounded border font-semibold text-xs flex items-center gap-1.5 transition-colors",
                selectedEntries.length > 0
                  ? "bg-primary text-ink border-ink/20 hover:brightness-95 cursor-pointer"
                  : "bg-background border-border text-text-muted cursor-not-allowed opacity-50"
              )}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Valider sélection ({selectedEntries.length})</span>
            </button>
          </PermissionGate>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. BARRE D'ACTIONS GROUPÉES ÉTENDUE LORSQUE COCHÉES                       */}
      {/* ========================================================================= */}
      {selectedEntries.length > 0 && (
        <div className="bg-background-secondary border border-border rounded p-2.5 flex flex-wrap items-center justify-between gap-2.5 animate-in fade-in-50 duration-150">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-primary text-ink text-xs font-bold font-mono">
              {selectedEntries.length}
            </span>
            <span className="text-xs font-semibold text-ink">
              sélectionnée{selectedEntries.length > 1 ? "s" : ""}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <PermissionGate module="accounting_entries" level="validate">
              <Button
                size="sm"
                onClick={handleBulkValidate}
                className="h-8 px-3 rounded text-xs font-semibold bg-primary text-ink hover:brightness-95"
              >
                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                Valider la sélection
              </Button>
            </PermissionGate>

            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExportCSV(selectedEntries)}
              className="h-8 px-3 rounded text-xs font-semibold border-border bg-background text-ink hover:bg-background-secondary"
            >
              <Download className="w-3.5 h-3.5 mr-1.5 text-text-muted" />
              Exporter
            </Button>

            <PermissionGate module="accounting_entries" level="full">
              <Button
                variant="outline"
                size="sm"
                onClick={handleBulkDelete}
                className="h-8 px-3 rounded text-xs font-semibold border-border text-error hover:bg-error/10 hover:border-error/40"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                Supprimer
              </Button>
            </PermissionGate>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedEntries([])}
              className="h-8 px-2 rounded text-xs text-text-muted hover:text-ink"
            >
              Désélectionner
            </Button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. TABLEAU GROUPÉ PAR PIÈCE COMPTABLE (FORMAT EXACT DU DESIGN)             */}
      {/* ========================================================================= */}
      <div className="bg-background rounded border border-border overflow-hidden shadow-sm">
        {/* En-tête global des colonnes fixe au défilement (Format carré / rounded) */}
        <div className="hidden lg:grid grid-cols-12 bg-background-secondary px-4 py-2.5 border-b border-border text-[11px] font-bold text-ink uppercase tracking-wider items-center select-none sticky top-0 z-10">
          <div className="col-span-1 flex items-center gap-3">
            <Checkbox
              checked={isAllSelected}
              onCheckedChange={toggleSelectAll}
              aria-label="Sélectionner toutes les pièces"
            />
            <span>Date</span>
          </div>
          <div className="col-span-2 pl-2">N° Pièce / Réf</div>
          <div className="col-span-1">Journal</div>
          <div className="col-span-4">Libellé principal</div>
          <div className="col-span-2 text-right">Total pièce</div>
          <div className="col-span-1 text-center">Statut</div>
          <div className="col-span-1 text-right">Actions</div>
        </div>

        {/* Corps du tableau */}
        {isLoading ? (
          <div className="p-4 space-y-2">
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className="h-11 w-full rounded" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          /* État vide */
          <div className="p-16 text-center flex flex-col items-center justify-center">
            <FileText className="w-12 h-12 text-text-muted/40 mb-3" />
            <h3 className="text-sm font-semibold text-ink">
              Aucune écriture sur cette période
            </h3>
            <p className="text-xs text-text-muted mt-1 max-w-sm mb-4">
              Aucune pièce comptable ne correspond à vos filtres actuels. Modifiez vos critères de recherche ou enregistrez une nouvelle pièce.
            </p>
            <PermissionGate module="accounting_entries" level="write">
              <Button
                size="sm"
                onClick={() => {
                  setDuplicateSource(null);
                  setIsModalOpen(true);
                }}
                className="bg-primary text-ink hover:brightness-95 font-semibold text-xs h-9 px-4 rounded"
              >
                <Plus className="w-4 h-4 mr-1.5 stroke-[2.5]" />
                Nouvelle opération
              </Button>
            </PermissionGate>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {entries.map((entry: any) => {
              const isExpanded = !!expandedPieces[entry.id];
              const isSelected = selectedEntries.includes(entry.id);
              const cleanStatus = getCleanStatus(entry.status);

              const journalInfo = JOURNAL_CONFIG[entry.journal] || {
                label: entry.journal,
                badge: entry.journal,
              };

              // Totaux de cette pièce
              let pieceDebit = 0;
              let pieceCredit = 0;
              (entry.lines || []).forEach((l: any) => {
                pieceDebit += Number(l.debit || 0);
                pieceCredit += Number(l.credit || 0);
              });
              const isPieceBalanced = Math.abs(pieceDebit - pieceCredit) < 0.01;

              return (
                <div key={entry.id} className="flex flex-col group/piece">
                  {/* Ligne d'en-tête de la pièce (Desktop) */}
                  <div
                    onClick={() => togglePiece(entry.id)}
                    className={cn(
                      "hidden lg:grid grid-cols-12 px-4 py-3 transition-colors items-center cursor-pointer select-none",
                      cleanStatus === "draft"
                        ? "bg-warning/5 hover:bg-warning/10"
                        : "bg-background hover:bg-background-secondary/60",
                      isSelected && "!bg-primary/10"
                    )}
                  >
                    {/* Checkbox & Date */}
                    <div
                      className="col-span-1 flex items-center gap-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleSelectEntry(entry.id)}
                        aria-label={`Sélectionner la pièce ${entry.reference}`}
                      />
                      <span className="font-mono text-xs font-semibold text-ink whitespace-nowrap">
                        {formatDate(entry.date)}
                      </span>
                    </div>

                    {/* Référence */}
                    <div className="col-span-2 pl-2 flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-xs font-bold text-ink tracking-tight truncate">
                        {entry.reference}
                      </span>
                    </div>

                    {/* Journal (Format carré rounded) */}
                    <div className="col-span-1">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-background-secondary text-ink border border-border">
                        {journalInfo.badge}
                      </span>
                    </div>

                    {/* Libellé principal */}
                    <div className="col-span-4 truncate pr-2">
                      <span
                        className="text-xs font-medium text-ink truncate block"
                        title={entry.description}
                      >
                        {entry.description}
                      </span>
                    </div>

                    {/* Total pièce */}
                    <div className="col-span-2 text-right">
                      <span className="font-mono text-xs font-bold text-ink tabular-nums">
                        {formatCFA(pieceDebit)}
                      </span>
                    </div>

                    {/* Statut (Format carré rounded avec contraste profond) */}
                    <div className="col-span-1 flex justify-center">
                      {cleanStatus === "draft" && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-semibold border bg-warning/20 text-warning-deep border-warning-deep/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-warning-deep" />
                          Brouillon
                        </span>
                      )}
                      {cleanStatus === "validated" && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-semibold border bg-success/20 text-success-deep border-success-deep/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-success-deep" />
                          Validée
                        </span>
                      )}
                      {cleanStatus === "locked" && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-semibold border bg-background-secondary text-ink border-border">
                          <Lock className="w-3 h-3 text-ink" />
                          Verrouillée
                        </span>
                      )}
                    </div>

                    {/* Actions contextuelles : bouton d'action + options + chevron */}
                    <div
                      className="col-span-1 flex items-center justify-end gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 rounded text-text-muted hover:text-ink hover:bg-background-secondary"
                            title="Options de l'écriture"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52 bg-background border-border shadow-md rounded">
                          <DropdownMenuItem
                            onClick={() => togglePiece(entry.id)}
                            className="text-xs cursor-pointer text-ink hover:bg-background-secondary rounded"
                          >
                            <Eye className="w-3.5 h-3.5 mr-2 text-text-muted" />
                            {isExpanded ? "Replier la pièce" : "Voir la pièce"}
                          </DropdownMenuItem>

                          <DropdownMenuItem
                            onClick={() => handleDuplicateEntry(entry)}
                            className="text-xs cursor-pointer text-ink hover:bg-background-secondary rounded"
                          >
                            <Copy className="w-3.5 h-3.5 mr-2 text-text-muted" />
                            Dupliquer
                          </DropdownMenuItem>

                          {cleanStatus !== "draft" && (
                            <DropdownMenuItem
                              onClick={() => handleReverseEntry(entry.id)}
                              className="text-xs cursor-pointer text-ink hover:bg-background-secondary font-medium rounded"
                            >
                              <RotateCcw className="w-3.5 h-3.5 mr-2 text-text-muted" />
                              Extourner
                            </DropdownMenuItem>
                          )}

                          <DropdownMenuItem
                            onClick={() => handleExportCSV([entry.id])}
                            className="text-xs cursor-pointer text-ink hover:bg-background-secondary rounded"
                          >
                            <Download className="w-3.5 h-3.5 mr-2 text-text-muted" />
                            Télécharger le justificatif
                          </DropdownMenuItem>

                          <DropdownMenuSeparator className="bg-border" />

                          <DropdownMenuItem
                            disabled={cleanStatus === "validated" || cleanStatus === "locked"}
                            onClick={() => handleDeleteEntry(entry.id)}
                            className={cn(
                              "text-xs cursor-pointer rounded",
                              cleanStatus === "draft"
                                ? "text-error hover:bg-error/10 focus:text-error"
                                : "text-text-muted opacity-50 cursor-not-allowed"
                            )}
                            title={
                              cleanStatus !== "draft"
                                ? "Une écriture validée ne peut pas être supprimée, utilisez l'extourne."
                                : "Supprimer cette écriture brouillon"
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5 mr-2" />
                            Supprimer
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>

                      {/* Bouton chevron */}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded text-text-muted hover:text-ink hover:bg-background-secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePiece(entry.id);
                        }}
                        title={isExpanded ? "Replier" : "Déplier"}
                      >
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 transition-transform duration-200",
                            isExpanded && "rotate-180"
                          )}
                        />
                      </Button>
                    </div>
                  </div>

                  {/* Ligne Mobile / Tablette (< lg) */}
                  <div
                    onClick={() => togglePiece(entry.id)}
                    className={cn(
                      "lg:hidden p-3.5 flex flex-col gap-2.5 cursor-pointer transition-colors border-b border-border/60",
                      cleanStatus === "draft"
                        ? "bg-warning/5 hover:bg-warning/10"
                        : "bg-background hover:bg-background-secondary/40",
                      isSelected && "!bg-primary/10"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className="flex items-center gap-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectEntry(entry.id)}
                        />
                        <span className="font-mono text-xs font-bold text-ink">
                          {entry.reference}
                        </span>
                      </div>

                      {/* Statut mobile */}
                      <div>
                        {cleanStatus === "draft" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border bg-warning/20 text-warning-deep border-warning-deep/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-warning-deep" />
                            Brouillon
                          </span>
                        )}
                        {cleanStatus === "validated" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border bg-success/20 text-success-deep border-success-deep/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-success-deep" />
                            Validée
                          </span>
                        )}
                        {cleanStatus === "locked" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border bg-background-secondary text-ink border-border">
                            <Lock className="w-2.5 h-2.5 text-ink" />
                            Verrouillée
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-xs font-medium text-ink line-clamp-2">
                      {entry.description}
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-border/50 text-xs">
                      <div className="flex items-center gap-2 text-text-muted">
                        <span className="font-mono text-ink font-medium">{formatDate(entry.date)}</span>
                        <span>·</span>
                        <span className="px-1.5 py-0.5 rounded bg-background-secondary text-[10px] border border-border text-ink">
                          {journalInfo.badge}
                        </span>
                      </div>

                      <div
                        className="flex items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="font-mono font-bold text-ink">
                          {formatCFA(pieceDebit)}
                        </span>

                        {cleanStatus === "draft" ? (
                          <Button
                            size="sm"
                            onClick={() => handleValidateEntry(entry.id)}
                            className="h-6 px-2 rounded text-[11px] font-semibold bg-primary text-ink hover:brightness-95"
                          >
                            Valider
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => togglePiece(entry.id)}
                            className="h-6 px-2 rounded text-[11px] font-medium border-border text-ink bg-background"
                          >
                            Voir
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* ================================================================= */}
                  {/* SOUS-ÉCRITURES DÉPLIABLES (STRUCTURE EXACTE DU DESIGN HTML)        */}
                  {/* ================================================================= */}
                  {isExpanded && (
                    <div className="flex flex-col bg-background-secondary/40 border-t border-border animate-in fade-in-50 duration-150">
                      {/* Sous-en-tête interne (Desktop) */}
                      <div className="hidden lg:grid grid-cols-12 px-4 py-1.5 bg-background-secondary text-[11px] font-semibold text-text-muted uppercase tracking-wider border-b border-border">
                        <div className="col-span-4 pl-8">Compte SYSCOHADA</div>
                        <div className="col-span-4">Libellé d'écriture</div>
                        <div className="col-span-2 text-right pr-4 border-r border-border">Débit</div>
                        <div className="col-span-2 text-right pr-4">Crédit</div>
                      </div>

                      {/* Liste des imputations comptables */}
                      {(entry.lines || []).map((line: any, idx: number) => {
                        const accountLabel =
                          line.account?.name || line.description || "Compte général";
                        return (
                          <div
                            key={line.id || idx}
                            className="px-4 py-2 border-b border-border/50 hover:bg-background-secondary/60 transition-colors text-xs"
                          >
                            {/* Version Desktop */}
                            <div className="hidden lg:grid grid-cols-12 items-center">
                              {/* Numéro de compte en gras + intitulé en gris moyen à côté */}
                              <div className="col-span-4 pl-8 flex items-center gap-2 min-w-0 pr-2">
                                <span className="font-mono font-bold text-ink shrink-0">
                                  {line.account_code}
                                </span>
                                <span className="text-text-muted truncate font-medium" title={accountLabel}>
                                  {accountLabel}
                                </span>
                              </div>

                              <div className="col-span-4 text-ink truncate pr-3">
                                {line.description || entry.description}
                              </div>

                              {/* Colonne Débit : texte sombre presque noir, tiret gris si vide */}
                              <div className="col-span-2 text-right pr-4 font-mono font-semibold tabular-nums text-ink border-r border-border">
                                {Number(line.debit) > 0 ? (
                                  formatCFA(line.debit)
                                ) : (
                                  <span className="text-text-muted select-none">—</span>
                                )}
                              </div>

                              {/* Colonne Crédit : texte sombre presque noir, tiret gris si vide */}
                              <div className="col-span-2 text-right pr-4 font-mono font-semibold tabular-nums text-ink">
                                {Number(line.credit) > 0 ? (
                                  formatCFA(line.credit)
                                ) : (
                                  <span className="text-text-muted select-none">—</span>
                                )}
                              </div>
                            </div>

                            {/* Version Mobile */}
                            <div className="lg:hidden flex flex-col gap-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-ink">
                                  {line.account_code}
                                </span>
                                <span className="text-text-muted truncate font-medium">
                                  {accountLabel}
                                </span>
                              </div>
                              <div className="text-[11px] text-ink/80">
                                {line.description || entry.description}
                              </div>
                              <div className="flex items-center justify-between font-mono text-[11px] pt-1">
                                <span>
                                  Débit :{" "}
                                  {Number(line.debit) > 0 ? (
                                    <strong className="text-ink">{formatCFA(line.debit)}</strong>
                                  ) : (
                                    <span className="text-text-muted">—</span>
                                  )}
                                </span>
                                <span>
                                  Crédit :{" "}
                                  {Number(line.credit) > 0 ? (
                                    <strong className="text-ink">{formatCFA(line.credit)}</strong>
                                  ) : (
                                    <span className="text-text-muted">—</span>
                                  )}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {/* Bandeau récapitulatif compact sous la pièce (Design HTML exact) */}
                      <div className="px-4 py-2 bg-background-secondary border-t border-border flex items-center justify-between flex-wrap gap-2 text-xs">
                        <div className="flex items-center gap-3 text-xs">
                          {isPieceBalanced ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-ink">
                              <CheckCircle2 className="w-4 h-4 text-success" />
                              Équilibrée
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-error">
                              <AlertCircle className="w-4 h-4 text-error" />
                              Déséquilibrée (Écart : {formatCFA(Math.abs(pieceDebit - pieceCredit))})
                            </span>
                          )}
                          <span className="text-border">|</span>
                          <span className="font-mono text-ink text-[12px]">
                            Total débit : <strong className="text-ink">{formatCFA(pieceDebit)}</strong>
                          </span>
                          <span className="text-border">·</span>
                          <span className="font-mono text-ink text-[12px]">
                            Total crédit : <strong className="text-ink">{formatCFA(pieceCredit)}</strong>
                          </span>
                        </div>

                        {cleanStatus === "draft" && (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleValidateEntry(entry.id)}
                              className="h-6 px-2.5 rounded bg-background border border-border text-ink text-[11px] font-semibold hover:bg-background-secondary transition-colors"
                            >
                              Imputer définitivement
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ========================================================================= */}
        {/* 6. PIED DE TABLEAU AVEC PAGINATION CONFORME (FORMAT DU DESIGN)            */}
        {/* ========================================================================= */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 border-t border-border text-xs text-text-muted bg-background select-none">
          {/* Format « 1 à 10 sur 21 pièces » */}
          <div className="flex items-center gap-2">
            <span className="font-semibold text-ink">
              {startIdx} à {endIdx} sur {totalEntries} pièce{totalEntries > 1 ? "s" : ""}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Sélecteur Lignes par page */}
            <div className="flex items-center gap-1.5">
              <span className="text-text-muted">Lignes par page :</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 px-2 rounded border border-border bg-background text-xs font-semibold text-ink focus:outline-none focus:border-ink/50"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>

            {/* Boutons Précédent / Suivant et bouton numéro carré */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="h-8 px-2.5 rounded bg-background border border-border text-ink hover:bg-background-secondary transition-colors disabled:opacity-50 text-xs font-semibold"
              >
                Précédent
              </button>
              <div className="h-8 w-8 rounded bg-primary text-ink border border-ink/20 font-semibold flex items-center justify-center text-xs">
                {page}
              </div>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= totalPages}
                className="h-8 px-2.5 rounded bg-background border border-border text-ink hover:bg-background-secondary transition-colors disabled:opacity-50 text-xs font-semibold"
              >
                Suivant
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 7. MODALE DE SAISIE COMPTABLE (PIÈCE EN PARTIE DOUBLE SYSCOHADA)          */}
      {/* ========================================================================= */}
      <JournalEntryModal
        isOpen={isModalOpen}
        initialData={duplicateSource}
        onClose={() => {
          setIsModalOpen(false);
          setDuplicateSource(null);
        }}
        onSuccess={() => {
          setIsModalOpen(false);
          setDuplicateSource(null);
          queryClient.invalidateQueries({ queryKey: ["accounting-entries"] });
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => {
          if (!open) setConfirmState(null);
        }}
        title={confirmState?.title || ""}
        description={confirmState?.description || ""}
        confirmLabel={confirmState?.confirmLabel || "Confirmer"}
        variant={confirmState?.variant || "destructive"}
        isLoading={isConfirmLoading}
        onConfirm={async () => {
          if (!confirmState) return;
          setIsConfirmLoading(true);
          try {
            await confirmState.action();
            setConfirmState(null);
          } finally {
            setIsConfirmLoading(false);
          }
        }}
      />
    </div>
  );
};

export default Comptabilite;