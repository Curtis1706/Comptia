"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  LifeBuoy,
  Send,
  Mail,
  Search,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Eye,
  Building2,
  Clock,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge, StatusVariant } from "@/components/admin/StatusBadge";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { useToast } from "@/components/ui/use-toast";

export default function AdminSupportPage() {
  const { toast } = useToast();

  const [emails, setEmails] = useState<any[]>([]);
  const [totalEmails, setTotalEmails] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);

  // Filtres
  const [filterStatus, setFilterStatus] = useState<string>("");

  // Modale d'envoi
  const [dialogOpen, setDialogOpen] = useState(false);
  const [step, setStep] = useState<"form" | "preview">("form");
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("relance_paiement");

  // Recherche entreprise
  const [companySearch, setCompanySearch] = useState("");
  const [companyResults, setCompanyResults] = useState<any[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<any | null>(null);
  const [isSearchingCompany, setIsSearchingCompany] = useState(false);

  // Variables du template
  const [formVariables, setFormVariables] = useState<Record<string, any>>({
    companyName: "",
    contactName: "",
    amountXof: 15000,
    dueDate: new Date().toISOString().split("T")[0],
    daysOverdue: 5,
  });

  // Aperçu
  const [previewData, setPreviewData] = useState<any | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

  // Motif et envoi
  const [reason, setReason] = useState("");
  const [isSending, setIsSending] = useState(false);

  // Charger les emails
  const loadEmails = useCallback(async () => {
    setIsLoading(true);
    try {
      const url = new URL("/api/admin/support/emails", window.location.origin);
      url.searchParams.set("page", String(page));
      url.searchParams.set("pageSize", String(pageSize));
      if (filterStatus) url.searchParams.set("status", filterStatus);

      const res = await fetch(url.toString());
      const json = await res.json();
      if (json.success && json.data) {
        setEmails(json.data.items || []);
        setTotalEmails(json.data.pagination.total || 0);
        setTotalPages(json.data.pagination.totalPages || 1);
      }
    } catch (err: any) {
      console.error(err);
      toast({
        title: "Erreur",
        description: "Impossible de charger la liste des e-mails",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, filterStatus, toast]);

  // Charger les templates
  const loadTemplates = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/support/templates");
      const json = await res.json();
      if (json.success && json.data) {
        setTemplates(json.data);
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    loadEmails();
  }, [loadEmails]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  // Recherche d'entreprises dynamique
  useEffect(() => {
    if (!companySearch.trim() || companySearch.length < 2) {
      setCompanyResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingCompany(true);
      try {
        const res = await fetch(`/api/admin/companies?q=${encodeURIComponent(companySearch)}&pageSize=5`);
        const json = await res.json();
        if (json.success && json.data?.items) {
          setCompanyResults(json.data.items);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsSearchingCompany(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [companySearch]);

  // Sélection entreprise
  const handleSelectCompany = (comp: any) => {
    setSelectedCompany(comp);
    setCompanySearch(comp.name);
    setCompanyResults([]);
    setFormVariables((prev) => ({
      ...prev,
      companyName: comp.name,
      contactName: comp.name,
      ifu: comp.ifu || "",
    }));
  };

  // Prévisualisation de l'email
  const handlePreview = async () => {
    if (!selectedCompany) {
      toast({ title: "Validation", description: "Veuillez sélectionner une entreprise cible", variant: "destructive" });
      return;
    }
    setIsPreviewLoading(true);
    try {
      // Nettoyer les types numériques
      const cleanVars: Record<string, any> = { ...formVariables };
      if ("amountXof" in cleanVars) cleanVars.amountXof = Number(cleanVars.amountXof);
      if ("daysOverdue" in cleanVars) cleanVars.daysOverdue = Number(cleanVars.daysOverdue);
      if ("daysRemaining" in cleanVars) cleanVars.daysRemaining = Number(cleanVars.daysRemaining);
      if ("stuckInvoicesCount" in cleanVars) cleanVars.stuckInvoicesCount = Number(cleanVars.stuckInvoicesCount);

      const res = await fetch("/api/admin/support/emails?preview=true", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          template: selectedTemplateId,
          variables: cleanVars,
          reason: "Prévisualisation du modèle d'e-mail système",
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec du rendu de l'aperçu");
      }

      setPreviewData(json.data);
      setStep("preview");
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    } finally {
      setIsPreviewLoading(false);
    }
  };

  // Envoi effectif
  const handleSend = async () => {
    if (!reason || reason.trim().length < 10) {
      toast({
        title: "Motif requis",
        description: "Un motif d'au moins 10 caractères est obligatoire pour l'audit.",
        variant: "destructive",
      });
      return;
    }

    setIsSending(true);
    try {
      const cleanVars: Record<string, any> = { ...formVariables };
      if ("amountXof" in cleanVars) cleanVars.amountXof = Number(cleanVars.amountXof);
      if ("daysOverdue" in cleanVars) cleanVars.daysOverdue = Number(cleanVars.daysOverdue);
      if ("daysRemaining" in cleanVars) cleanVars.daysRemaining = Number(cleanVars.daysRemaining);
      if ("stuckInvoicesCount" in cleanVars) cleanVars.stuckInvoicesCount = Number(cleanVars.stuckInvoicesCount);

      const res = await fetch("/api/admin/support/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          template: selectedTemplateId,
          variables: cleanVars,
          reason: reason.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de l'envoi de l'e-mail");
      }

      toast({
        title: "E-mail envoyé",
        description: `L'e-mail a été envoyé avec succès à ${previewData?.to || "l'entreprise"}.`,
      });

      // Reset
      setDialogOpen(false);
      setStep("form");
      setSelectedCompany(null);
      setCompanySearch("");
      setReason("");
      setPreviewData(null);
      await loadEmails();
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-ink">Support & E-mails Système</h1>
            <span className="text-xs bg-primary/20 text-ink border border-primary/30 px-2 py-0.5 rounded-full font-semibold">
              Module 8
            </span>
          </div>
          <p className="text-xs text-muted mt-1">
            Traçabilité des notifications transactionnelles et relances amiables. Destinataires obligatoirement dérivés de la base.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadEmails()}
            disabled={isLoading}
            className="border-border text-xs gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Actualiser
          </Button>

          <Button
            size="sm"
            onClick={() => {
              setStep("form");
              setDialogOpen(true);
            }}
            className="bg-primary text-ink hover:bg-primary/90 text-xs gap-1.5 font-medium"
          >
            <Send className="h-3.5 w-3.5" />
            Envoyer un e-mail système
          </Button>
        </div>
      </div>

      {/* Cartes récapitulatives */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-background-secondary p-4">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>Total e-mails envoyés</span>
            <Mail className="h-4 w-4 text-muted" />
          </div>
          <div className="text-2xl font-bold text-ink tabular-nums">{totalEmails}</div>
          <p className="text-2xs text-muted mt-1">Envois tracés dans la piste d'audit</p>
        </div>

        <div className="rounded-xl border border-border bg-background-secondary p-4">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>Modèles pré-rédigés</span>
            <LifeBuoy className="h-4 w-4 text-muted" />
          </div>
          <div className="text-2xl font-bold text-ink tabular-nums">{templates.length || 5}</div>
          <p className="text-2xs text-muted mt-1">Versionnés et conformes DGI / Fiscal</p>
        </div>

        <div className="rounded-xl border border-border bg-background-secondary p-4">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>Quota de sécurité</span>
            <ShieldAlert className="h-4 w-4 text-warning" />
          </div>
          <div className="text-2xl font-bold text-ink tabular-nums">5 / jour</div>
          <p className="text-2xs text-muted mt-1">Plafond anti-spam strict par entreprise</p>
        </div>
      </div>

      {/* Tableau des e-mails envoyés */}
      <div className="rounded-xl border border-border bg-background-secondary overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Journal des notifications transmises</h2>
            <p className="text-xs text-muted">Historique complet des e-mails émis par les administrateurs et le système.</p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Tous les statuts</option>
              <option value="sent">Envoyé (Succès)</option>
              <option value="failed">Échec d'envoi</option>
            </select>
          </div>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-xs text-muted">Chargement de l'historique...</div>
        ) : emails.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">Aucun e-mail système envoyé pour le moment.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border text-2xs uppercase tracking-wider text-muted bg-background/50">
                  <th className="py-2.5 px-4 font-semibold">Date</th>
                  <th className="py-2.5 px-4 font-semibold">Entreprise</th>
                  <th className="py-2.5 px-4 font-semibold">Modèle & Objet</th>
                  <th className="py-2.5 px-4 font-semibold">Destinataire</th>
                  <th className="py-2.5 px-4 font-semibold">Émis par</th>
                  <th className="py-2.5 px-4 font-semibold">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {emails.map((m: any) => {
                  const isSent = m.status === "sent";
                  return (
                    <tr key={m.id} className="hover:bg-background/40 transition-colors">
                      <td className="py-3 px-4 tabular-nums font-mono text-muted text-2xs">
                        {new Date(m.created_at).toLocaleString("fr-FR")}
                      </td>
                      <td className="py-3 px-4 font-medium text-ink">
                        <div>{m.company?.name || "Entreprise"}</div>
                        {m.company?.ifu && (
                          <div className="text-2xs text-muted font-mono">IFU: {m.company.ifu}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-ink">{m.subject}</div>
                        <div className="text-2xs text-muted font-mono">Template : {m.template}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-ink">{m.to_email}</td>
                      <td className="py-3 px-4 text-muted">
                        {m.admin?.name || "Système"}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          label={isSent ? "Délivré" : "Échec"}
                          variant={isSent ? "success" : "error"}
                        />
                        {m.error && (
                          <div className="text-2xs text-error mt-0.5 truncate max-w-xs" title={m.error}>
                            {m.error}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-3 border-t border-border flex items-center justify-between text-xs text-muted">
            <span>Page {page} sur {totalPages}</span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="h-7 text-xs border-border"
              >
                Précédent
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="h-7 text-xs border-border"
              >
                Suivant
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Dialogue d'envoi d'e-mail système */}
      {dialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-border bg-background-secondary p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  {step === "form" ? "Rédiger un e-mail système" : "Prévisualisation du message avant envoi"}
                </h3>
                <p className="text-xs text-muted">
                  {step === "form"
                    ? "Sélectionnez l'entreprise locataire et le modèle homologué."
                    : "Vérifiez le rendu exact et le destinataire dérivé de la base."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDialogOpen(false)}
                className="text-muted hover:text-ink text-xs font-semibold"
              >
                Fermer
              </button>
            </div>

            {step === "form" ? (
              <div className="space-y-4 text-xs">
                {/* 1. Sélection entreprise */}
                <div>
                  <label className="font-medium text-ink block mb-1">
                    Entreprise cible <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Tapez le nom ou l'IFU de l'entreprise..."
                      value={companySearch}
                      onChange={(e) => setCompanySearch(e.target.value)}
                      className="w-full h-9 rounded-md border border-border bg-background px-3 pr-8 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    <Search className="absolute right-2.5 top-2.5 h-4 w-4 text-muted pointer-events-none" />
                  </div>

                  {companyResults.length > 0 && (
                    <div className="mt-1 rounded-md border border-border bg-background shadow-md overflow-hidden divide-y divide-border">
                      {companyResults.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleSelectCompany(c)}
                          className="w-full p-2.5 text-left hover:bg-background-secondary flex justify-between items-center transition-colors"
                        >
                          <div>
                            <span className="font-semibold text-ink">{c.name}</span>
                            <span className="text-muted ml-2 font-mono text-2xs">IFU: {c.ifu}</span>
                          </div>
                          <span className="text-2xs text-muted capitalize">{c.subscription?.plan || "gratuit"}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {selectedCompany && (
                    <div className="mt-2 p-2 rounded bg-primary/10 border border-primary/30 flex items-center justify-between text-2xs text-ink">
                      <span>
                        Cible sélectionnée : <strong>{selectedCompany.name}</strong> (ID: {selectedCompany.id.slice(0, 8)}...)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCompany(null);
                          setCompanySearch("");
                        }}
                        className="text-muted hover:text-ink underline"
                      >
                        Changer
                      </button>
                    </div>
                  )}
                </div>

                {/* 2. Choix du modèle */}
                <div>
                  <label className="font-medium text-ink block mb-1">
                    Modèle homologué <span className="text-error">*</span>
                  </label>
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="relance_paiement">Relance de paiement d'abonnement</option>
                    <option value="essai_expirant">Fin prochaine de la période d'essai</option>
                    <option value="conformite_dgi">Alerte de conformité fiscale DGI / NIM</option>
                    <option value="expiration_licence">Échéance annuelle de souscription</option>
                    <option value="incident_resolu">Résolution d'incident technique</option>
                  </select>
                </div>

                {/* 3. Variables dynamiques */}
                <div className="rounded-lg border border-border bg-background p-3.5 space-y-3">
                  <span className="font-semibold text-ink text-2xs uppercase tracking-wider block">
                    Variables du message
                  </span>

                  <div>
                    <label className="text-2xs text-muted block mb-0.5">Nom du contact</label>
                    <input
                      type="text"
                      value={formVariables.contactName || ""}
                      onChange={(e) => setFormVariables({ ...formVariables, contactName: e.target.value })}
                      className="w-full h-8 rounded border border-border bg-background px-2.5 text-xs text-ink"
                    />
                  </div>

                  {selectedTemplateId === "relance_paiement" && (
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-2xs text-muted block mb-0.5">Montant en FCFA</label>
                        <input
                          type="number"
                          value={formVariables.amountXof || 15000}
                          onChange={(e) => setFormVariables({ ...formVariables, amountXof: e.target.value })}
                          className="w-full h-8 rounded border border-border bg-background px-2.5 text-xs text-ink"
                        />
                      </div>
                      <div>
                        <label className="text-2xs text-muted block mb-0.5">Date d'échéance</label>
                        <input
                          type="date"
                          value={formVariables.dueDate || ""}
                          onChange={(e) => setFormVariables({ ...formVariables, dueDate: e.target.value })}
                          className="w-full h-8 rounded border border-border bg-background px-2.5 text-xs text-ink"
                        />
                      </div>
                      <div>
                        <label className="text-2xs text-muted block mb-0.5">Jours de retard</label>
                        <input
                          type="number"
                          value={formVariables.daysOverdue || 5}
                          onChange={(e) => setFormVariables({ ...formVariables, daysOverdue: e.target.value })}
                          className="w-full h-8 rounded border border-border bg-background px-2.5 text-xs text-ink"
                        />
                      </div>
                    </div>
                  )}

                  {selectedTemplateId === "essai_expirant" && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-2xs text-muted block mb-0.5">Jours restants</label>
                        <input
                          type="number"
                          value={formVariables.daysRemaining || 3}
                          onChange={(e) => setFormVariables({ ...formVariables, daysRemaining: e.target.value })}
                          className="w-full h-8 rounded border border-border bg-background px-2.5 text-xs text-ink"
                        />
                      </div>
                      <div>
                        <label className="text-2xs text-muted block mb-0.5">Date d'expiration</label>
                        <input
                          type="date"
                          value={formVariables.expiryDate || ""}
                          onChange={(e) => setFormVariables({ ...formVariables, expiryDate: e.target.value })}
                          className="w-full h-8 rounded border border-border bg-background px-2.5 text-xs text-ink"
                        />
                      </div>
                    </div>
                  )}

                  {selectedTemplateId === "conformite_dgi" && (
                    <div>
                      <label className="text-2xs text-muted block mb-0.5">Factures bloquées</label>
                      <input
                        type="number"
                        value={formVariables.stuckInvoicesCount || 1}
                        onChange={(e) => setFormVariables({ ...formVariables, stuckInvoicesCount: e.target.value })}
                        className="w-full h-8 rounded border border-border bg-background px-2.5 text-xs text-ink"
                      />
                    </div>
                  )}

                  {selectedTemplateId === "expiration_licence" && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-2xs text-muted block mb-0.5">Nom du plan</label>
                        <input
                          type="text"
                          value={formVariables.planName || "Pro Annuel"}
                          onChange={(e) => setFormVariables({ ...formVariables, planName: e.target.value })}
                          className="w-full h-8 rounded border border-border bg-background px-2.5 text-xs text-ink"
                        />
                      </div>
                      <div>
                        <label className="text-2xs text-muted block mb-0.5">Date d'expiration</label>
                        <input
                          type="date"
                          value={formVariables.expirationDate || ""}
                          onChange={(e) => setFormVariables({ ...formVariables, expirationDate: e.target.value })}
                          className="w-full h-8 rounded border border-border bg-background px-2.5 text-xs text-ink"
                        />
                      </div>
                    </div>
                  )}

                  {selectedTemplateId === "incident_resolu" && (
                    <div>
                      <label className="text-2xs text-muted block mb-0.5">Résumé de l'incident résolu</label>
                      <textarea
                        value={formVariables.incidentSummary || ""}
                        onChange={(e) => setFormVariables({ ...formVariables, incidentSummary: e.target.value })}
                        placeholder="Ex : Rétablissement des passerelles e-MECeF suite à maintenance DGI..."
                        rows={2}
                        className="w-full rounded border border-border bg-background p-2 text-xs text-ink"
                      />
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDialogOpen(false)}
                    className="border-border text-xs"
                  >
                    Annuler
                  </Button>
                  <Button
                    size="sm"
                    onClick={handlePreview}
                    disabled={isPreviewLoading || !selectedCompany}
                    className="bg-primary text-ink hover:bg-primary/90 text-xs gap-1.5 font-medium"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {isPreviewLoading ? "Génération..." : "Prévisualiser le message"}
                  </Button>
                </div>
              </div>
            ) : (
              /* Étape Prévisualisation */
              <div className="space-y-4 text-xs">
                <div className="rounded-lg border border-border bg-background p-4 space-y-2">
                  <div className="flex justify-between items-center border-b border-border/50 pb-2 text-2xs text-muted font-mono">
                    <span>
                      Destinataire (dérivé base) : <strong className="text-ink">{previewData?.to}</strong>
                    </span>
                    <span>Modèle : {selectedTemplateId}</span>
                  </div>
                  <div>
                    <span className="text-2xs text-muted block">Objet :</span>
                    <strong className="text-ink text-xs">{previewData?.subject}</strong>
                  </div>
                  <div className="pt-2">
                    <span className="text-2xs text-muted block mb-1">Rendu HTML client :</span>
                    <div
                      className="p-4 rounded border border-border bg-white text-ink text-xs shadow-inner overflow-x-auto"
                      dangerouslySetInnerHTML={{ __html: previewData?.html || "" }}
                    />
                  </div>
                </div>

                <div>
                  <label className="font-medium text-ink block mb-1">
                    Motif obligatoire pour l'audit admin (min 10 car.) <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Ex : Relance amiable suite à facture de renouvellement échue..."
                    className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
                    required
                  />
                  <span className="text-2xs text-muted mt-0.5 block">{reason.length} / 10 caractères minimum</span>
                </div>

                <div className="flex justify-between items-center pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setStep("form")}
                    disabled={isSending}
                    className="border-border text-xs"
                  >
                    Retour à l'édition
                  </Button>

                  <Button
                    size="sm"
                    onClick={handleSend}
                    disabled={isSending || reason.trim().length < 10}
                    className="bg-primary text-ink hover:bg-primary/90 text-xs gap-1.5 font-medium"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {isSending ? "Transmission..." : "Confirmer et envoyer l'e-mail"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
