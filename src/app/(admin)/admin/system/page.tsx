"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Settings,
  Wrench,
  Megaphone,
  Sliders,
  Key,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Eye,
  EyeOff,
  Clock,
  Layers,
  Save,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { useToast } from "@/components/ui/use-toast";

export default function AdminSystemPage() {
  const { toast } = useToast();

  const [isLoading, setIsLoading] = useState(true);
  const [config, setConfig] = useState<any>(null);
  const [planLimits, setPlanLimits] = useState<any>(null);
  const [precedenceRule, setPrecedenceRule] = useState("");

  // Variables d'environnement
  const [envItems, setEnvItems] = useState<any[]>([]);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, string>>({});
  const [totpModalOpen, setTotpModalOpen] = useState(false);
  const [targetEnvKey, setTargetEnvKey] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [isRevealing, setIsRevealing] = useState(false);

  // Formulaire Maintenance
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [maintenanceScope, setMaintenanceScope] = useState<"full" | "read_only">("full");
  const [maintenanceMessage, setMaintenanceMessage] = useState("");
  const [maintenanceEstimatedEnd, setMaintenanceEstimatedEnd] = useState("");
  const [maintenanceReason, setMaintenanceReason] = useState("");
  const [isSavingMaintenance, setIsSavingMaintenance] = useState(false);

  // Formulaire Annonce
  const [announcementActive, setAnnouncementActive] = useState(false);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [announcementReason, setAnnouncementReason] = useState("");
  const [isSavingAnnouncement, setIsSavingAnnouncement] = useState(false);

  // Formulaire Quotas
  const [ocrQuota, setOcrQuota] = useState(50);
  const [maxInvoices, setMaxInvoices] = useState(1000);
  const [dgiThreshold, setDgiThreshold] = useState(5.0);
  const [quotaReason, setQuotaReason] = useState("");
  const [isSavingQuota, setIsSavingQuota] = useState(false);

  // Chargement des données
  const loadSystemConfig = useCallback(async () => {
    setIsLoading(true);
    try {
      const [configRes, envRes] = await Promise.all([
        fetch("/api/admin/system/config"),
        fetch("/api/admin/system/env"),
      ]);

      const configJson = await configRes.json();
      if (configJson.success && configJson.data) {
        const c = configJson.data.config;
        setConfig(c);
        setPlanLimits(configJson.data.planLimits);
        setPrecedenceRule(configJson.data.precedenceRule);

        setMaintenanceEnabled(c.maintenance_mode || false);
        setMaintenanceScope(c.maintenance_scope || "full");
        setMaintenanceMessage(c.maintenance_message || "");
        setMaintenanceEstimatedEnd(
          c.maintenance_estimated_end_at
            ? new Date(c.maintenance_estimated_end_at).toISOString().slice(0, 16)
            : ""
        );

        setAnnouncementActive(c.announcement_active || false);
        setAnnouncementTitle(c.announcement_title || "");
        setAnnouncementMessage(c.announcement_message || "");

        setOcrQuota(c.default_ocr_quota || 50);
        setMaxInvoices(c.max_invoice_per_month || 1000);
        setDgiThreshold(Number(c.dgi_alert_threshold) || 5.0);
      }

      const envJson = await envRes.json();
      if (envJson.success && envJson.data?.items) {
        setEnvItems(envJson.data.items);
      }
    } catch (err: any) {
      console.error(err);
      toast({
        title: "Erreur",
        description: "Impossible de charger la configuration système",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadSystemConfig();
  }, [loadSystemConfig]);

  // Sauvegarde Maintenance
  const handleSaveMaintenance = async () => {
    if (!maintenanceReason || maintenanceReason.trim().length < 10) {
      toast({
        title: "Motif requis",
        description: "Un motif d'audit d'au moins 10 caractères est obligatoire.",
        variant: "destructive",
      });
      return;
    }

    setIsSavingMaintenance(true);
    try {
      const res = await fetch("/api/admin/system/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: maintenanceEnabled,
          scope: maintenanceScope,
          message: maintenanceMessage.trim() || undefined,
          estimatedEndAt: maintenanceEstimatedEnd ? new Date(maintenanceEstimatedEnd).toISOString() : null,
          reason: maintenanceReason.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la mise à jour de la maintenance");
      }

      toast({
        title: maintenanceEnabled ? "Mode maintenance activé" : "Maintenance désactivée",
        description: "La mise à jour prend effet immédiatement sur le cluster locataire.",
      });

      setMaintenanceReason("");
      await loadSystemConfig();
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    } finally {
      setIsSavingMaintenance(false);
    }
  };

  // Sauvegarde Annonce
  const handleSaveAnnouncement = async () => {
    if (!announcementReason || announcementReason.trim().length < 10) {
      toast({
        title: "Motif requis",
        description: "Un motif d'audit d'au moins 10 caractères est obligatoire.",
        variant: "destructive",
      });
      return;
    }

    setIsSavingAnnouncement(true);
    try {
      const res = await fetch("/api/admin/system/announcement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          active: announcementActive,
          title: announcementTitle.trim() || undefined,
          message: announcementMessage.trim() || undefined,
          reason: announcementReason.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la publication de l'annonce");
      }

      toast({
        title: announcementActive ? "Annonce publiée" : "Annonce désactivée",
        description: "Le bandeau est diffusé sur l'ensemble de l'application locataire.",
      });

      setAnnouncementReason("");
      await loadSystemConfig();
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    } finally {
      setIsSavingAnnouncement(false);
    }
  };

  // Sauvegarde Quotas
  const handleSaveQuotas = async () => {
    if (!quotaReason || quotaReason.trim().length < 10) {
      toast({
        title: "Motif requis",
        description: "Un motif d'audit d'au moins 10 caractères est obligatoire.",
        variant: "destructive",
      });
      return;
    }

    setIsSavingQuota(true);
    try {
      const res = await fetch("/api/admin/system/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          default_ocr_quota: Number(ocrQuota),
          max_invoice_per_month: Number(maxInvoices),
          dgi_alert_threshold: Number(dgiThreshold),
          reason: quotaReason.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de l'enregistrement des quotas");
      }

      toast({
        title: "Plafonds mis à jour",
        description: "Les nouveaux plafonds par défaut sont désormais appliqués.",
      });

      setQuotaReason("");
      await loadSystemConfig();
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    } finally {
      setIsSavingQuota(false);
    }
  };

  // Révélation d'une variable protégée par TOTP
  const handleRevealSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetEnvKey || !totpCode || totpCode.length !== 6) return;

    setIsRevealing(true);
    try {
      const res = await fetch("/api/admin/system/env/reveal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: targetEnvKey,
          totp: totpCode.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la vérification TOTP");
      }

      setRevealedKeys((prev) => ({
        ...prev,
        [targetEnvKey]: json.data.value,
      }));

      toast({
        title: "Variable révélée",
        description: `La valeur de ${targetEnvKey} est affichée pour cette session.`,
      });

      setTotpModalOpen(false);
      setTotpCode("");
      setTargetEnvKey(null);
    } catch (err: any) {
      toast({ title: "Erreur d'authentification", description: err.message, variant: "destructive" });
    } finally {
      setIsRevealing(false);
    }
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

  return (
    <div className="space-y-8">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-ink">Configuration Système & Maintenance</h1>
            <span className="text-xs bg-primary/20 text-ink border border-primary/30 px-2 py-0.5 rounded-full font-semibold">
              Module 10
            </span>
          </div>
          <p className="text-xs text-muted mt-1">
            Pilotage global de la plateforme sans redéploiement : mode maintenance, annonces, quotas et inspection sécurisée.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => loadSystemConfig()}
          className="border-border text-xs gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Actualiser l'état
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* SECTION 1 : MODE MAINTENANCE */}
        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-warning/15 text-warning border border-warning/30">
                <Wrench className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-ink">Mode Maintenance</h2>
                <p className="text-2xs text-muted">Contrôle d'accès global au cluster locataire</p>
              </div>
            </div>
            <StatusBadge
              label={maintenanceEnabled ? "Activé" : "Inactif"}
              variant={maintenanceEnabled ? "warning" : "neutral"}
            />
          </div>

          <div className="space-y-3 text-xs">
            {/* Interrupteur Activation */}
            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background">
              <div>
                <span className="font-semibold text-ink block">Activer la maintenance</span>
                <span className="text-2xs text-muted">
                  Les requêtes des entreprises seront traitées selon la portée choisie.
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintenanceEnabled}
                  onChange={(e) => setMaintenanceEnabled(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>

            {/* Portée */}
            <div>
              <label className="font-medium text-ink block mb-1">Portée de la maintenance</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMaintenanceScope("full")}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    maintenanceScope === "full"
                      ? "border-primary bg-primary/10 text-ink font-semibold"
                      : "border-border bg-background text-muted"
                  }`}
                >
                  <div className="font-semibold text-ink">Totale (Full)</div>
                  <div className="text-2xs text-muted mt-0.5">Blocage 503 et redirection vers page de maintenance</div>
                </button>
                <button
                  type="button"
                  onClick={() => setMaintenanceScope("read_only")}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    maintenanceScope === "read_only"
                      ? "border-primary bg-primary/10 text-ink font-semibold"
                      : "border-border bg-background text-muted"
                  }`}
                >
                  <div className="font-semibold text-ink">Lecture seule (Partielle)</div>
                  <div className="text-2xs text-muted mt-0.5">Consultation autorisée, blocage des mutations</div>
                </button>
              </div>
            </div>

            {/* Message personnalisé */}
            <div>
              <label className="font-medium text-ink block mb-1">Message d'explication affiché aux utilisateurs</label>
              <textarea
                value={maintenanceMessage}
                onChange={(e) => setMaintenanceMessage(e.target.value)}
                placeholder="Ex : Opération d'optimisation de la base de données Ceilow en cours..."
                rows={2}
                className="w-full rounded-md border border-border bg-background p-2.5 text-xs text-ink placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {/* Date/heure estimée de fin */}
            <div>
              <label className="font-medium text-ink block mb-1">Date et heure estimée de rétablissement (UTC+1)</label>
              <input
                type="datetime-local"
                value={maintenanceEstimatedEnd}
                onChange={(e) => setMaintenanceEstimatedEnd(e.target.value)}
                className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {/* Motif obligatoire */}
            <div>
              <label className="font-medium text-ink block mb-1">
                Motif d'audit obligatoire (min 10 car.) <span className="text-error">*</span>
              </label>
              <input
                type="text"
                value={maintenanceReason}
                onChange={(e) => setMaintenanceReason(e.target.value)}
                placeholder="Ex : Migration structurelle des index comptables en production..."
                className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <span className="text-2xs text-muted mt-0.5 block">{maintenanceReason.length} / 10 caractères</span>
            </div>

            <Button
              onClick={handleSaveMaintenance}
              disabled={isSavingMaintenance || maintenanceReason.trim().length < 10}
              className="w-full bg-primary text-ink hover:bg-primary/90 text-xs gap-1.5 font-medium mt-2"
            >
              <Save className="h-3.5 w-3.5" />
              {isSavingMaintenance ? "Application en cours..." : "Appliquer les paramètres de maintenance"}
            </Button>
          </div>
        </div>

        {/* SECTION 2 : ANNONCE GLOBALE */}
        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-primary/20 text-ink border border-primary/30">
                <Megaphone className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-ink">Bandeau d'Annonce Globale</h2>
                <p className="text-2xs text-muted">Diffusion d'une information sur tous les écrans locataires</p>
              </div>
            </div>
            <StatusBadge
              label={announcementActive ? "En ligne" : "Désactivé"}
              variant={announcementActive ? "success" : "neutral"}
            />
          </div>

          <div className="space-y-3 text-xs">
            {/* Interrupteur Activation */}
            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background">
              <div>
                <span className="font-semibold text-ink block">Afficher le bandeau sur la plateforme</span>
                <span className="text-2xs text-muted">
                  Bandeau fermable pour la session par les utilisateurs locataires.
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={announcementActive}
                  onChange={(e) => setAnnouncementActive(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>

            {/* Titre */}
            <div>
              <label className="font-medium text-ink block mb-1">Titre court de l'annonce</label>
              <input
                type="text"
                value={announcementTitle}
                onChange={(e) => setAnnouncementTitle(e.target.value)}
                placeholder="Ex : Échéance déclarative TVA du 15"
                maxLength={100}
                className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {/* Message */}
            <div>
              <label className="font-medium text-ink block mb-1">Message détaillé</label>
              <textarea
                value={announcementMessage}
                onChange={(e) => setAnnouncementMessage(e.target.value)}
                placeholder="Ex : N'oubliez pas de valider vos déclarations e-MECeF avant ce soir 23h59..."
                maxLength={1000}
                rows={3}
                className="w-full rounded-md border border-border bg-background p-2.5 text-xs text-ink placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {/* Aperçu en temps réel */}
            <div className="rounded-lg border border-border bg-background p-3 space-y-1.5">
              <span className="text-2xs font-semibold text-muted uppercase tracking-wider block">
                Aperçu du bandeau locataire
              </span>
              <div className="p-2.5 rounded bg-primary/20 border border-primary/40 text-ink text-xs flex items-center gap-2">
                <Info className="h-4 w-4 text-primary shrink-0" />
                <div>
                  {announcementTitle ? <strong>{announcementTitle} : </strong> : null}
                  <span>{announcementMessage || "Votre message d'annonce s'affichera ici..."}</span>
                </div>
              </div>
            </div>

            {/* Motif obligatoire */}
            <div>
              <label className="font-medium text-ink block mb-1">
                Motif d'audit obligatoire (min 10 car.) <span className="text-error">*</span>
              </label>
              <input
                type="text"
                value={announcementReason}
                onChange={(e) => setAnnouncementReason(e.target.value)}
                placeholder="Ex : Information sur la date limite fiscale de déclaration DGI..."
                className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <span className="text-2xs text-muted mt-0.5 block">{announcementReason.length} / 10 caractères</span>
            </div>

            <Button
              onClick={handleSaveAnnouncement}
              disabled={isSavingAnnouncement || announcementReason.trim().length < 10}
              className="w-full bg-primary text-ink hover:bg-primary/90 text-xs gap-1.5 font-medium mt-2"
            >
              <Save className="h-3.5 w-3.5" />
              {isSavingAnnouncement ? "Publication..." : "Enregistrer et publier l'annonce"}
            </Button>
          </div>
        </div>
      </div>

      {/* SECTION 3 : QUOTAS PAR PLAN ET PARAMÈTRES GLOBAUX */}
      <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-primary/10 text-ink border border-primary/25">
              <Sliders className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-ink">Quotas, Plafonds & Grille Tarifaire</h2>
              <p className="text-2xs text-muted">
                {precedenceRule || "Surcharge entreprise > Plan d'abonnement (PLAN_LIMITS) > Défaut global"}
              </p>
            </div>
          </div>
        </div>

        {/* Grille par plan */}
        {planLimits && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border text-2xs uppercase tracking-wider text-muted bg-background/50">
                  <th className="py-2.5 px-4 font-semibold">Plan</th>
                  <th className="py-2.5 px-4 font-semibold">Tarif Mensuel</th>
                  <th className="py-2.5 px-4 font-semibold">Tarif Annuel</th>
                  <th className="py-2.5 px-4 font-semibold">Utilisateurs</th>
                  <th className="py-2.5 px-4 font-semibold">Factures / mois</th>
                  <th className="py-2.5 px-4 font-semibold">Quota OCR / mois</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {Object.entries(planLimits).map(([key, p]: [string, any]) => (
                  <tr key={key} className="hover:bg-background/40">
                    <td className="py-3 px-4 font-semibold text-ink capitalize">{p.name}</td>
                    <td className="py-3 px-4 tabular-nums font-mono">
                      {p.priceMonthlyXof.toLocaleString("fr-FR")} FCFA
                    </td>
                    <td className="py-3 px-4 tabular-nums font-mono">
                      {p.priceYearlyXof.toLocaleString("fr-FR")} FCFA
                    </td>
                    <td className="py-3 px-4 tabular-nums font-mono">
                      {p.maxUsers === 999999 ? "Illimité" : p.maxUsers}
                    </td>
                    <td className="py-3 px-4 tabular-nums font-mono">
                      {p.maxInvoicesPerMonth === 999999 ? "Illimité" : p.maxInvoicesPerMonth}
                    </td>
                    <td className="py-3 px-4 tabular-nums font-mono">
                      {p.ocrQuotaPerMonth} scans
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Paramètres par défaut de secours */}
        <div className="pt-4 border-t border-border space-y-3">
          <span className="text-2xs font-semibold text-ink uppercase tracking-wider block">
            Valeurs système globales par défaut (SystemConfig de secours)
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="text-2xs text-muted block mb-1">Quota OCR mensuel par défaut</label>
              <input
                type="number"
                value={ocrQuota}
                onChange={(e) => setOcrQuota(Number(e.target.value))}
                min={0}
                max={10000}
                className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink"
              />
            </div>
            <div>
              <label className="text-2xs text-muted block mb-1">Plafond factures/mois de secours</label>
              <input
                type="number"
                value={maxInvoices}
                onChange={(e) => setMaxInvoices(Number(e.target.value))}
                min={1}
                max={1000000}
                className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink"
              />
            </div>
            <div>
              <label className="text-2xs text-muted block mb-1">Seuil alerte rejet DGI (%)</label>
              <input
                type="number"
                step="0.1"
                value={dgiThreshold}
                onChange={(e) => setDgiThreshold(Number(e.target.value))}
                min={0.1}
                max={100}
                className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <input
              type="text"
              value={quotaReason}
              onChange={(e) => setQuotaReason(e.target.value)}
              placeholder="Motif obligatoire d'audit pour mise à jour des quotas (min 10 car.)..."
              className="flex-1 h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <Button
              onClick={handleSaveQuotas}
              disabled={isSavingQuota || quotaReason.trim().length < 10}
              className="bg-primary text-ink hover:bg-primary/90 text-xs gap-1.5 font-medium shrink-0"
            >
              <Save className="h-3.5 w-3.5" />
              {isSavingQuota ? "Enregistrement..." : "Mettre à jour les plafonds"}
            </Button>
          </div>
        </div>
      </div>

      {/* SECTION 4 : VARIABLES D'ENVIRONNEMENT ET INSPECTION SÉCURISÉE */}
      <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-ink/10 text-ink border border-border">
              <Key className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-ink">Variables d'Environnement (Liste Blanche)</h2>
              <p className="text-2xs text-muted">
                Inspection contrôlée avec double authentification TOTP. Les secrets d'auth admin ne figurent pas dans la liste.
              </p>
            </div>
          </div>
          <span className="text-2xs text-muted font-mono">{envItems.length} variables whitelistées</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border text-2xs uppercase tracking-wider text-muted bg-background/50">
                <th className="py-2.5 px-4 font-semibold">Clé Système</th>
                <th className="py-2.5 px-4 font-semibold">État</th>
                <th className="py-2.5 px-4 font-semibold">Valeur Actuelle</th>
                <th className="py-2.5 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {envItems.map((item) => {
                const isRevealed = Boolean(revealedKeys[item.key]);
                return (
                  <tr key={item.key} className="hover:bg-background/40">
                    <td className="py-3 px-4 font-mono font-semibold text-ink">{item.key}</td>
                    <td className="py-3 px-4">
                      <StatusBadge
                        label={item.isConfigured ? "Configurée" : "Non définie"}
                        variant={item.isConfigured ? "success" : "neutral"}
                      />
                    </td>
                    <td className="py-3 px-4 font-mono text-xs">
                      {isRevealed ? (
                        <span className="bg-primary/20 text-ink px-2 py-0.5 rounded font-bold break-all">
                          {revealedKeys[item.key]}
                        </span>
                      ) : (
                        <span className="text-muted tracking-widest">{item.maskedValue}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isRevealed ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setRevealedKeys((prev) => {
                              const copy = { ...prev };
                              delete copy[item.key];
                              return copy;
                            });
                          }}
                          className="h-7 text-2xs border-border gap-1"
                        >
                          <EyeOff className="h-3 w-3" />
                          Masquer
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setTargetEnvKey(item.key);
                            setTotpCode("");
                            setTotpModalOpen(true);
                          }}
                          className="h-7 text-2xs border-border gap-1 text-ink"
                        >
                          <Eye className="h-3 w-3" />
                          Révéler (TOTP)
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODALE TOTP DE RÉVÉLATION */}
      {totpModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-background-secondary p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-semibold text-ink">Vérification de Sécurité TOTP</h3>
              </div>
              <button
                type="button"
                onClick={() => setTotpModalOpen(false)}
                className="text-muted hover:text-ink text-xs font-semibold"
              >
                Fermer
              </button>
            </div>

            <p className="text-xs text-muted leading-relaxed">
              Pour inspecter la variable <strong className="text-ink font-mono">{targetEnvKey}</strong>, entrez le code
              à 6 chiffres généré par votre application d'authentification (Google Authenticator / 2FA).
            </p>

            <form onSubmit={handleRevealSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-ink block mb-1">Code TOTP (6 chiffres)</label>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="000000"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                  autoFocus
                  required
                  className="w-full h-11 text-center text-lg font-mono tracking-widest rounded-md border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setTotpModalOpen(false)}
                  className="border-border text-xs"
                >
                  Annuler
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isRevealing || totpCode.length !== 6}
                  className="bg-primary text-ink hover:bg-primary/90 text-xs gap-1.5 font-medium"
                >
                  {isRevealing ? "Vérification..." : "Révéler la valeur"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
