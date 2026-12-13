"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import {
  Plus,
  Search,
  Download,
  Mail,
  MoreHorizontal,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  Loader2,
  Clock,
  FileCheck,
  Eye,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Trash2,
  X,
  XCircle,
  Send,
  FileText,
  Building2,
  Printer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetcher, dispatchPlanLimitIfApplicable } from "@/lib/fetcher";
import { usePlanCapabilities, BILLING_CAPABILITIES_QUERY_KEY } from "@/hooks/usePlanCapabilities";
import { formatCFA, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebounce } from "@/hooks/use-debounce";
import { InvoiceModal } from "@/components/invoices/InvoiceModal";
import { DownloadPdfButton } from "@/components/invoices/DownloadPdfButton";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { InvoicePdfPreviewModal } from "@/components/invoices/InvoicePdfPreviewModal";
import { PermissionGate } from "@/components/PermissionGate";
import { StatsCard } from "@/components/ui/stats-card";
import { DataTablePagination } from "@/components/ui/data-table-pagination";
import { toast } from "sonner";
import { getQueuedInvoices, dequeueInvoice, incrementAttempts } from "@/lib/offline-queue";
import {
  getPreferredPrintFormat,
  setPreferredPrintFormat,
  printInvoicePdf,
  PRINT_FORMAT_LABELS,
  type InvoicePrintFormat,
} from "@/lib/print-invoice";

const tabs = [
  { id: "factures", label: "Factures de vente" },
  { id: "devis", label: "Devis" },
  { id: "avoirs", label: "Factures d'avoir" },
] as const;
type Tab = (typeof tabs)[number]["id"];

export const Facturation = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = (searchParams.get("tab") as Tab) || "factures";
  const { capabilities, isQuotaReached } = usePlanCapabilities();
  const invLimit = capabilities?.limits?.max_invoices_per_month ?? null;
  const invUsed = capabilities?.usage?.certified_invoices_this_month ?? 0;
  const invQuotaReached = isQuotaReached("certified_invoices_per_month");

  const [query, setQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedInvoiceDetail, setSelectedInvoiceDetail] = useState<any | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<any | null>(null);
  const [emailInvoice, setEmailInvoice] = useState<any | null>(null);
  const [reopenEmailInvoice, setReopenEmailInvoice] = useState<any | null>(null);
  const [emailModalTab, setEmailModalTab] = useState<"compose" | "preview">("compose");
  const [emailTo, setEmailTo] = useState("");
  const [emailCcList, setEmailCcList] = useState<string[]>([]);
  const [emailCcDraft, setEmailCcDraft] = useState("");
  const [emailCcError, setEmailCcError] = useState<string | null>(null);
  const [showCcField, setShowCcField] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailFormat, setEmailFormat] = useState<InvoicePrintFormat>("a4");
  const [preferredPrintFormat, setPreferredPrintFormatState] = useState<InvoicePrintFormat>("ticket");
  const [printingInvoiceId, setPrintingInvoiceId] = useState<string | null>(null);
  const [justValidatedInvoice, setJustValidatedInvoice] = useState<any | null>(null);
  const [emailMessage, setEmailMessage] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [isCopiedCode, setIsCopiedCode] = useState(false);
  const [deleteTargetInvoice, setDeleteTargetInvoice] = useState<{ id: string; reference: string } | null>(null);
  const [isDeletingInvoice, setIsDeletingInvoice] = useState(false);

  useEffect(() => {
    setPreferredPrintFormatState(getPreferredPrintFormat());
  }, []);

  const handleChangePrintFormat = (next: InvoicePrintFormat) => {
    setPreferredPrintFormatState(next);
    setPreferredPrintFormat(next);
    toast.success(`Format d'impression par défaut : ${PRINT_FORMAT_LABELS[next]}`);
  };

  const handleQuickPrint = async (
    inv: { id: string; reference?: string | null },
    overrideFormat?: InvoicePrintFormat
  ) => {
    if (!inv?.id || printingInvoiceId) return;
    const fmt = overrideFormat ?? preferredPrintFormat;
    setPrintingInvoiceId(inv.id);
    try {
      await printInvoicePdf(inv.id, fmt);
    } catch (err: any) {
      toast.error(err?.message || "Impossible de lancer l'impression.");
    } finally {
      setPrintingInvoiceId(null);
    }
  };

  const openEmailModal = (inv: any) => {
    const docLabel =
      inv.type === "quote"
        ? "Devis"
        : inv.type === "credit_note"
        ? "Facture d'avoir"
        : "Facture";
    setEmailInvoice(inv);
    setReopenEmailInvoice(null);
    setEmailModalTab("compose");
    setEmailTo(inv.client?.email || "");
    setEmailCcList([]);
    setEmailCcDraft("");
    setEmailCcError(null);
    setShowCcField(false);
    setEmailSubject(`${docLabel} ${inv.reference || ""}`.trim());
    setEmailFormat("a4");
    const issuerName = inv.company?.name || "notre entreprise";
    setEmailMessage(
      `Veuillez trouver ci-joint le document ${inv.reference || ""} émis par ${issuerName} au format PDF.`
    );
  };

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const parseCcCandidate = (
    raw: string,
    existing: string[],
    primaryTo: string
  ): { added: string[]; error: string | null } => {
    const entries = raw
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (entries.length === 0) {
      return { added: [], error: "Saisissez une adresse e-mail avant de cliquer sur Ajouter." };
    }
    const primaryLower = primaryTo.trim().toLowerCase();
    const seen = new Set(existing.map((e) => e.toLowerCase()));
    const added: string[] = [];

    for (const entry of entries) {
      if (!EMAIL_REGEX.test(entry)) {
        return { added: [], error: `Adresse e-mail invalide : ${entry}` };
      }
      const lower = entry.toLowerCase();
      if (primaryLower && lower === primaryLower) {
        return {
          added: [],
          error: "Cette adresse correspond déjà au destinataire principal.",
        };
      }
      if (seen.has(lower)) {
        return { added: [], error: `L'adresse ${entry} est déjà en copie.` };
      }
      if (existing.length + added.length >= 5) {
        return { added: [], error: "Maximum 5 adresses e-mail en copie (CC)." };
      }
      seen.add(lower);
      added.push(entry);
    }

    return { added, error: null };
  };

  const handleAddCcEmail = () => {
    const { added, error } = parseCcCandidate(emailCcDraft, emailCcList, emailTo);
    if (error) {
      setEmailCcError(error);
      return;
    }
    setEmailCcList((prev) => [...prev, ...added]);
    setEmailCcDraft("");
    setEmailCcError(null);
  };

  const handleRemoveCcEmail = (address: string) => {
    setEmailCcList((prev) => prev.filter((item) => item !== address));
    setEmailCcError(null);
  };

  const handleSendInvoiceEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInvoice?.id) return;
    const targetEmail = emailTo.trim();
    if (!targetEmail || !EMAIL_REGEX.test(targetEmail)) {
      setEmailModalTab("compose");
      toast.error("Saisissez une adresse e-mail valide pour le destinataire.");
      return;
    }
    if (!emailSubject.trim()) {
      setEmailModalTab("compose");
      toast.error("Saisissez un objet pour l'e-mail.");
      return;
    }

    let finalCcList = emailCcList.filter(
      (addr) => addr.toLowerCase() !== targetEmail.toLowerCase()
    );
    if (emailCcDraft.trim()) {
      const { added, error } = parseCcCandidate(emailCcDraft, finalCcList, targetEmail);
      if (error) {
        setEmailModalTab("compose");
        setShowCcField(true);
        setEmailCcError(error);
        toast.error(error);
        return;
      }
      finalCcList = [...finalCcList, ...added];
    }

    setSendingEmail(true);
    try {
      const res = await fetch(`/api/invoices/${emailInvoice.id}/send-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          to: targetEmail,
          cc: finalCcList.length > 0 ? finalCcList : undefined,
          subject: emailSubject.trim(),
          format: emailFormat,
          message: emailMessage.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401 || res.status === 403) {
        window.location.href = "/login";
        return;
      }
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Échec d'envoi (HTTP ${res.status})`);
      }
      toast.success(data.message || `Facture envoyée à ${targetEmail}`);
      setEmailInvoice(null);
    } catch (err: any) {
      toast.error(err?.message || "Impossible d'envoyer l'e-mail.");
    } finally {
      setSendingEmail(false);
    }
  };

  const queryClient = useQueryClient();
  const debouncedQuery = useDebounce(query, 400);

  const setTab = (t: Tab) => {
    setCurrentPage(1);
    const params = new URLSearchParams(searchParams.toString());
    if (t === "factures") params.delete("tab");
    else params.set("tab", t);
    router.push(`${pathname}?${params.toString()}`);
  };

  useEffect(() => {
    if (searchParams.get("action") === "new") {
      setIsModalOpen(true);
      const params = new URLSearchParams(searchParams.toString());
      params.delete("action");
      router.replace(`${pathname}?${params.toString()}`);
    }
  }, [searchParams, pathname, router]);

  // Récupération des KPIs statistiques
  const { data: stats, isLoading: statsLoading } = useQuery<any>({
    queryKey: ["invoice-stats"],
    queryFn: () => fetcher("/api/invoices/stats"),
  });

  const currentType = tab === "devis" ? "quote" : tab === "avoirs" ? "credit_note" : "invoice";

  // Récupération paginée des documents
  const { data: invoicesResponse, isLoading: invoicesLoading } = useQuery<any>({
    queryKey: ["invoices", currentType, debouncedQuery, currentPage, pageSize],
    queryFn: async () => {
      const res = await fetch(
        `/api/invoices?type=${currentType}&page=${currentPage}&limit=${pageSize}${
          debouncedQuery ? `&search=${encodeURIComponent(debouncedQuery)}` : ""
        }`,
        { credentials: "include" }
      );
      return res.json();
    },
  });

  const invoices: any[] = invoicesResponse?.data || [];
  const totalCount = invoicesResponse?.total ?? (Array.isArray(invoicesResponse) ? invoicesResponse.length : 0);
  const totalPages = invoicesResponse?.total_pages || Math.max(1, Math.ceil(totalCount / pageSize));

  // Gestion des factures en attente e-MECeF & hors-ligne
  const pendingInvoices = useMemo(
    () =>
      invoices.filter(
        (i) =>
          i.mecef_status === "awaiting_manual_normalization" || i.mecef_status === "verification_failed"
      ),
    [invoices]
  );
  const offlineCount = getQueuedInvoices().length;
  const showBanner = pendingInvoices.length > 0 || offlineCount > 0;
  const [retransmitting, setRetransmitting] = useState(false);

  const handleRetryMecef = async (invoiceId: string) => {
    try {
      const resp = await fetch(`/api/invoices/${invoiceId}/retry-mecef`, {
        method: "POST",
        credentials: "include",
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success(result.message || "Facture normalisée avec succès");
        queryClient.invalidateQueries({ queryKey: ["invoices"] });
        queryClient.invalidateQueries({ queryKey: ["invoice-stats"] });
        queryClient.invalidateQueries({ queryKey: BILLING_CAPABILITIES_QUERY_KEY });
      } else {
        dispatchPlanLimitIfApplicable(result);
        toast.error(result.error || "Échec de la normalisation DGI");
      }
    } catch {
      toast.error("Erreur de connexion au serveur DGI");
    }
  };

  const handleRetransmitAll = async () => {
    setRetransmitting(true);
    for (const inv of pendingInvoices) {
      await handleRetryMecef(inv.id);
    }
    const queued = getQueuedInvoices();
    let successCount = 0;
    for (const entry of queued) {
      incrementAttempts(entry.id);
      try {
        const resp = await fetch("/api/invoices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(entry.payload),
        });
        const result = await resp.json();
        if (resp.ok && result.success) {
          dequeueInvoice(entry.id);
          successCount++;
        }
      } catch {
        // Mode hors ligne
      }
    }
    if (successCount > 0) {
      toast.success(`${successCount} facture(s) transmise(s) avec succès.`);
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["invoice-stats"] });
    }
    setRetransmitting(false);
  };

  const handleValidateInvoice = async (inv: any) => {
    try {
      const res = await fetch(`/api/invoices/${inv.id}/validate`, {
        method: "POST",
        credentials: "include",
      });
      const result = await res.json();
      if (result.success) {
        const validated = result.data || inv;
        setJustValidatedInvoice(validated);
        toast.success(result.message || "Facture validée et transmise à la DGI", {
          action: {
            label: "Imprimer",
            onClick: () => void handleQuickPrint(validated),
          },
          duration: 10000,
        });
        queryClient.invalidateQueries({ queryKey: ["invoices"] });
        queryClient.invalidateQueries({ queryKey: ["invoice-stats"] });
        queryClient.invalidateQueries({ queryKey: BILLING_CAPABILITIES_QUERY_KEY });
      } else {
        dispatchPlanLimitIfApplicable(result);
        toast.error(result.error || "Erreur de validation");
      }
    } catch {
      toast.error("Erreur réseau");
    }
  };

  const handleConvertToInvoice = async (quote: any) => {
    try {
      const resp = await fetch(`/api/invoices/${quote.id}/convert`, {
        method: "POST",
        credentials: "include",
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success(result.message || "Devis converti en facture avec succès");
        queryClient.invalidateQueries({ queryKey: ["invoices"] });
        queryClient.invalidateQueries({ queryKey: ["invoice-stats"] });
        queryClient.invalidateQueries({ queryKey: BILLING_CAPABILITIES_QUERY_KEY });
        router.push(pathname);
      } else {
        dispatchPlanLimitIfApplicable(result);
        toast.error(result.error || "Échec de la conversion");
      }
    } catch {
      toast.error("Erreur de connexion");
    }
  };

  // Export CSV propre et certifié
  const handleExportCsv = () => {
    if (invoices.length === 0) {
      toast.info("Aucune donnée à exporter");
      return;
    }
    const headers = [
      "Référence",
      "Client",
      "IFU Client",
      "Date émission",
      "Date échéance",
      "Total HT",
      "TVA",
      "Total TTC",
      "Statut",
      "Code e-MECeF",
    ];
    const rows = invoices.map((inv) => [
      inv.reference,
      inv.client?.name || "Client comptant",
      inv.client?.ifu || "",
      inv.issue_date?.slice(0, 10),
      inv.due_date?.slice(0, 10),
      inv.subtotal_ht,
      inv.vat_amount,
      inv.total_ttc,
      inv.status,
      inv.mecef_dgi_code || "",
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(";"), ...rows.map((e) => e.join(";"))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `export-${tab}-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Export CSV téléchargé avec succès");
  };

  const isMecefConfigured = stats?.mecef_configured ?? true;

  return (
    <div className="space-y-space-md">
      {/* 1. EN-TÊTE DE LA PAGE */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Facturation & e-MECeF</h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <p className="text-xs text-muted font-medium">
              Émission de factures, devis, avoirs et normalisation certifiée DGI Bénin
            </p>
            {invLimit !== null && (
              <Link
                href="/parametres?tab=billing"
                className={cn(
                  "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold tabular-nums border transition-colors",
                  invQuotaReached
                    ? "bg-warning/15 text-ink border-warning/40 hover:bg-warning/25"
                    : "bg-background text-text-muted border-border hover:text-ink"
                )}
              >
                Factures certifiées ce mois : {invUsed} / {invLimit}
              </Link>
            )}
          </div>
        </div>
        <div>
          <PermissionGate
            module={tab === "devis" ? "quotes" : tab === "avoirs" ? "credit_notes" : "invoices"}
            level="write"
          >
            <Button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="bg-primary text-ink text-xs font-bold hover:brightness-95 active:scale-[0.99] transition-all shadow-sm flex items-center gap-1.5 h-9 px-space-md rounded"
            >
              <Plus className="w-4 h-4 text-ink" />
              <span>
                {tab === "devis"
                  ? "Nouveau devis"
                  : tab === "avoirs"
                  ? "Nouvel avoir"
                  : "Nouvelle facture"}
              </span>
            </Button>
          </PermissionGate>
        </div>
      </section>

      {!statsLoading && stats && !isMecefConfigured && (
        <aside
          role="alert"
          className="bg-warning/15 border border-warning/40 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-ink"
        >
          <div className="flex items-start sm:items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <div>
              <p className="font-semibold text-ink">
                Jeton e-MECeF DGI non configuré : certification fiscale désactivée
              </p>
              <p className="text-muted mt-0.5">
                Vos factures restent enregistrées en brouillon (sans valeur fiscale DGI) tant que votre jeton n&apos;est pas configuré. Les devis et brouillons restent disponibles.
              </p>
            </div>
          </div>
          <Link
            href="/parametres?tab=mecef"
            className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-lg bg-background border border-border text-ink font-semibold hover:bg-background-secondary transition-colors shrink-0"
          >
            Configurer e-MECeF
          </Link>
        </aside>
      )}

      {/* 2. GRILLE DES 4 CARTES KPI STATISTIQUES (Composant StatsCard issu de 21st.dev id: 7841) */}
      <section
        aria-label="Statistiques de facturation"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md"
      >
        {/* Metric 1 : Encaissé total */}
        <StatsCard
          title="Encaissé total"
          currentValue={stats?.total_revenue || 0}
          valuePostfix=" F CFA"
          description={`${stats?.status_counts?.paid || 0} règlement(s) reçu(s) ce mois`}
          tooltipText="Total des règlements clients effectivement perçus au cours du mois actif."
          trendBadge={
            typeof stats?.revenue_trend_pct === "number" ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-[11px] font-semibold px-1.5 py-0.5 rounded tnum border",
                  stats.revenue_trend_pct >= 0
                    ? "text-ink bg-success/20 border-success/30"
                    : "text-ink bg-error/15 border-error/30"
                )}
              >
                {stats.revenue_trend_pct >= 0
                  ? `+${stats.revenue_trend_pct}%`
                  : `${stats.revenue_trend_pct}%`}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted bg-background-secondary px-1.5 py-0.5 rounded border border-border">
                Mois actif
              </span>
            )
          }
          footer={
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="text-[11px] font-medium">
                {stats?.status_counts?.paid || 0} reçus ce mois
              </span>
              <svg
                className="w-16 h-5 text-success overflow-visible"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 64 20"
                aria-hidden="true"
              >
                <path
                  d="M0 16 L12 14 L24 17 L36 9 L48 11 L64 3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          }
        />

        {/* Metric 2 : Créances clients */}
        <StatsCard
          title="Créances clients"
          currentValue={stats?.unpaid_amount || 0}
          valuePostfix=" F CFA"
          description="Factures validées restant dues par vos clients"
          tooltipText="Montant total des factures de vente validées non soldées."
          trendBadge={
            <span className="inline-flex items-center text-[10px] font-semibold text-ink bg-warning/20 px-1.5 py-0.5 rounded border border-warning/30">
              {stats?.status_counts?.overdue
                ? `${stats.status_counts.overdue} en retard`
                : "À échéance"}
            </span>
          }
          footer={
            <div className="space-y-1.5">
              <div className="w-full h-1.5 bg-border/40 rounded-full overflow-hidden flex">
                <div
                  className="h-full bg-ink/70"
                  style={{ width: "65%" }}
                  title="À échéance régulière"
                />
                <div
                  className="h-full bg-warning"
                  style={{ width: "35%" }}
                  title="Échu à relancer"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted tnum font-medium">
                <span>{formatCFA((stats?.unpaid_amount || 0) * 0.65)} en cours</span>
                <span className="text-ink font-semibold">
                  {formatCFA((stats?.unpaid_amount || 0) * 0.35)} échu
                </span>
              </div>
            </div>
          }
        />

        {/* Metric 3 : Brouillons */}
        <StatsCard
          title="Brouillons"
          currentValue={stats?.status_counts?.draft || 0}
          description={`${stats?.status_counts?.draft || 0} facture(s) non validée(s)`}
          tooltipText="Factures en cours d'édition n'ayant pas encore reçu d'attestation e-MECeF."
          trendBadge={
            <span className="text-[11px] font-semibold text-ink bg-background border border-border px-1.5 py-0.5 rounded">
              En attente
            </span>
          }
          footer={
            <div className="flex items-center justify-between text-xs text-muted font-medium">
              <span className="text-[11px]">En attente de validation</span>
              <span className="text-[11px] font-medium text-ink">À certifier</span>
            </div>
          }
        />

        {/* Metric 4 : Total émis */}
        <StatsCard
          title="Total émis"
          currentValue={stats?.total_count || 0}
          description="Volume de factures émises sur la période"
          tooltipText="Nombre total de documents émis (factures, devis, avoirs) et CA correspondant."
          trendBadge={
            <span className="text-[11px] font-medium text-muted">Mois actif</span>
          }
          footer={
            <div className="flex items-center justify-between text-xs text-muted font-medium">
              <span className="text-[11px]">
                {stats?.total_count || 0} document(s) émis
              </span>
              <span className="text-[11px] font-semibold text-ink tnum">
                {formatCFA(stats?.total_revenue || 0)}
              </span>
            </div>
          }
        />
      </section>

      {/* 3. CONTENEUR PRINCIPAL DU TABLEAU DE DONNÉES */}
      <div className="rounded-xl border border-border bg-background shadow-xs overflow-hidden">
        {/* Onglets de documents */}
        <nav
          aria-label="Onglets de documents"
          className="border-b border-border flex space-x-6 px-4 pt-2 text-xs font-semibold"
        >
          {tabs.map((t) => {
            const isActive = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "pb-3 text-xs tracking-wide transition-colors relative",
                  isActive
                    ? "text-ink font-bold border-b-2 border-primary"
                    : "text-muted hover:text-ink border-b-2 border-transparent font-medium"
                )}
              >
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* Barre d'outils & filtres */}
        <section className="p-space-md flex flex-col sm:flex-row items-center justify-between gap-space-sm border-b border-border bg-background-secondary/30">
          <div className="relative w-full sm:w-96">
            <Search className="w-4 h-4 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Rechercher client, référence, code MECeF..."
              className="pl-9 pr-12 h-9 text-xs bg-background border-border text-ink focus:border-ink placeholder:text-muted"
            />
            <div className="absolute inset-y-0 right-0 pr-2 flex items-center pointer-events-none">
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono text-muted border border-border rounded bg-background font-medium">
                ⌘ K
              </kbd>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto w-full sm:w-auto justify-end">
            <div className="inline-flex items-center gap-1.5 bg-background border border-border rounded-md px-2.5 min-h-[44px] sm:min-h-[36px]">
              <Printer className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
              <label htmlFor="preferred-print-format" className="text-[11px] text-muted hidden md:inline">
                Impression :
              </label>
              <select
                id="preferred-print-format"
                value={preferredPrintFormat}
                onChange={(e) => handleChangePrintFormat(e.target.value as InvoicePrintFormat)}
                aria-label="Format d'impression par défaut"
                className="bg-transparent text-xs font-medium text-ink focus:outline-none py-1 pr-1"
              >
                <option value="ticket">Ticket 80mm</option>
                <option value="ticket58">Ticket 58mm</option>
                <option value="a4">A4 (PDF)</option>
              </select>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              className="min-h-[44px] sm:min-h-[36px] text-xs font-medium border-border hover:bg-background-secondary text-ink flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-ink" />
              <span>Exporter</span>
            </Button>
          </div>
        </section>

        {/* Bandeau d'impression immédiate post-validation */}
        {justValidatedInvoice && (
          <aside
            role="status"
            className="m-space-md bg-success/15 border border-success/40 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm text-xs text-ink"
          >
            <div className="flex items-start sm:items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-ink shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
              <div>
                <p className="font-semibold text-ink">
                  Document {justValidatedInvoice.reference} prêt à imprimer
                </p>
                <p className="text-muted mt-0.5">
                  {justValidatedInvoice.client?.name
                    ? `Client : ${justValidatedInvoice.client.name} · `
                    : ""}
                  Format actif : {PRINT_FORMAT_LABELS[preferredPrintFormat]}.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
              <Button
                type="button"
                size="sm"
                disabled={printingInvoiceId === justValidatedInvoice.id}
                onClick={() => void handleQuickPrint(justValidatedInvoice)}
                className="min-h-[44px] sm:min-h-[36px] bg-primary text-ink text-xs font-semibold hover:bg-primary/90"
              >
                {printingInvoiceId === justValidatedInvoice.id ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Printer className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                )}
                <span>Imprimer</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPreviewInvoice(justValidatedInvoice)}
                className="min-h-[44px] sm:min-h-[36px] border-border bg-background text-ink text-xs"
              >
                <Eye className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                <span>Aperçu</span>
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => setJustValidatedInvoice(null)}
                aria-label="Fermer la notification d'impression"
                className="min-h-[44px] min-w-[44px] sm:h-9 sm:w-9 sm:min-h-0 sm:min-w-0 text-muted hover:text-ink"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </Button>
            </div>
          </aside>
        )}

        {/* Bannière d'alerte e-MECeF DGI */}
        {showBanner && (
          <aside
            role="alert"
            className="m-space-md bg-warning/10 border border-warning/30 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm text-xs text-ink"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
              <span>
                {pendingInvoices.length > 0 && (
                  <>
                    <strong className="font-bold">{pendingInvoices.length} facture(s)</strong> en attente de
                    confirmation auprès de la DGI (e-MECeF).{" "}
                  </>
                )}
                {offlineCount > 0 && (
                  <>
                    <strong className="font-bold">{offlineCount} facture(s)</strong> sauvegardée(s) en local (hors-ligne).
                  </>
                )}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={retransmitting}
              onClick={handleRetransmitAll}
              className="h-7 text-xs font-semibold bg-background border-border hover:bg-background-secondary text-ink self-end sm:self-auto"
            >
              {retransmitting ? (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 mr-1.5 text-ink" />
              )}
              <span>Retransmettre tout</span>
            </Button>
          </aside>
        )}

        {/* 4. VUE MOBILE EN CARTES EMPILÉES (< lg) & TABLEAU DESKTOP (>= lg) */}
        <div className="lg:hidden divide-y divide-border">
          {invoicesLoading ? (
            [...Array(Math.min(pageSize, 5))].map((_, i) => (
              <div key={i} className="p-4 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-10 w-full" />
              </div>
            ))
          ) : invoices.length === 0 ? (
            <div className="py-12 px-4 text-center text-muted text-xs italic">
              Aucun document trouvé pour ce critère.
            </div>
          ) : (
            invoices.map((inv) => {
              const isDraft = inv.status === "draft";
              const isFailedMecef = inv.mecef_status === "verification_failed";
              return (
                <div key={inv.id} className="p-4 space-y-3 bg-background">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-xs text-ink">{inv.reference}</p>
                      <p className="text-xs font-medium text-ink truncate mt-0.5">
                        {inv.client?.name || "Client comptant"}
                      </p>
                      <p className="text-[11px] text-muted tnum mt-0.5">
                        Émis le {formatDate(inv.issue_date)} · Échéance {formatDate(inv.due_date)}
                      </p>
                    </div>
                    <p className="font-bold text-sm text-ink tnum shrink-0">
                      {formatCFA(inv.total_ttc)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={inv.status} />
                    <MecefCertificationBadge
                      invoice={inv}
                      onRetry={() => handleRetryMecef(inv.id)}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {isDraft && (
                      <PermissionGate module="invoices" level="validate">
                        <Button
                          type="button"
                          onClick={() => handleValidateInvoice(inv)}
                          className="min-h-[44px] px-3 bg-primary text-ink text-xs font-semibold hover:brightness-95"
                        >
                          <Check className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                          <span>Valider</span>
                        </Button>
                      </PermissionGate>
                    )}
                    {isFailedMecef && (
                      <Button
                        type="button"
                        onClick={() => handleRetryMecef(inv.id)}
                        className="min-h-[44px] px-3 bg-warning/20 text-ink text-xs font-semibold border border-warning/30"
                      >
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                        <span>Réessayer</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={printingInvoiceId === inv.id}
                      onClick={() => void handleQuickPrint(inv)}
                      className="min-h-[44px] px-3 border-border text-ink text-xs"
                    >
                      {printingInvoiceId === inv.id ? (
                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Printer className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                      )}
                      <span>Imprimer</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setPreviewInvoice(inv)}
                      className="min-h-[44px] px-3 border-border text-ink text-xs"
                    >
                      <Eye className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                      <span>Aperçu</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSelectedInvoiceDetail(inv)}
                      className="min-h-[44px] px-3 border-border text-ink text-xs"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                      <span>Détails</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => openEmailModal(inv)}
                      className="min-h-[44px] px-3 border-border text-ink text-xs"
                    >
                      <Mail className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                      <span>E-mail</span>
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="border-b border-border bg-background-secondary text-muted font-semibold tracking-wider text-[11px] uppercase">
              <tr>
                <th className="py-3 px-4">Référence</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Échéance</th>
                <th className="py-3 px-4 text-right">Montant TTC</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-4">Certif. e-MECeF</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-ink">
              {invoicesLoading ? (
                [...Array(pageSize)].map((_, i) => (
                  <tr key={i} className="border-b border-border">
                    <td colSpan={8} className="py-3 px-4">
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-muted text-xs italic">
                    Aucun document trouvé pour ce critère.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => {
                  const isDraft = inv.status === "draft";
                  const isFailedMecef = inv.mecef_status === "verification_failed";

                  return (
                    <tr
                      key={inv.id}
                      className="hover:bg-background-secondary/50 transition-colors group"
                    >
                      {/* Référence */}
                      <td className="py-3.5 px-4 font-mono font-semibold text-xs text-ink">
                        {inv.reference}
                      </td>

                      {/* Client */}
                      <td className="py-3.5 px-4 font-medium text-ink">
                        {inv.client?.name || "Client comptant"}
                      </td>

                      {/* Date d'émission */}
                      <td className="py-3.5 px-4 text-muted tnum font-medium">
                        {formatDate(inv.issue_date)}
                      </td>

                      {/* Date d'échéance */}
                      <td className="py-3.5 px-4 text-muted tnum font-medium">
                        {formatDate(inv.due_date)}
                      </td>

                      {/* Montant TTC */}
                      <td className="py-3.5 px-4 font-bold text-right tnum text-ink">
                        {formatCFA(inv.total_ttc)}
                      </td>

                      {/* Statut de paiement */}
                      <td className="py-3.5 px-4">
                        <StatusBadge status={inv.status} />
                      </td>

                      {/* Statut e-MECeF Bénin */}
                      <td className="py-3.5 px-4">
                        <MecefCertificationBadge
                          invoice={inv}
                          onRetry={() => handleRetryMecef(inv.id)}
                        />
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {/* Action rapide : Valider si brouillon */}
                          {isDraft && (
                            <PermissionGate module="invoices" level="validate">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => handleValidateInvoice(inv)}
                                className="h-7 px-2.5 bg-primary text-ink text-xs font-semibold hover:brightness-95 transition-all shadow-xs"
                              >
                                <Check className="w-3.5 h-3.5 mr-1 text-ink" />
                                <span>Valider</span>
                              </Button>
                            </PermissionGate>
                          )}

                          {/* Action rapide : Réessayer DGI si rejet */}
                          {isFailedMecef && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleRetryMecef(inv.id)}
                              className="h-7 px-2.5 bg-warning/20 text-ink text-xs font-semibold border border-warning/30 hover:bg-warning/30 transition-all shadow-xs"
                            >
                              <RefreshCw className="w-3.5 h-3.5 mr-1 text-ink" />
                              <span>Réessayer</span>
                            </Button>
                          )}

                          {/* Action rapide : Convertir si devis */}
                          {inv.type === "quote" && inv.status !== "cancelled" && (
                            <PermissionGate module="invoices" level="write">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleConvertToInvoice(inv)}
                                className="h-7 px-2 text-xs font-medium border-border hover:bg-background-secondary text-ink"
                                title="Convertir en facture"
                              >
                                <FileCheck className="w-3.5 h-3.5 mr-1 text-ink" />
                                <span>Facturer</span>
                              </Button>
                            </PermissionGate>
                          )}

                          {/* Impression directe, Prévisualisation & Téléchargement PDF */}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={printingInvoiceId === inv.id}
                            className="h-8 w-8 text-muted hover:text-ink hover:bg-background-secondary rounded"
                            onClick={() => void handleQuickPrint(inv)}
                            title="Imprimer"
                            aria-label={`Imprimer ${inv.reference || "le document"}`}
                          >
                            {printingInvoiceId === inv.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <Printer className="w-4 h-4" aria-hidden="true" />
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted hover:text-ink hover:bg-background-secondary rounded"
                            onClick={() => setPreviewInvoice(inv)}
                            title="Aperçu"
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                          <DownloadPdfButton invoiceId={inv.id} format={preferredPrintFormat} />

                          {/* Menu d'actions complet */}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted hover:text-ink hover:bg-background-secondary rounded"
                                title="Plus d'actions"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48 bg-background border border-border">
                              <DropdownMenuItem
                                onClick={() => void handleQuickPrint(inv)}
                                className="text-xs cursor-pointer font-medium"
                              >
                                <Printer className="w-3.5 h-3.5 mr-2 text-muted" />
                                <span>Imprimer</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => setPreviewInvoice(inv)}
                                className="text-xs cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5 mr-2 text-muted" />
                                <span>Aperçu</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => setSelectedInvoiceDetail(inv)}
                                className="text-xs cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 mr-2 text-muted" />
                                <span>Détails & e-MECeF</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                onClick={() => openEmailModal(inv)}
                                className="text-xs cursor-pointer"
                              >
                                <Mail className="w-3.5 h-3.5 mr-2 text-muted" />
                                <span>Envoyer par e-mail</span>
                              </DropdownMenuItem>

                              {isDraft && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() =>
                                      setDeleteTargetInvoice({
                                        id: inv.id,
                                        reference: inv.reference,
                                      })
                                    }
                                    className="text-xs text-error cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 mr-2 text-error" />
                                    <span>Supprimer</span>
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 5. CONTRÔLE DE PAGINATION COMPLET (Composant officiel 21st.dev id: 25118 & 28327) */}
        <DataTablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalCount}
          pageSize={pageSize}
          onPageChange={(page) => setCurrentPage(page)}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 20, 50]}
          labelSingular="document"
          labelPlural="documents"
        />
      </div>

      {/* 6. MODALE DÉTAIL FACTURE & CERTIFICATION e-MECeF */}
      <Dialog
        open={Boolean(selectedInvoiceDetail)}
        onOpenChange={(open) => {
          if (!open) setSelectedInvoiceDetail(null);
        }}
      >
        <DialogContent className="max-w-lg w-[95vw] max-h-[90vh] overflow-y-auto bg-background border border-border p-4 sm:p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-ink flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-ink" aria-hidden="true" />
              <span>Détails & certification e-MECeF</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted">
              Récapitulatif fiscal et données transmises à la Direction Générale des Impôts du Bénin.
            </DialogDescription>
          </DialogHeader>

          {selectedInvoiceDetail && (
            <div className="space-y-3 pt-1 text-xs">
              <div className="p-3 rounded-lg bg-background-secondary border border-border space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
                  <div>
                    <span className="font-mono font-bold text-sm text-ink">
                      {selectedInvoiceDetail.reference}
                    </span>
                    <p className="text-[11px] text-muted mt-0.5">
                      Émis le {formatDate(selectedInvoiceDetail.issue_date)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={selectedInvoiceDetail.status} />
                    <MecefCertificationBadge
                      invoice={selectedInvoiceDetail}
                      onRetry={() => handleRetryMecef(selectedInvoiceDetail.id)}
                    />
                  </div>
                </div>

                <div className="flex justify-between gap-2">
                  <span className="text-muted">Client :</span>
                  <span className="font-semibold text-ink text-right">
                    {selectedInvoiceDetail.client?.name || "Client comptant"}
                    {selectedInvoiceDetail.client?.ifu
                      ? ` (IFU ${selectedInvoiceDetail.client.ifu})`
                      : ""}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Sous-total HT :</span>
                  <span className="text-ink tnum">{formatCFA(selectedInvoiceDetail.subtotal_ht || 0)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">TVA :</span>
                  <span className="text-ink tnum">{formatCFA(selectedInvoiceDetail.vat_amount || 0)}</span>
                </div>
                {Number(selectedInvoiceDetail.aib_amount || 0) > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">AIB :</span>
                    <span className="text-ink tnum">{formatCFA(selectedInvoiceDetail.aib_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2 pt-1.5 border-t border-border">
                  <span className="font-semibold text-ink">Net à payer TTC :</span>
                  <span className="font-bold text-ink tnum">
                    {formatCFA(selectedInvoiceDetail.total_ttc || 0)}
                  </span>
                </div>
              </div>

              {Array.isArray(selectedInvoiceDetail.lines) && selectedInvoiceDetail.lines.length > 0 && (
                <div className="rounded-lg border border-border overflow-hidden">
                  <div className="bg-background-secondary px-3 py-2 text-[11px] font-semibold text-muted uppercase">
                    Lignes facturées ({selectedInvoiceDetail.lines.length})
                  </div>
                  <div className="divide-y divide-border">
                    {selectedInvoiceDetail.lines.map((line: any, idx: number) => (
                      <div key={line.id || idx} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-ink font-medium truncate">{line.description}</p>
                          <p className="text-[11px] text-muted tnum">
                            Qté {line.quantity} · TVA {line.vat_rate ?? 0}%
                          </p>
                        </div>
                        <span className="font-semibold text-ink tnum shrink-0">
                          {formatCFA(line.amount ?? Number(line.unit_price || 0) * Number(line.quantity || 1))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedInvoiceDetail.mecef_dgi_code ? (
                <div className="space-y-2.5">
                  {(selectedInvoiceDetail.mecef_dgi_code.startsWith("SIM1-") ||
                    selectedInvoiceDetail.mecef_dgi_code.startsWith("TEST-")) && (
                    <div className="p-2.5 rounded-lg bg-warning/15 border border-warning/40 text-xs text-ink flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        {selectedInvoiceDetail.mecef_dgi_code.startsWith("SIM1-")
                          ? "Mode Simulation (sans valeur fiscale DGI) : configurez votre jeton dans Paramètres > Certification e-MECeF pour certifier en réel."
                          : "Environnement Test Sandbox DGI : cette facture est certifiée sur le serveur de test DGI."}
                      </span>
                    </div>
                  )}

                  <div className="p-3 rounded-lg bg-background-secondary border border-border">
                    <p className="text-[11px] font-semibold text-muted uppercase mb-1">
                      Code DGI e-MECeF (24 caractères)
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-ink select-all break-all">
                        {selectedInvoiceDetail.mecef_dgi_code}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          navigator.clipboard.writeText(selectedInvoiceDetail.mecef_dgi_code);
                          setIsCopiedCode(true);
                          setTimeout(() => setIsCopiedCode(false), 2000);
                          toast.success("Code MECeF copié dans le presse-papier");
                        }}
                        aria-label="Copier le code MECeF"
                        className="min-h-[44px] min-w-[44px] shrink-0"
                      >
                        {isCopiedCode ? (
                          <Check className="w-4 h-4 text-success" />
                        ) : (
                          <Copy className="w-4 h-4 text-muted" />
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="p-2.5 rounded-lg bg-background-secondary border border-border">
                      <span className="text-muted block">Numéro NIM</span>
                      <strong className="text-ink font-mono">{selectedInvoiceDetail.mecef_nim || "N/A"}</strong>
                    </div>
                    <div className="p-2.5 rounded-lg bg-background-secondary border border-border">
                      <span className="text-muted block">Compteurs DGI</span>
                      <strong className="text-ink font-mono">{selectedInvoiceDetail.mecef_counters || "N/A"}</strong>
                    </div>
                    <div className="p-2.5 rounded-lg bg-background-secondary border border-border">
                      <span className="text-muted block">Date/Heure DGI</span>
                      <strong className="text-ink font-mono">
                        {selectedInvoiceDetail.mecef_datetime
                          ? formatDate(selectedInvoiceDetail.mecef_datetime)
                          : "N/A"}
                      </strong>
                    </div>
                  </div>

                  {selectedInvoiceDetail.mecef_qr_code && (
                    <div className="p-3 rounded-lg bg-background-secondary border border-border flex flex-col items-center gap-1.5">
                      <img
                        src={selectedInvoiceDetail.mecef_qr_code}
                        alt={`QR Code DGI e-MECeF ${selectedInvoiceDetail.reference}`}
                        className="w-28 h-28 bg-background p-1 rounded border border-border"
                      />
                      <span className="text-[11px] text-muted">
                        QR Code de vérification e-MECeF DGI
                      </span>
                    </div>
                  )}
                </div>
              ) : selectedInvoiceDetail.mecef_status === "verification_failed" ||
                selectedInvoiceDetail.mecef_last_error ? (
                <div className="p-3 rounded-lg bg-error/10 border border-error/30 space-y-2 text-xs text-ink">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-ink">
                        Rejet ou échec de transmission e-MECeF DGI
                      </p>
                      <p className="text-muted mt-0.5 break-words">
                        {selectedInvoiceDetail.mecef_last_error ||
                          "La DGI n'a pas encore confirmé cette facture."}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      onClick={async () => {
                        await handleRetryMecef(selectedInvoiceDetail.id);
                        setSelectedInvoiceDetail(null);
                      }}
                      className="min-h-[44px] bg-warning/20 text-ink border border-warning/30 hover:bg-warning/30 text-xs font-semibold"
                    >
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                      Réessayer e-MECeF
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-warning/10 border border-warning/30 space-y-2 text-xs text-ink">
                  <p>
                    Ce document n&apos;a pas encore reçu son empreinte cryptographique e-MECeF auprès de la DGI.
                  </p>
                  {selectedInvoiceDetail.status === "draft" && (
                    <div className="flex flex-wrap justify-end gap-2">
                      {!isMecefConfigured && (
                        <Link
                          href="/parametres?tab=mecef"
                          className="inline-flex items-center justify-center min-h-[44px] px-3 rounded-md border border-border bg-background text-ink font-medium"
                        >
                          Configurer e-MECeF
                        </Link>
                      )}
                      <PermissionGate module="invoices" level="validate">
                        <Button
                          type="button"
                          onClick={async () => {
                            await handleValidateInvoice(selectedInvoiceDetail);
                            setSelectedInvoiceDetail(null);
                          }}
                          className="min-h-[44px] bg-primary text-ink font-semibold text-xs"
                        >
                          <Check className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                          Valider & normaliser
                        </Button>
                      </PermissionGate>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  disabled={printingInvoiceId === selectedInvoiceDetail.id}
                  onClick={() => void handleQuickPrint(selectedInvoiceDetail)}
                  className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
                >
                  {printingInvoiceId === selectedInvoiceDetail.id ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Printer className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                  )}
                  Imprimer
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const target = selectedInvoiceDetail;
                    setSelectedInvoiceDetail(null);
                    setPreviewInvoice(target);
                  }}
                  className="min-h-[44px] border-border text-ink text-xs"
                >
                  <FileText className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                  Aperçu
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const target = selectedInvoiceDetail;
                    setSelectedInvoiceDetail(null);
                    openEmailModal(target);
                  }}
                  className="min-h-[44px] border-border text-ink text-xs"
                >
                  <Mail className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                  E-mail
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedInvoiceDetail(null)}
                  className="min-h-[44px] border-border text-ink text-xs"
                >
                  Fermer
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 7. MODALE DE CRÉATION DE FACTURE / DEVIS / AVOIR */}
      <InvoiceModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={(created) => {
          queryClient.invalidateQueries({ queryKey: ["invoices"] });
          queryClient.invalidateQueries({ queryKey: ["invoice-stats"] });
          if (
            created?.id &&
            (created.mecef_state === "confirmed" || created.mecef_status === "normalized")
          ) {
            setJustValidatedInvoice(created);
          }
        }}
        defaultType={tab === "devis" ? "quote" : tab === "avoirs" ? "credit_note" : "invoice"}
      />

      {/* 8. MODALE PRÉVISUALISATION PDF (TICKET 80MM / 58MM / A4) */}
      <InvoicePdfPreviewModal
        invoice={previewInvoice}
        open={Boolean(previewInvoice)}
        initialFormat={preferredPrintFormat}
        onFormatChange={(fmt) => setPreferredPrintFormatState(fmt)}
        onOpenChange={(open) => {
          if (!open) {
            setPreviewInvoice(null);
            if (reopenEmailInvoice) {
              setEmailInvoice(reopenEmailInvoice);
              setReopenEmailInvoice(null);
            }
          }
        }}
      />

      {/* 9. MODALE ENVOI PAR E-MAIL (PDF EN PIÈCE JOINTE VIA RESEND) */}
      <Dialog
        open={Boolean(emailInvoice)}
        onOpenChange={(open) => {
          if (!open && !sendingEmail) {
            setEmailInvoice(null);
          }
        }}
      >
        <DialogContent className="max-w-xl w-[95vw] max-h-[90vh] flex flex-col bg-background border border-border p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-ink flex items-center gap-2">
              <Mail className="w-4 h-4 text-ink" aria-hidden="true" />
              <span>Envoyer le document par e-mail</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted">
              {emailInvoice?.reference
                ? `Le PDF de ${emailInvoice.reference} sera joint automatiquement.`
                : "Envoi sécurisé avec le PDF en pièce jointe."}
            </DialogDescription>
          </DialogHeader>

          <div
            role="tablist"
            aria-label="Mode d'édition de l'e-mail"
            className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-background-secondary border border-border"
          >
            <button
              type="button"
              role="tab"
              aria-selected={emailModalTab === "compose"}
              onClick={() => setEmailModalTab("compose")}
              className={cn(
                "min-h-[44px] px-3 rounded-md text-xs flex items-center justify-center gap-1.5 transition-colors",
                emailModalTab === "compose"
                  ? "bg-primary/15 text-ink font-semibold"
                  : "text-muted hover:text-ink"
              )}
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Rédiger</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={emailModalTab === "preview"}
              onClick={() => setEmailModalTab("preview")}
              className={cn(
                "min-h-[44px] px-3 rounded-md text-xs flex items-center justify-center gap-1.5 transition-colors",
                emailModalTab === "preview"
                  ? "bg-primary/15 text-ink font-semibold"
                  : "text-muted hover:text-ink"
              )}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Aperçu du mail</span>
            </button>
          </div>

          <form onSubmit={handleSendInvoiceEmail} className="flex flex-col min-h-0 flex-1 space-y-4 pt-1">
            {emailModalTab === "compose" ? (
              <div className="space-y-4 overflow-y-auto pr-1">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="invoice-email-to" className="block text-xs font-medium text-ink">
                      Destinataire (client) *
                    </label>
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-background-secondary border border-border text-[11px] font-medium text-ink">
                      {emailInvoice?.client?.name || "Client comptant"}
                    </span>
                  </div>
                  <Input
                    id="invoice-email-to"
                    type="email"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    placeholder="client@entreprise.bj"
                    className="min-h-[44px] text-xs bg-background border-border"
                    required
                  />
                  <p className="text-[11px] text-muted">
                    {emailInvoice?.client?.email
                      ? "Pré-rempli avec l'adresse de la fiche client (modifiable pour cet envoi)."
                      : "Ce client n'a pas encore d'adresse e-mail enregistrée. Saisissez-la ci-dessous pour cet envoi."}
                  </p>
                </div>

                {!showCcField && emailCcList.length === 0 ? (
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setShowCcField(true)}
                      className="min-h-[44px] border-border text-ink text-xs"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                      Ajouter une adresse en copie (CC)
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="invoice-email-cc" className="block text-xs font-medium text-ink">
                        Envoyer une copie (CC){" "}
                        <span className="text-muted font-normal">({emailCcList.length}/5)</span>
                      </label>
                      {emailCcList.length === 0 && !emailCcDraft.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowCcField(false);
                            setEmailCcError(null);
                          }}
                          className="text-[11px] text-muted hover:text-ink underline"
                        >
                          Masquer
                        </button>
                      )}
                    </div>

                    {emailCcList.length > 0 && (
                      <div className="flex flex-wrap gap-1.5" aria-label="Adresses en copie ajoutées">
                        {emailCcList.map((addr) => (
                          <span
                            key={addr}
                            className="inline-flex items-center gap-1.5 rounded-md bg-background-secondary border border-border px-2.5 py-1.5 text-xs text-ink"
                          >
                            <span className="break-all">{addr}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCcEmail(addr)}
                              aria-label={`Retirer ${addr}`}
                              title={`Retirer ${addr}`}
                              className="inline-flex items-center justify-center w-6 h-6 rounded hover:bg-background text-muted hover:text-ink"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {emailCcList.length < 5 && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Input
                          id="invoice-email-cc"
                          type="email"
                          value={emailCcDraft}
                          onChange={(e) => {
                            setEmailCcDraft(e.target.value);
                            if (emailCcError) setEmailCcError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddCcEmail();
                            }
                          }}
                          placeholder="comptabilite@entreprise.bj"
                          className="min-h-[44px] flex-1 text-xs bg-background border-border"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleAddCcEmail}
                          className="min-h-[44px] px-4 border-border text-ink text-xs font-medium shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                          Ajouter
                        </Button>
                      </div>
                    )}

                    {emailCcError && (
                      <p role="alert" className="text-xs text-error">
                        {emailCcError}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="invoice-email-subject" className="block text-xs font-medium text-ink">
                    Objet de l&apos;e-mail *
                  </label>
                  <Input
                    id="invoice-email-subject"
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Ex: Facture FAC-2026-00001"
                    className="min-h-[44px] text-xs bg-background border-border"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="invoice-email-format" className="block text-xs font-medium text-ink">
                    Format du PDF joint
                  </label>
                  <select
                    id="invoice-email-format"
                    value={emailFormat}
                    onChange={(e) => setEmailFormat(e.target.value as InvoicePrintFormat)}
                    className="w-full min-h-[44px] px-3 rounded-md bg-background border border-border text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="a4">Facture A4 standard</option>
                    <option value="ticket">Ticket thermique 80mm</option>
                    <option value="ticket58">Ticket thermique 58mm</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="invoice-email-msg" className="block text-xs font-medium text-ink">
                    Message de l&apos;e-mail
                  </label>
                  <textarea
                    id="invoice-email-msg"
                    rows={4}
                    value={emailMessage}
                    onChange={(e) => setEmailMessage(e.target.value)}
                    placeholder="Ex: Veuillez trouver ci-joint votre document certifié au format PDF."
                    className="w-full p-2.5 rounded-md bg-background border border-border text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  <p className="text-[11px] text-muted">
                    Texte pré-rempli et librement modifiable avant l&apos;envoi (précédé de « À l&apos;attention de{" "}
                    {emailInvoice?.client?.name || "notre client"} »).
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 overflow-y-auto pr-1 text-xs">
                {/* En-tête technique tel que reçu dans la boîte mail */}
                <div className="p-3 rounded-lg bg-background-secondary border border-border space-y-1.5">
                  <div className="flex items-start gap-2">
                    <span className="text-muted w-12 shrink-0">À :</span>
                    <span className="font-medium text-ink break-all">
                      {emailInvoice?.client?.name
                        ? `${emailInvoice.client.name} (${emailTo.trim() || "adresse à saisir"})`
                        : emailTo.trim() || "destinataire@entreprise.bj"}
                    </span>
                  </div>
                  {(() => {
                    const draftCheck = emailCcDraft.trim()
                      ? parseCcCandidate(emailCcDraft, emailCcList, emailTo)
                      : { added: [], error: null };
                    const previewCcList =
                      draftCheck.error === null
                        ? [...emailCcList, ...draftCheck.added]
                        : emailCcList;
                    if (previewCcList.length === 0) return null;
                    return (
                      <div className="flex items-start gap-2">
                        <span className="text-muted w-12 shrink-0">CC :</span>
                        <span className="text-ink break-all">{previewCcList.join(", ")}</span>
                      </div>
                    );
                  })()}
                  <div className="flex items-start gap-2">
                    <span className="text-muted w-12 shrink-0">Objet :</span>
                    <span className="font-semibold text-ink break-words">
                      {emailSubject.trim() || "(Sans objet)"}
                    </span>
                  </div>
                </div>

                {/* Rendu du corps HTML Ceilow envoyé par Resend */}
                <div className="rounded-lg border border-border overflow-hidden bg-background">
                  <div className="bg-ink px-4 py-3 flex items-center justify-between">
                    <img
                      src="/logo/ceilow_web_jaune.svg"
                      alt="Ceilow"
                      className="h-5 w-auto"
                    />
                  </div>
                  <div className="p-4 space-y-3 text-ink">
                    <p className="text-sm font-bold text-ink">
                      Facture {emailInvoice?.reference || ""}
                    </p>
                    <p className="text-xs text-ink">
                      À l&apos;attention de {emailInvoice?.client?.name || "notre client"},
                    </p>
                    <p className="text-xs text-muted leading-relaxed whitespace-pre-wrap">
                      {emailMessage.trim() ||
                        `Veuillez trouver ci-joint le document ${emailInvoice?.reference || ""} émis par ${
                          emailInvoice?.company?.name || "notre entreprise"
                        } au format PDF.`}
                    </p>

                    <div className="rounded-md border border-border overflow-hidden">
                      <table className="w-full text-xs">
                        <tbody>
                          <tr className="border-b border-border">
                            <td className="px-3 py-2 text-muted bg-background-secondary">
                              Référence
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold text-ink text-right">
                              {emailInvoice?.reference || "-"}
                            </td>
                          </tr>
                          <tr className="border-b border-border">
                            <td className="px-3 py-2 text-muted bg-background-secondary">
                              Montant TTC
                            </td>
                            <td className="px-3 py-2 font-semibold text-ink text-right tnum">
                              {formatCFA(emailInvoice?.total_ttc || 0)}
                            </td>
                          </tr>
                          {emailInvoice?.mecef_dgi_code && (
                            <tr className="border-b border-border">
                              <td className="px-3 py-2 text-muted bg-background-secondary">
                                Code MECeF/DGI
                              </td>
                              <td className="px-3 py-2 font-mono text-ink text-right break-all">
                                {emailInvoice.mecef_dgi_code}
                              </td>
                            </tr>
                          )}
                          {emailInvoice?.mecef_nim && (
                            <tr>
                              <td className="px-3 py-2 text-muted bg-background-secondary">
                                NIM e-MECeF
                              </td>
                              <td className="px-3 py-2 font-mono text-ink text-right">
                                {emailInvoice.mecef_nim}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pièce jointe PDF */}
                    <div className="pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-md bg-background-secondary border border-border">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-ink shrink-0" aria-hidden="true" />
                          <span className="font-mono text-xs text-ink truncate">
                            {`${(emailInvoice?.reference || "document").replace(/[^a-zA-Z0-9._-]/g, "_")}${
                              emailFormat === "ticket58"
                                ? "-ticket-58mm.pdf"
                                : emailFormat === "ticket"
                                ? "-ticket.pdf"
                                : ".pdf"
                            }`}
                          </span>
                          <span className="text-[11px] text-muted shrink-0">
                            ({PRINT_FORMAT_LABELS[emailFormat]})
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const target = emailInvoice;
                            setReopenEmailInvoice(target);
                            setEmailInvoice(null);
                            setPreviewInvoice(target);
                          }}
                          className="min-h-[44px] text-xs border-border text-ink"
                        >
                          <Eye className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                          Voir le PDF
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border shrink-0">
              <Button
                type="button"
                variant="outline"
                disabled={sendingEmail}
                onClick={() => setEmailInvoice(null)}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                Annuler
              </Button>
              <Button
                type="submit"
                disabled={sendingEmail}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
              >
                {sendingEmail && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" aria-hidden="true" />}
                {sendingEmail ? "Envoi en cours..." : "Envoyer"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTargetInvoice)}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetInvoice(null);
        }}
        title="Supprimer ce document brouillon"
        description={`Le document ${deleteTargetInvoice?.reference || ""} sera supprimé définitivement.`}
        confirmLabel="Supprimer"
        variant="destructive"
        isLoading={isDeletingInvoice}
        onConfirm={async () => {
          if (!deleteTargetInvoice) return;
          setIsDeletingInvoice(true);
          try {
            const res = await fetch(`/api/invoices/${deleteTargetInvoice.id}`, {
              method: "DELETE",
              credentials: "include",
            });
            if (res.ok) {
              toast.success("Document supprimé");
              queryClient.invalidateQueries({ queryKey: ["invoices"] });
              queryClient.invalidateQueries({ queryKey: ["invoice-stats"] });
              setDeleteTargetInvoice(null);
            } else {
              const json = await res.json().catch(() => null);
              toast.error(json?.error || "Impossible de supprimer ce document");
            }
          } catch {
            toast.error("Erreur réseau lors de la suppression");
          } finally {
            setIsDeletingInvoice(false);
          }
        }}
      />
    </div>
  );
};

// Composants de badges sémantiques 100% tokens Ceilow
function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "paid":
    case "payee":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-success/20 text-ink">
          <CheckCircle2 className="w-3.5 h-3.5 text-success" />
          <span>Payée</span>
        </span>
      );
    case "sent":
    case "envoyee":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-primary/25 text-ink">
          <Send className="w-3.5 h-3.5 text-ink" />
          <span>Envoyée</span>
        </span>
      );
    case "overdue":
    case "retard":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-warning/20 text-ink border border-warning/30">
          <AlertTriangle className="w-3.5 h-3.5 text-warning" />
          <span>En retard</span>
        </span>
      );
    case "draft":
    case "brouillon":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-background border border-border text-text-muted">
          <Clock className="w-3.5 h-3.5 text-text-muted" />
          <span>Brouillon</span>
        </span>
      );
    case "cancelled":
    case "annulee":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-error/20 text-error">
          <XCircle className="w-3.5 h-3.5 text-error" />
          <span>Annulée</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-background border border-border text-text-muted">
          {status}
        </span>
      );
  }
}

function MecefCertificationBadge({
  invoice,
  onRetry,
}: {
  invoice: any;
  onRetry?: () => void;
}) {
  const [retrying, setRetrying] = useState(false);

  if (invoice.type === "quote") {
    return <span className="text-[11px] text-text-muted font-normal">Sans certification</span>;
  }

  if (invoice.mecef_status === "normalized") {
    const isSimulated =
      typeof invoice.mecef_dgi_code === "string" &&
      invoice.mecef_dgi_code.startsWith("SIM1-");

    if (isSimulated) {
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-warning/20 text-ink border border-warning/30 uppercase"
          title="Mode Simulation (sans valeur fiscale DGI) — configurez votre jeton dans Paramètres > e-MECeF"
        >
          <AlertTriangle className="w-3 h-3 text-warning" aria-hidden="true" />
          <span>Simulation (non DGI)</span>
        </span>
      );
    }

    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-success/20 text-ink uppercase"
        title={`Code MECeF : ${invoice.mecef_dgi_code || "Certifié"}`}
      >
        <ShieldCheck className="w-3 h-3 text-success" />
        <span>Normalisée</span>
      </span>
    );
  }

  if (invoice.mecef_status === "awaiting_manual_normalization") {
    return (
      <div className="flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-warning/20 text-ink border border-warning/30 uppercase">
          <Clock className="w-3 h-3 text-warning" />
          <span>En attente DGI</span>
        </span>
        {onRetry && (
          <button
            type="button"
            disabled={retrying}
            onClick={async () => {
              setRetrying(true);
              try {
                await onRetry();
              } finally {
                setRetrying(false);
              }
            }}
            className="text-[10px] text-ink font-semibold underline underline-offset-4 hover:opacity-80"
          >
            {retrying ? "..." : "Réessayer"}
          </button>
        )}
      </div>
    );
  }

  if (invoice.mecef_status === "verification_failed") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-error/20 text-error border border-error/30 uppercase">
        <AlertTriangle className="w-3 h-3 text-error" />
        <span>Rejet DGI</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded bg-background border border-border px-2 py-0.5 text-[10px] font-semibold text-text-muted uppercase">
      Non traitée
    </span>
  );
}

export default Facturation;