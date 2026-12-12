"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  ShieldAlert,
  ShieldCheck,
  CreditCard,
  Clock,
  KeyRound,
  FileText,
  Users,
  Activity,
  History,
  AlertTriangle,
  Receipt,
  FileSpreadsheet,
  CheckCircle,
  Pin,
  Trash2,
  Send,
  Mail,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge, StatusVariant } from "@/components/admin/StatusBadge";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { JsonViewer } from "@/components/admin/JsonViewer";
import { useToast } from "@/components/ui/use-toast";

type TabType = "identity" | "mecef" | "volumetry" | "subscription" | "tenant_audit" | "admin_history" | "notes" | "timeline";

export default function AdminCompanyDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const id = params?.id as string;

  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>("identity");

  // Modales d'action
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendCategory, setSuspendCategory] = useState<"impaye" | "fraude" | "demande_client" | "conformite">("impaye");
  const [activateOpen, setActivateOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<string>("pro");
  const [customAmount, setCustomAmount] = useState<string>("");
  const [billingFrequency, setBillingFrequency] = useState<"monthly" | "yearly">("monthly");
  const [trialOpen, setTrialOpen] = useState(false);
  const [trialDays, setTrialDays] = useState<7 | 14 | 30>(14);
  const [mecefOpen, setMecefOpen] = useState(false);
  const [newNim, setNewNim] = useState<string>("");

  const [actionLoading, setActionLoading] = useState(false);

  // Notes & Chronologie (Jalon 4)
  const [noteContent, setNoteContent] = useState("");
  const [noteIsPinned, setNoteIsPinned] = useState(false);
  const [isSubmittingNote, setIsSubmittingNote] = useState(false);
  const [deleteNoteId, setDeleteNoteId] = useState<string | null>(null);
  const [deleteNoteOpen, setDeleteNoteOpen] = useState(false);

  const [timelineItems, setTimelineItems] = useState<any[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineCursor, setTimelineCursor] = useState<string | null>(null);
  const [timelineHasMore, setTimelineHasMore] = useState(false);
  const [timelineFilter, setTimelineFilter] = useState<"all" | "note" | "audit" | "email" | "payment">("all");

  const loadData = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const res = await fetch(`/api/admin/companies/${id}`);
      const json = await res.json();
      if (json.success && json.data) {
        setData(json.data);
      } else {
        toast({
          title: "Erreur",
          description: json.error || "Impossible de charger la fiche entreprise",
          variant: "destructive",
        });
      }
    } catch (err) {
      console.error(err);
      toast({
        title: "Erreur réseau",
        description: "Impossible de joindre le serveur",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadTimeline = useCallback(async (cursor?: string | null) => {
    if (!id) return;
    setTimelineLoading(true);
    try {
      const url = new URL(`/api/admin/companies/${id}/timeline`, window.location.origin);
      url.searchParams.set("limit", "25");
      if (cursor) url.searchParams.set("cursor", cursor);
      const res = await fetch(url.toString());
      const json = await res.json();
      if (json.success && json.data) {
        if (cursor) {
          setTimelineItems((prev) => [...prev, ...json.data.items]);
        } else {
          setTimelineItems(json.data.items);
        }
        setTimelineCursor(json.data.nextCursor);
        setTimelineHasMore(json.data.hasMore);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setTimelineLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (activeTab === "timeline") {
      loadTimeline();
    }
  }, [activeTab, loadTimeline]);

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setIsSubmittingNote(true);
    try {
      const res = await fetch(`/api/admin/companies/${id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: noteContent.trim(),
          isPinned: noteIsPinned,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Échec de l'ajout de note");
      toast({ title: "Note enregistrée", description: "La note interne a été ajoutée avec succès." });
      setNoteContent("");
      setNoteIsPinned(false);
      await loadData();
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    } finally {
      setIsSubmittingNote(false);
    }
  };

  const handleTogglePin = async (noteId: string, currentPinned: boolean) => {
    try {
      const res = await fetch(`/api/admin/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isPinned: !currentPinned,
          reason: !currentPinned ? "Épinglage de la note interne importante" : "Désépinglage de la note interne",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Échec de l'opération");
      toast({ title: !currentPinned ? "Note épinglée" : "Note désépinglée" });
      await loadData();
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const handleDeleteNoteConfirm = async (reason: string) => {
    if (!deleteNoteId) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/notes/${deleteNoteId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Échec de la suppression");
      toast({ title: "Note supprimée", description: "La note a été retirée avec succès." });
      setDeleteNoteOpen(false);
      setDeleteNoteId(null);
      await loadData();
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(false);
    }
  };

  // Actions
  const handleSuspend = async (reason: string) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/companies/${id}/suspend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, category: suspendCategory }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la suspension");
      }
      toast({
        title: "Entreprise suspendue",
        description: json.message || "L'accès de l'entreprise a été suspendu immédiatement.",
      });
      setSuspendOpen(false);
      await loadData();
    } catch (err: any) {
      toast({
        title: "Erreur",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleActivate = async (reason: string) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/companies/${id}/activate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la réactivation");
      }
      toast({
        title: "Entreprise réactivée",
        description: json.message || "Les accès ont été rétablis avec succès.",
      });
      setActivateOpen(false);
      await loadData();
    } catch (err: any) {
      toast({
        title: "Erreur",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handlePlanOverride = async (reason: string) => {
    setActionLoading(true);
    try {
      const payload: any = {
        plan: selectedPlan,
        reason,
        billingFrequency,
      };
      if (customAmount.trim().length > 0) {
        payload.customAmountXof = Number(customAmount);
      }

      const res = await fetch(`/api/admin/companies/${id}/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec du changement de plan");
      }
      toast({
        title: "Plan modifié",
        description: json.message || "Le plan d'abonnement a été forcé avec succès.",
      });
      setPlanOpen(false);
      await loadData();
    } catch (err: any) {
      toast({
        title: "Erreur",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleTrialExtend = async (reason: string) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/companies/${id}/trial-extend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days: trialDays, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la prolongation");
      }
      toast({
        title: "Période d'essai prolongée",
        description: json.message,
      });
      setTrialOpen(false);
      await loadData();
    } catch (err: any) {
      toast({
        title: "Erreur",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleMecefReset = async (reason: string) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/companies/${id}/mecef-reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, newNim: newNim.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de l'opération e-MECeF");
      }
      toast({
        title: "e-MECeF mis à jour",
        description: json.message,
      });
      setMecefOpen(false);
      await loadData();
    } catch (err: any) {
      toast({
        title: "Erreur",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-6 w-32 bg-border/50 rounded" />
        <div className="h-32 w-full bg-background-secondary rounded-xl border border-border" />
        <div className="h-64 w-full bg-background-secondary rounded-xl border border-border" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-background-secondary p-8 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-warning" />
        <h2 className="mt-2 text-lg font-semibold text-ink">Entreprise introuvable</h2>
        <p className="mt-1 text-sm text-muted">L'entreprise demandée n'existe pas ou a été déplacée.</p>
        <Link href="/admin/companies" className="mt-4 inline-block">
          <Button variant="outline" size="sm" className="border-border text-xs">
            Retour à la liste
          </Button>
        </Link>
      </div>
    );
  }

  const { identity, mecef, volumetry, subscription, notes, tenant_audit_logs, admin_audit_logs } = data;

  const statusVariant: StatusVariant = identity.is_suspended
    ? "error"
    : subscription?.status === "trialing"
    ? "warning"
    : "success";

  const statusLabel = identity.is_suspended
    ? "Suspendu"
    : subscription?.status === "trialing"
    ? "Période d'essai"
    : "Actif";

  return (
    <div className="space-y-6">
      {/* Retour */}
      <div>
        <Link
          href="/admin/companies"
          className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour à la liste des entreprises
        </Link>
      </div>

      {/* En-tête Fiche 360° */}
      <div className="rounded-xl border border-border bg-background-secondary p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-ink">{identity.name}</h1>
              <StatusBadge label={statusLabel} variant={statusVariant} />
              <span className="capitalize text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary/15 text-ink border border-primary/30">
                Plan {subscription?.plan || "gratuit"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted font-mono">
              <span>IFU : <strong className="text-ink font-semibold">{identity.ifu}</strong></span>
              {identity.rccm && <span>RCCM : {identity.rccm}</span>}
              <span>Email : {identity.email}</span>
              {identity.phone && <span>Tél : {identity.phone}</span>}
            </div>
          </div>

          {/* Barre d'actions support / opérations */}
          <div className="flex flex-wrap gap-2">
            {identity.is_suspended ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActivateOpen(true)}
                className="border-success/40 text-success hover:bg-success/10 text-xs gap-1.5"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Réactiver le compte
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSuspendOpen(true)}
                className="border-error/40 text-error hover:bg-error/10 text-xs gap-1.5"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Suspendre l'accès
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedPlan(subscription?.plan || "pro");
                setBillingFrequency(subscription?.billing_frequency || "monthly");
                setCustomAmount(subscription?.is_custom_price ? String(subscription.amount_xof) : "");
                setPlanOpen(true);
              }}
              className="border-border text-xs gap-1.5 text-ink"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Forcer le plan
            </Button>

            {subscription?.status === "trialing" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTrialOpen(true)}
                className="border-warning/40 text-warning hover:bg-warning/10 text-xs gap-1.5"
              >
                <Clock className="h-3.5 w-3.5" />
                Prolonger l'essai
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setNewNim("");
                setMecefOpen(true);
              }}
              className="border-border text-xs gap-1.5 text-ink"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Réguler NIM e-MECeF
            </Button>
          </div>
        </div>

        {identity.is_suspended && identity.suspension_reason && (
          <div className="mt-4 rounded-md border border-error/30 bg-error/10 p-3 text-xs text-error">
            <strong>Motif de suspension :</strong> {identity.suspension_reason}
          </div>
        )}
      </div>

      {/* Navigation des Onglets */}
      <div className="flex border-b border-border overflow-x-auto text-xs font-medium">
        {[
          { key: "identity", label: "Identité", icon: Building2 },
          { key: "mecef", label: "e-MECeF", icon: KeyRound },
          { key: "volumetry", label: "Volumétrie", icon: Activity },
          { key: "subscription", label: "Abonnement", icon: CreditCard },
          { key: "tenant_audit", label: `Audit locataire (${tenant_audit_logs.length})`, icon: FileText },
          { key: "admin_history", label: `Historique admin (${admin_audit_logs.length})`, icon: History },
          { key: "notes", label: `Notes (${notes.length})`, icon: FileSpreadsheet },
          { key: "timeline", label: "Chronologie", icon: Clock },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as TabType)}
              className={`flex items-center gap-1.5 border-b-2 px-4 py-3 transition-colors whitespace-nowrap ${
                isActive
                  ? "border-primary text-ink font-semibold"
                  : "border-transparent text-muted hover:text-ink hover:border-border"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Contenu des Onglets */}
      {activeTab === "identity" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-3">
            <h3 className="text-sm font-semibold text-ink">Informations Juridiques & Fiscales</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-border/50">
                <span className="text-muted">Forme juridique</span>
                <span className="font-medium text-ink">{identity.type}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/50">
                <span className="text-muted">Régime fiscal</span>
                <span className="font-medium text-ink uppercase">{identity.tax_regime}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/50">
                <span className="text-muted">Secteur d'activité</span>
                <span className="font-medium text-ink capitalize">{identity.sector}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/50">
                <span className="text-muted">Devise</span>
                <span className="font-medium text-ink">{identity.currency}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-3">
            <h3 className="text-sm font-semibold text-ink">Coordonnées & Emplacement</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-border/50">
                <span className="text-muted">Adresse</span>
                <span className="font-medium text-ink">{identity.address || "Non renseignée"}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/50">
                <span className="text-muted">Ville & Pays</span>
                <span className="font-medium text-ink">{identity.city ? `${identity.city}, ` : ""}{identity.country}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/50">
                <span className="text-muted">Site Web</span>
                <span className="font-medium text-ink font-mono">{identity.website || "—"}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/50">
                <span className="text-muted">Date de création</span>
                <span className="font-medium text-ink tabular-nums">{new Date(identity.created_at).toLocaleDateString("fr-FR")}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/50">
                <span className="text-muted">Dernière activité</span>
                <span className="font-medium text-ink tabular-nums">{new Date(identity.last_activity_at).toLocaleString("fr-FR")}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "mecef" && (
        <div className="rounded-xl border border-border bg-background-secondary p-6 space-y-4">
          <h3 className="text-sm font-semibold text-ink">Configuration Machine Certifiée e-MECeF (DGI Bénin)</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg border border-border bg-background space-y-1">
              <span className="text-xs text-muted">Mode Opératoire</span>
              <div className="text-sm font-semibold text-ink capitalize">{mecef.mode}</div>
            </div>
            <div className="p-4 rounded-lg border border-border bg-background space-y-1">
              <span className="text-xs text-muted">Statut de Configuration</span>
              <div className="text-sm font-semibold text-ink">
                {mecef.configured ? (
                  <span className="text-success flex items-center gap-1">
                    <CheckCircle className="h-4 w-4" /> Configuré
                  </span>
                ) : (
                  <span className="text-muted">Non configuré</span>
                )}
              </div>
            </div>
            <div className="p-4 rounded-lg border border-border bg-background space-y-1">
              <span className="text-xs text-muted">NIM Machine (Masqué)</span>
              <div className="text-sm font-mono font-semibold text-ink">
                {mecef.nim_masked || "Aucun NIM assigné"}
              </div>
            </div>
          </div>
          <p className="text-xs text-muted">
            Pour la sécurité et la conformité fiscale, le NIM est masqué à l'exception des 4 derniers caractères. Vous pouvez remplacer ou supprimer ce NIM via le bouton « Réguler NIM e-MECeF » ci-dessus.
          </p>
        </div>
      )}

      {activeTab === "volumetry" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-1">
            <div className="flex items-center gap-2 text-muted text-xs">
              <Users className="h-4 w-4" />
              Utilisateurs actifs
            </div>
            <div className="text-2xl font-bold tracking-tight text-ink tabular-nums">
              {volumetry.users}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-1">
            <div className="flex items-center gap-2 text-muted text-xs">
              <Receipt className="h-4 w-4" />
              Factures émises
            </div>
            <div className="text-2xl font-bold tracking-tight text-ink tabular-nums">
              {volumetry.invoices}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-1">
            <div className="flex items-center gap-2 text-muted text-xs">
              <FileSpreadsheet className="h-4 w-4" />
              Écritures comptables
            </div>
            <div className="text-2xl font-bold tracking-tight text-ink tabular-nums">
              {volumetry.journal_entries}
            </div>
          </div>
        </div>
      )}

      {activeTab === "subscription" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="rounded-xl border border-border bg-background-secondary p-4 space-y-1">
              <span className="text-xs text-muted">Plan actuel</span>
              <div className="text-lg font-bold capitalize text-ink">{subscription.plan}</div>
            </div>
            <div className="rounded-xl border border-border bg-background-secondary p-4 space-y-1">
              <span className="text-xs text-muted">Statut</span>
              <div className="text-lg font-bold text-ink">
                <StatusBadge label={subscription.status} variant={subscription.status === "active" ? "success" : "warning"} />
              </div>
            </div>
            <div className="rounded-xl border border-border bg-background-secondary p-4 space-y-1">
              <span className="text-xs text-muted">Montant facturé</span>
              <div className="text-lg font-bold text-ink tabular-nums">
                {subscription.amount_xof.toLocaleString("fr-FR")} FCFA / {subscription.billing_frequency === "yearly" ? "an" : "mois"}
                {subscription.is_custom_price && (
                  <span className="ml-2 text-xs font-normal text-muted">(prix personnalisé)</span>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-background-secondary p-4 space-y-1">
              <span className="text-xs text-muted">Fin de période / essai</span>
              <div className="text-sm font-semibold text-ink tabular-nums">
                {subscription.trial_ends_at
                  ? `Essai jusqu'au ${new Date(subscription.trial_ends_at).toLocaleDateString("fr-FR")}`
                  : subscription.current_period_end
                  ? `Renouvellement le ${new Date(subscription.current_period_end).toLocaleDateString("fr-FR")}`
                  : "Sans échéance"}
              </div>
            </div>
          </div>

          {subscription.recent_payments && subscription.recent_payments.length > 0 && (
            <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-3">
              <h4 className="text-xs font-semibold text-ink">Derniers paiements enregistrés</h4>
              <div className="space-y-2">
                {subscription.recent_payments.map((p: any) => (
                  <div key={p.id} className="flex items-center justify-between p-2.5 rounded-lg border border-border bg-background text-xs">
                    <span className="tabular-nums font-semibold text-ink">
                      {p.amount_xof.toLocaleString("fr-FR")} FCFA
                    </span>
                    <span className="text-muted capitalize">{p.payment_method.replace(/_/g, " ")}</span>
                    <StatusBadge label={p.status} variant={p.status === "succeeded" ? "success" : "neutral"} />
                    <span className="text-muted tabular-nums">
                      {new Date(p.created_at).toLocaleDateString("fr-FR")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "tenant_audit" && (
        <div className="rounded-xl border border-border bg-background-secondary overflow-hidden">
          <div className="p-4 border-b border-border">
            <h3 className="text-sm font-semibold text-ink">Piste d'audit locataire (20 derniers événements)</h3>
            <p className="text-xs text-muted">Historique en lecture seule des opérations métier effectuées par les utilisateurs du locataire.</p>
          </div>
          {tenant_audit_logs.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">Aucun journal d'audit pour cette entreprise.</div>
          ) : (
            <div className="divide-y divide-border">
              {tenant_audit_logs.map((log: any) => (
                <div key={log.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between text-xs gap-2">
                  <div>
                    <span className="font-semibold text-ink uppercase tracking-wide mr-2">[{log.action}]</span>
                    <span className="text-muted">sur <strong className="text-ink">{log.resource}</strong></span>
                    {log.user && (
                      <span className="ml-2 text-muted">par <span className="text-ink">{log.user.name}</span> ({log.user.email})</span>
                    )}
                  </div>
                  <span className="text-muted tabular-nums font-mono text-2xs">
                    {new Date(log.created_at).toLocaleString("fr-FR")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "admin_history" && (
        <div className="rounded-xl border border-border bg-background-secondary overflow-hidden">
          <div className="p-4 border-b border-border">
            <h3 className="text-sm font-semibold text-ink">Historique des actions d'administration Ceilow</h3>
            <p className="text-xs text-muted">Traces immuables des opérations support et super-admin sur cette entreprise.</p>
          </div>
          {admin_audit_logs.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">Aucune intervention admin sur cette entreprise.</div>
          ) : (
            <div className="divide-y divide-border">
              {admin_audit_logs.map((action: any) => (
                <div key={action.id} className="p-4 space-y-2 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <div>
                      <span className="font-semibold text-ink uppercase mr-2">[{action.action}]</span>
                      <span className="text-muted">par <strong className="text-ink">{action.admin?.name || "Système"}</strong> ({action.admin?.role})</span>
                    </div>
                    <span className="text-muted tabular-nums font-mono text-2xs">
                      {new Date(action.created_at).toLocaleString("fr-FR")}
                    </span>
                  </div>
                  {action.reason && (
                    <div className="text-xs text-muted bg-background p-2 rounded border border-border/50">
                      <strong>Motif :</strong> {action.reason}
                    </div>
                  )}
                  {(action.previous_state || action.new_state) && (
                    <div className="pt-1">
                      <JsonViewer data={{ avant: action.previous_state, apres: action.new_state }} title="Diff de l'opération" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "notes" && (
        <div className="space-y-6">
          {/* Formulaire d'ajout de note */}
          <div className="rounded-xl border border-border bg-background-secondary p-5">
            <h3 className="text-sm font-semibold text-ink mb-1">Ajouter une note interne</h3>
            <p className="text-xs text-muted mb-4">
              Consignez un échange client, une situation comptable ou une consigne support. Non visible par le client locataire.
            </p>
            <form onSubmit={handleCreateNote} className="space-y-3">
              <div>
                <textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Saisissez votre note ici (max 5 000 caractères)..."
                  maxLength={5000}
                  rows={4}
                  className="w-full rounded-lg border border-border bg-background p-3 text-xs text-ink placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary"
                  required
                />
                <div className="flex justify-between items-center mt-1 text-[11px] text-muted">
                  <span>Texte brut échappé — aucune balise HTML interprétée</span>
                  <span className="tabular-nums font-mono">{noteContent.length} / 5000</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs text-ink cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={noteIsPinned}
                    onChange={(e) => setNoteIsPinned(e.target.checked)}
                    className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5"
                  />
                  <span>Épingler cette note en tête de liste</span>
                </label>

                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmittingNote || !noteContent.trim()}
                  className="bg-primary text-ink hover:bg-primary/90 text-xs gap-1.5 font-medium"
                >
                  <Send className="h-3.5 w-3.5" />
                  {isSubmittingNote ? "Enregistrement..." : "Enregistrer la note"}
                </Button>
              </div>
            </form>
          </div>

          {/* Liste des notes */}
          <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-semibold text-ink">
                Historique des notes ({notes.length})
              </h3>
              <span className="text-2xs text-muted">Triées par épinglage puis date décroissante</span>
            </div>

            {notes.length === 0 ? (
              <p className="text-xs text-muted py-6 text-center">Aucune note interne enregistrée pour cette entreprise.</p>
            ) : (
              <div className="space-y-3">
                {notes.map((n: any) => (
                  <div
                    key={n.id}
                    className={`p-4 rounded-lg border text-xs space-y-2 transition-colors ${
                      n.is_pinned
                        ? "border-primary/50 bg-primary/5 shadow-xs"
                        : "border-border bg-background"
                    }`}
                  >
                    <div className="flex items-center justify-between text-muted text-2xs">
                      <div className="flex items-center gap-2">
                        {n.is_pinned && (
                          <span className="inline-flex items-center gap-1 font-semibold text-ink bg-primary/25 border border-primary/40 px-2 py-0.5 rounded text-[10px]">
                            <Pin className="h-3 w-3 text-ink fill-ink" />
                            Épinglée
                          </span>
                        )}
                        <span>
                          Par <strong className="text-ink">{n.admin?.name || "Admin"}</strong> ({n.admin?.role})
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="tabular-nums font-mono">
                          {new Date(n.created_at).toLocaleString("fr-FR")}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleTogglePin(n.id, n.is_pinned)}
                          title={n.is_pinned ? "Désépingler" : "Épingler"}
                          className="hover:text-ink text-muted transition-colors"
                        >
                          <Pin className={`h-3.5 w-3.5 ${n.is_pinned ? "fill-current text-primary" : ""}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteNoteId(n.id);
                            setDeleteNoteOpen(true);
                          }}
                          title="Supprimer la note (super_admin)"
                          className="hover:text-error text-muted transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {/* Contenu text brut, jamais rendu comme HTML */}
                    <p className="text-ink whitespace-pre-wrap leading-relaxed">{n.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "timeline" && (
        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">Chronologie unifiée de l'entreprise</h3>
              <p className="text-xs text-muted">
                Vision 360° fusionnée des notes internes, audits administrateurs, e-mails système et règlements.
              </p>
            </div>
            {/* Filtres de types */}
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { key: "all", label: "Tout" },
                { key: "note", label: "Notes" },
                { key: "audit", label: "Audits" },
                { key: "email", label: "E-mails" },
                { key: "payment", label: "Paiements" },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setTimelineFilter(f.key as any)}
                  className={`px-2.5 py-1 rounded text-2xs font-medium transition-colors ${
                    timelineFilter === f.key
                      ? "bg-primary text-ink font-semibold"
                      : "bg-background border border-border text-muted hover:text-ink"
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadTimeline()}
                disabled={timelineLoading}
                className="h-7 px-2 text-2xs border-border"
              >
                <RefreshCw className={`h-3 w-3 ${timelineLoading ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>

          {timelineLoading && timelineItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">Chargement de la chronologie...</div>
          ) : timelineItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">Aucun évènement enregistré dans la chronologie.</div>
          ) : (
            <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-border">
              {timelineItems
                .filter((item) => timelineFilter === "all" || item.type === timelineFilter)
                .map((item: any) => {
                  let badgeVariant: StatusVariant = "neutral";
                  let typeLabel = "Évènement";
                  if (item.type === "note") {
                    badgeVariant = "info";
                    typeLabel = "Note";
                  } else if (item.type === "audit") {
                    badgeVariant = "neutral";
                    typeLabel = "Audit Admin";
                  } else if (item.type === "email") {
                    badgeVariant = "success";
                    typeLabel = "E-mail";
                  } else if (item.type === "payment") {
                    badgeVariant = "warning";
                    typeLabel = "Paiement";
                  }

                  return (
                    <div key={item.id} className="relative group text-xs">
                      {/* Pastille sur la ligne */}
                      <span className="absolute -left-6 top-1.5 h-3 w-3 rounded-full border-2 border-background-secondary bg-border group-hover:bg-primary transition-colors" />

                      <div className="rounded-lg border border-border bg-background p-3.5 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                          <div className="flex items-center gap-2">
                            <StatusBadge label={typeLabel} variant={badgeVariant} />
                            <span className="font-semibold text-ink">{item.actor?.name || "Système"}</span>
                            {item.actor?.role && (
                              <span className="text-2xs text-muted">({item.actor.role})</span>
                            )}
                          </div>
                          <span className="text-muted tabular-nums font-mono text-2xs">
                            {new Date(item.at).toLocaleString("fr-FR")}
                          </span>
                        </div>

                        <p className="text-ink leading-relaxed whitespace-pre-wrap">{item.summary}</p>

                        {/* Diff d'audit si présent */}
                        {item.metadata?.diff && (item.metadata.diff.before || item.metadata.diff.after) && (
                          <div className="pt-1">
                            <JsonViewer
                              data={{ avant: item.metadata.diff.before, apres: item.metadata.diff.after }}
                              title="Diff de l'action"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {timelineHasMore && (
            <div className="text-center pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadTimeline(timelineCursor)}
                disabled={timelineLoading}
                className="text-xs border-border"
              >
                {timelineLoading ? "Chargement..." : "Charger plus d'évènements"}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Dialogues de confirmation d'action avec motif obligatoire >= 10 car */}

      {/* 1. Suspendre */}
      <ConfirmDialog
        open={suspendOpen}
        onOpenChange={setSuspendOpen}
        title={`Suspendre l'accès de ${identity.name}`}
        description="Cette action bloquera immédiatement les connexions de tous les utilisateurs de cette entreprise. Le compte passera en statut suspendu."
        confirmLabel="Confirmer la suspension"
        variant="destructive"
        isLoading={actionLoading}
        onConfirm={handleSuspend}
      >
        <div className="space-y-3 pt-2">
          <label className="text-xs font-medium text-ink block">
            Catégorie de suspension <span className="text-error">*</span>
          </label>
          <select
            value={suspendCategory}
            onChange={(e) => setSuspendCategory(e.target.value as any)}
            className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="impaye">Impayé / Défaut de règlement</option>
            <option value="fraude">Suspicion de fraude / Sécurité</option>
            <option value="demande_client">Demande explicite du client</option>
            <option value="conformite">Non-conformité fiscale ou légale</option>
          </select>
        </div>
      </ConfirmDialog>

      {/* 2. Réactiver */}
      <ConfirmDialog
        open={activateOpen}
        onOpenChange={setActivateOpen}
        title={`Réactiver l'entreprise ${identity.name}`}
        description="Les accès locataire seront rétablis immédiatement pour l'ensemble des collaborateurs de l'entreprise."
        confirmLabel="Confirmer la réactivation"
        isLoading={actionLoading}
        onConfirm={handleActivate}
      />

      {/* 3. Forcer le plan */}
      <ConfirmDialog
        open={planOpen}
        onOpenChange={setPlanOpen}
        title="Modifier / forcer le plan d'abonnement"
        description="Met à jour immédiatement le plan contractuel de l'entreprise et réajuste les quotas autorisés."
        confirmLabel="Enregistrer le plan"
        isLoading={actionLoading}
        onConfirm={handlePlanOverride}
      >
        <div className="space-y-3 pt-2">
          <div>
            <label className="text-xs font-medium text-ink block mb-1">Plan</label>
            <select
              value={selectedPlan}
              onChange={(e) => setSelectedPlan(e.target.value)}
              className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="gratuit">Gratuit</option>
              <option value="pro">Pro (15 000 FCFA/m)</option>
              <option value="entreprise">Entreprise (35 000 FCFA/m)</option>
              <option value="cabinet">Cabinet (75 000 FCFA/m)</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-ink block mb-1">Fréquence de facturation</label>
            <select
              value={billingFrequency}
              onChange={(e) => setBillingFrequency(e.target.value as any)}
              className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="monthly">Mensuelle</option>
              <option value="yearly">Annuelle</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-ink block mb-1">
              Tarif personnalisé en FCFA (optionnel)
            </label>
            <input
              type="number"
              placeholder="Laisser vide pour le tarif catalogue standard"
              value={customAmount}
              onChange={(e) => setCustomAmount(e.target.value)}
              className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>
      </ConfirmDialog>

      {/* 4. Prolonger l'essai */}
      <ConfirmDialog
        open={trialOpen}
        onOpenChange={setTrialOpen}
        title="Prolonger la période d'essai gratuit"
        description="Ajoute des jours supplémentaires à l'essai en cours à partir de la date d'échéance."
        confirmLabel="Prolonger l'essai"
        isLoading={actionLoading}
        onConfirm={handleTrialExtend}
      >
        <div className="pt-2">
          <label className="text-xs font-medium text-ink block mb-2">Durée de la prolongation</label>
          <div className="flex gap-2">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setTrialDays(d as any)}
                className={`flex-1 py-2 rounded-md border text-xs font-medium transition-colors ${
                  trialDays === d
                    ? "bg-primary/20 border-primary text-ink font-semibold"
                    : "border-border bg-background text-muted hover:text-ink"
                }`}
              >
                +{d} jours
              </button>
            ))}
          </div>
        </div>
      </ConfirmDialog>

      {/* 5. Réguler NIM e-MECeF */}
      <ConfirmDialog
        open={mecefOpen}
        onOpenChange={setMecefOpen}
        title="Réguler le NIM Machine e-MECeF"
        description="Réinitialisez ou assignez un nouveau NIM DGI (8 à 16 caractères alphanumériques). Le NIM sera masqué dans l'audit."
        confirmLabel="Mettre à jour le NIM"
        isLoading={actionLoading}
        onConfirm={handleMecefReset}
      >
        <div className="pt-2">
          <label className="text-xs font-medium text-ink block mb-1">
            Nouveau NIM (laisser vide pour effacer la configuration)
          </label>
          <input
            type="text"
            placeholder="Ex : TS01000001"
            value={newNim}
            onChange={(e) => setNewNim(e.target.value.toUpperCase())}
            className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs font-mono text-ink uppercase focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </ConfirmDialog>

      {/* 6. Supprimer une note interne */}
      <ConfirmDialog
        open={deleteNoteOpen}
        onOpenChange={setDeleteNoteOpen}
        title="Supprimer la note interne"
        description="Cette action retirera logiquement la note de l'espace entreprise. L'historique d'audit conservera la trace de la suppression."
        confirmLabel="Confirmer la suppression"
        variant="destructive"
        isLoading={actionLoading}
        onConfirm={handleDeleteNoteConfirm}
      />
    </div>
  );
}
