"use client";

import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  ApiPaymentProofForm,
  type PaymentInstructionsView,
  type PaymentProofItem,
} from "@/components/features/api/ApiPaymentProofForm";
import type { SerializedApiFiscalProfile } from "@/lib/services/api-fiscal-profile.service";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldCheck,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface WebCompanyMecefInfo {
  company_id: string;
  name: string;
  ifu: string;
  rccm: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  tax_regime: string;
  mecef_verified: boolean;
  mecef_nim: string | null;
  mecef_mode: string;
}

interface TrialContextInfo {
  is_initial_trial_active: boolean;
  can_start_initial_trial: boolean;
  trial_ends_at: string | null;
  monthly_fee_xof: number;
  annual_fee_xof: number;
  included_monthly_invoices: number;
  overage_unit_fee_xof: number;
}

interface ApiProfileWizardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialParentProfile?: SerializedApiFiscalProfile | null;
  establishments: SerializedApiFiscalProfile[];
  webCompanyMecef: WebCompanyMecefInfo | null;
  trialContext: TrialContextInfo | null;
  paymentInstructions: PaymentInstructionsView;
  paymentProofs: PaymentProofItem[];
  onCompleted: (createdProfile?: SerializedApiFiscalProfile) => void;
}

export function ApiProfileWizardModal({
  open,
  onOpenChange,
  initialParentProfile,
  establishments,
  webCompanyMecef,
  trialContext,
  paymentInstructions,
  paymentProofs,
  onCompleted,
}: ApiProfileWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Etape 1 : Identite
  const [profileType, setProfileType] = useState<"establishment" | "branch">("establishment");
  const [parentProfileId, setParentProfileId] = useState<string>("");
  const [name, setName] = useState("");
  const [branchName, setBranchName] = useState("");
  const [ifu, setIfu] = useState("");
  const [rccm, setRccm] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [taxRegime, setTaxRegime] = useState("reel");
  const [syncToWeb, setSyncToWeb] = useState(false);

  // Etape 2 : Jeton e-MECeF DGI
  const [tokenSource, setTokenSource] = useState<
    "dedicated" | "copied_from_web" | "inherited_from_parent"
  >("dedicated");
  const [mecefMode, setMecefMode] = useState<"production" | "sandbox">("production");
  const [mecefToken, setMecefToken] = useState("");
  const [testingDgi, setTestingDgi] = useState(false);
  const [verifiedNim, setVerifiedNim] = useState<string | null>(null);
  const [dgiError, setDgiError] = useState<{
    message: string;
    remediation: string[];
  } | null>(null);

  // Etape 3 : Creation + Preuve / Essai
  const [creating, setCreating] = useState(false);
  const [createdProfile, setCreatedProfile] = useState<SerializedApiFiscalProfile | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setDgiError(null);
    setVerifiedNim(null);
    setCreatedProfile(null);
    setMecefToken("");
    setSyncToWeb(false);

    if (initialParentProfile) {
      setProfileType("branch");
      setParentProfileId(initialParentProfile.id);
      setName(initialParentProfile.name);
      setBranchName("");
      setIfu(initialParentProfile.ifu);
      setRccm(initialParentProfile.rccm || "");
      setAddress(initialParentProfile.address || "");
      setCity(initialParentProfile.city || "");
      setPhone(initialParentProfile.phone || "");
      setEmail(initialParentProfile.email || "");
      setTaxRegime(initialParentProfile.tax_regime || "reel");
      setTokenSource("inherited_from_parent");
      setMecefMode(
        initialParentProfile.mecef_mode === "sandbox" ? "sandbox" : "production"
      );
    } else {
      setProfileType("establishment");
      setParentProfileId("");
      setName("");
      setBranchName("");
      setIfu("");
      setRccm("");
      setAddress("");
      setCity("");
      setPhone("");
      setEmail("");
      setTaxRegime("reel");
      setTokenSource("dedicated");
      setMecefMode("production");
    }
  }, [open, initialParentProfile]);

  const selectedParent =
    establishments.find((p) => p.id === parentProfileId) || null;
  const effectiveIfu = (
    profileType === "branch" && selectedParent ? selectedParent.ifu : ifu
  ).trim();
  const sameIfuAsWeb = Boolean(
    webCompanyMecef?.ifu && effectiveIfu === webCompanyMecef.ifu
  );
  const canImportWeb = Boolean(sameIfuAsWeb && webCompanyMecef?.mecef_verified);

  const handlePrefillOwnCompany = () => {
    if (!webCompanyMecef) return;
    setName(webCompanyMecef.name);
    setIfu(webCompanyMecef.ifu);
    setRccm(webCompanyMecef.rccm || "");
    setAddress(webCompanyMecef.address || "");
    setCity(webCompanyMecef.city || "");
    setPhone(webCompanyMecef.phone || "");
    setEmail(webCompanyMecef.email || "");
    setTaxRegime(webCompanyMecef.tax_regime || "reel");
    if (webCompanyMecef.mecef_verified) {
      setTokenSource("copied_from_web");
    }
    toast.success("Coordonnees de votre entreprise pre-remplies.");
  };

  const handleStep1Next = () => {
    if (!name.trim() || name.trim().length < 2) {
      toast.error("Indiquez la raison sociale ou le nom commercial.");
      document.getElementById("wiz-prof-name")?.focus();
      return;
    }
    if (profileType === "branch") {
      if (!selectedParent) {
        toast.error("Selectionnez l'etablissement parent pour cette filiale.");
        return;
      }
      if (!branchName.trim()) {
        toast.error("Saisissez le nom de la filiale ou du point de vente.");
        document.getElementById("wiz-prof-branch")?.focus();
        return;
      }
    } else if (!/^\d{13}$/.test(effectiveIfu)) {
      toast.error("L'IFU doit contenir exactement 13 chiffres.");
      document.getElementById("wiz-prof-ifu")?.focus();
      return;
    }

    if (!sameIfuAsWeb) {
      setSyncToWeb(false);
    }
    if (profileType === "establishment" && tokenSource === "inherited_from_parent") {
      setTokenSource("dedicated");
    }
    if (tokenSource === "copied_from_web" && !canImportWeb) {
      setTokenSource("dedicated");
    }

    setStep(2);
  };

  const handleTestDedicatedToken = async () => {
    setDgiError(null);
    setVerifiedNim(null);

    if (mecefToken.trim().length < 10) {
      toast.error("Collez d'abord le jeton e-MECeF DGI complet.");
      document.getElementById("wiz-mecef-token")?.focus();
      return;
    }

    setTestingDgi(true);
    try {
      const resp = await fetch("/api/settings/api-profiles/mecef-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ifu: effectiveIfu,
          mecef_token: mecefToken.trim(),
          mecef_mode: mecefMode,
        }),
      });
      const result = await resp.json().catch(() => null);
      if (resp.ok && result?.success) {
        const nim = result.data?.nim || "Detecte";
        setVerifiedNim(nim);
        toast.success(result.message || `Jeton DGI valide (NIM : ${nim}).`);
      } else {
        const msg =
          result?.error || "Echec de verification du jeton aupres de la DGI.";
        const steps = Array.isArray(result?.remediation_steps)
          ? result.remediation_steps
          : [];
        setDgiError({ message: msg, remediation: steps });
        toast.error(msg);
      }
    } catch {
      toast.error("Erreur reseau lors du test DGI.");
    } finally {
      setTestingDgi(false);
    }
  };

  const handleCreateAndProceed = async () => {
    setDgiError(null);
    if (tokenSource === "dedicated" && !verifiedNim) {
      toast.error("Testez et validez d'abord la connexion e-MECeF DGI.");
      return;
    }

    setCreating(true);
    try {
      const resp = await fetch("/api/settings/api-profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          profile_type: profileType,
          parent_profile_id: profileType === "branch" ? selectedParent?.id : null,
          name: name.trim(),
          branch_name: branchName.trim() || null,
          ifu: effectiveIfu,
          rccm: rccm.trim() || null,
          address: address.trim() || null,
          city: city.trim() || null,
          phone: phone.trim() || null,
          email: email.trim() || null,
          tax_regime: taxRegime,
          mecef_token_source: tokenSource,
          mecef_token: tokenSource === "dedicated" ? mecefToken.trim() : undefined,
          mecef_mode: mecefMode,
          sync_to_web_accounting: sameIfuAsWeb ? syncToWeb : false,
        }),
      });
      const result = await resp.json().catch(() => null);
      if (resp.ok && result?.success && result?.data?.profile) {
        const prof = result.data.profile as SerializedApiFiscalProfile;
        setCreatedProfile(prof);
        setStep(3);
        toast.success("Profil fiscal API enregistre et verifie.");
        onCompleted(prof);
      } else {
        const msg = result?.error || "Impossible d'enregistrer le profil fiscal.";
        const steps = Array.isArray(result?.remediation_steps)
          ? result.remediation_steps
          : [];
        if (steps.length > 0) {
          setDgiError({ message: msg, remediation: steps });
        }
        toast.error(msg);
      }
    } catch {
      toast.error("Erreur reseau lors de la creation.");
    } finally {
      setCreating(false);
    }
  };

  const stepsMeta = [
    { num: 1 as const, label: "1. Identite & IFU" },
    { num: 2 as const, label: "2. Jeton e-MECeF DGI" },
    { num: 3 as const, label: "3. Facturation & Cle" },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-background border-border max-w-2xl max-h-[92vh] overflow-y-auto font-sans tabular-nums">
        <DialogHeader>
          <DialogTitle className="text-ink flex items-center gap-2">
            {profileType === "branch" ? (
              <Store className="h-5 w-5 text-ink" aria-hidden="true" />
            ) : (
              <Building2 className="h-5 w-5 text-ink" aria-hidden="true" />
            )}
            {profileType === "branch"
              ? "Ajouter une filiale ou un point de vente"
              : "Ajouter un etablissement fiscal API"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted">
            Configurez en 3 etapes simples l&apos;identite fiscale, la verification DGI e-MECeF et l&apos;activation.
          </DialogDescription>
        </DialogHeader>

        {/* Stepper horizontal (inspire Wizard Steps 21st.dev, tokens Ceilow) */}
        <ol className="grid grid-cols-3 gap-2 text-xs">
          {stepsMeta.map((item) => {
            const active = step === item.num;
            const passed = step > item.num;
            return (
              <li
                key={item.num}
                className={cn(
                  "rounded-lg border px-3 py-2 font-medium text-center transition-colors",
                  active
                    ? "border-primary bg-primary/15 text-ink font-semibold"
                    : passed
                    ? "border-success/40 bg-success/10 text-success-deep dark:text-success"
                    : "border-border bg-background-secondary text-muted"
                )}
              >
                {item.label}
              </li>
            );
          })}
        </ol>

        {/* ETAPE 1 : IDENTITE */}
        {step === 1 && (
          <div className="space-y-4 text-xs">
            {!initialParentProfile && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setProfileType("establishment")}
                  className={cn(
                    "min-h-[44px] rounded-lg border p-3 text-left transition-colors cursor-pointer",
                    profileType === "establishment"
                      ? "border-primary bg-primary/10 text-ink font-semibold"
                      : "border-border bg-background-secondary text-muted hover:text-ink"
                  )}
                >
                  <span className="block text-ink font-semibold">Nouvel etablissement (IFU propre)</span>
                  <span className="block text-[11px] text-muted mt-0.5">
                    Pour une entreprise distincte avec son IFU a 13 chiffres.
                  </span>
                </button>
                <button
                  type="button"
                  disabled={establishments.length === 0}
                  onClick={() => {
                    setProfileType("branch");
                    if (!parentProfileId && establishments[0]) {
                      const p = establishments[0];
                      setParentProfileId(p.id);
                      setName(p.name);
                      setIfu(p.ifu);
                      setTokenSource("inherited_from_parent");
                    }
                  }}
                  className={cn(
                    "min-h-[44px] rounded-lg border p-3 text-left transition-colors cursor-pointer disabled:opacity-50",
                    profileType === "branch"
                      ? "border-primary bg-primary/10 text-ink font-semibold"
                      : "border-border bg-background-secondary text-muted hover:text-ink"
                  )}
                >
                  <span className="block text-ink font-semibold">Nouvelle filiale (meme IFU)</span>
                  <span className="block text-[11px] text-muted mt-0.5">
                    {establishments.length === 0
                      ? "Creez d'abord un etablissement principal."
                      : "Boutique ou caisse supplementaire rattachée a un etablissement."}
                  </span>
                </button>
              </div>
            )}

            {profileType === "establishment" && webCompanyMecef && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border border-border bg-background-secondary p-3">
                <span className="text-muted">
                  Vous connectez la caisse ou boutique de <strong className="text-ink">{webCompanyMecef.name}</strong> ?
                </span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePrefillOwnCompany}
                  className="min-h-[36px] border-border bg-background text-ink text-xs font-semibold shrink-0"
                >
                  Pre-remplir avec mon dossier
                </Button>
              </div>
            )}

            {profileType === "branch" && (
              <div className="space-y-1.5">
                <label htmlFor="wiz-prof-parent" className="block font-semibold text-ink">
                  Etablissement parent (IFU partage)
                </label>
                <select
                  id="wiz-prof-parent"
                  value={parentProfileId}
                  onChange={(e) => {
                    const p = establishments.find((item) => item.id === e.target.value);
                    setParentProfileId(e.target.value);
                    if (p) {
                      setName(p.name);
                      setIfu(p.ifu);
                    }
                  }}
                  className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Selectionnez un etablissement</option>
                  {establishments.map((est) => (
                    <option key={est.id} value={est.id}>
                      {est.name} (IFU : {est.ifu})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="wiz-prof-name" className="block font-semibold text-ink">
                  Raison sociale / Entreprise *
                </label>
                <input
                  id="wiz-prof-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex : Kilimandjaro SARL"
                  className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="wiz-prof-branch" className="block font-semibold text-ink">
                  {profileType === "branch"
                    ? "Nom de la filiale / boutique *"
                    : "Nom du point de vente (optionnel)"}
                </label>
                <input
                  id="wiz-prof-branch"
                  type="text"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="Ex : Kilimandjaro Calavi"
                  className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="wiz-prof-ifu" className="block font-semibold text-ink">
                  IFU (13 chiffres) *
                </label>
                <input
                  id="wiz-prof-ifu"
                  type="text"
                  maxLength={13}
                  disabled={profileType === "branch"}
                  value={effectiveIfu}
                  onChange={(e) => setIfu(e.target.value.replace(/\D/g, ""))}
                  placeholder="320XXXXXXXXXX"
                  className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink font-mono disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="wiz-prof-rccm" className="block font-semibold text-ink">
                  RCCM (optionnel)
                </label>
                <input
                  id="wiz-prof-rccm"
                  type="text"
                  value={rccm}
                  onChange={(e) => setRccm(e.target.value)}
                  placeholder="RB/COT/..."
                  className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="wiz-prof-regime" className="block font-semibold text-ink">
                  Regime fiscal DGI
                </label>
                <select
                  id="wiz-prof-regime"
                  value={taxRegime}
                  onChange={(e) => setTaxRegime(e.target.value)}
                  className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="reel">Reel (TVA 18% / Exo)</option>
                  <option value="simplifie">Simplifie</option>
                  <option value="tps">TPS (Groupe E - exonere TVA)</option>
                  <option value="micro">Micro</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="wiz-prof-address" className="block font-semibold text-ink">
                  Adresse affichee sur les tickets / PDF
                </label>
                <input
                  id="wiz-prof-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Quartier, rue, lot..."
                  className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="wiz-prof-phone" className="block font-semibold text-ink">
                  Telephone
                </label>
                <input
                  id="wiz-prof-phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+229 ..."
                  className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            {/* Isolation comptable stricte multi-IFU (Q4 Option A / FR-013) */}
            <div className="rounded-lg border border-border bg-background-secondary p-3 space-y-1">
              {sameIfuAsWeb ? (
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncToWeb}
                    onChange={(e) => setSyncToWeb(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-primary"
                  />
                  <span>
                    <strong className="block text-ink">
                      Synchroniser aussi ces factures dans ma comptabilite web Ceilow (optionnel)
                    </strong>
                    <span className="text-[11px] text-muted">
                      Desactive par defaut. Cocher uniquement si ce point de vente doit alimenter votre grand livre SYSCOHADA Ceilow.
                    </span>
                  </span>
                </label>
              ) : (
                <p className="text-[11px] text-muted">
                  <strong className="text-ink">Isolation comptable automatique :</strong> comme cet IFU est distinct de votre dossier comptable Ceilow, ses factures resteront strictement separees dans l&apos;historique API et ne pollueront jamais votre comptabilite.
                </p>
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                Annuler
              </Button>
              <Button
                type="button"
                onClick={handleStep1Next}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 font-semibold text-xs"
              >
                Continuer vers e-MECeF
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* ETAPE 2 : CONNEXION e-MECeF DGI */}
        {step === 2 && (
          <div className="space-y-4 text-xs">
            <div className="rounded-lg border border-border bg-background-secondary p-3">
              <p className="font-semibold text-ink">
                Source du jeton e-MECeF DGI pour IFU <code className="font-mono">{effectiveIfu}</code>
              </p>
              <p className="text-[11px] text-muted mt-0.5">
                L&apos;espace API est independant de Ceilow web : le jeton utilise pour ce profil reste protege meme si vous modifiez vos reglages web plus tard.
              </p>
            </div>

            <div className="space-y-2">
              {profileType === "branch" && selectedParent && (
                <button
                  type="button"
                  onClick={() => {
                    setTokenSource("inherited_from_parent");
                    setDgiError(null);
                  }}
                  className={cn(
                    "w-full min-h-[44px] rounded-lg border p-3 text-left transition-colors cursor-pointer",
                    tokenSource === "inherited_from_parent"
                      ? "border-primary bg-primary/10 text-ink"
                      : "border-border bg-background text-muted hover:text-ink"
                  )}
                >
                  <span className="block font-semibold text-ink">
                    Reutiliser le jeton e-MECeF de {selectedParent.name} (NIM : {selectedParent.mecef_nim || "Verifie"})
                  </span>
                  <span className="block text-[11px] text-muted mt-0.5">
                    Recommande si vos filiales partagent la meme machine virtuelle SyGMEF sous le meme IFU.
                  </span>
                </button>
              )}

              {canImportWeb && (
                <button
                  type="button"
                  onClick={() => {
                    setTokenSource("copied_from_web");
                    setDgiError(null);
                  }}
                  className={cn(
                    "w-full min-h-[44px] rounded-lg border p-3 text-left transition-colors cursor-pointer",
                    tokenSource === "copied_from_web"
                      ? "border-primary bg-primary/10 text-ink"
                      : "border-border bg-background text-muted hover:text-ink"
                  )}
                >
                  <span className="block font-semibold text-ink">
                    Reprendre en 1 clic le jeton verifie de Ceilow web (NIM : {webCompanyMecef?.mecef_nim || "Verifie"})
                  </span>
                  <span className="block text-[11px] text-muted mt-0.5">
                    Copie autonome dans l&apos;espace API : aucune ressaisie manuelle requise.
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setTokenSource("dedicated");
                  setDgiError(null);
                }}
                className={cn(
                  "w-full min-h-[44px] rounded-lg border p-3 text-left transition-colors cursor-pointer",
                  tokenSource === "dedicated"
                    ? "border-primary bg-primary/10 text-ink"
                    : "border-border bg-background text-muted hover:text-ink"
                )}
              >
                <span className="block font-semibold text-ink">
                  Coller un jeton e-MECeF DGI dedie a cet etablissement ou cette caisse
                </span>
                <span className="block text-[11px] text-muted mt-0.5">
                  Indispensable pour un IFU tiers ou un second NIM SyGMEF.
                </span>
              </button>
            </div>

            {tokenSource === "dedicated" && (
              <div className="rounded-lg border border-border bg-background p-4 space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="wiz-mecef-mode" className="block font-semibold text-ink">
                    Environnement DGI du jeton
                  </label>
                  <select
                    id="wiz-mecef-mode"
                    value={mecefMode}
                    onChange={(e) => {
                      setMecefMode(e.target.value as "production" | "sandbox");
                      setVerifiedNim(null);
                    }}
                    className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="production">Production officielle (sygmef.impots.bj)</option>
                    <option value="sandbox">Test DGI (developper.impots.bj)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="wiz-mecef-token" className="block font-semibold text-ink">
                    Jeton API e-MECeF (Bearer JWT DGI) *
                  </label>
                  <textarea
                    id="wiz-mecef-token"
                    rows={3}
                    value={mecefToken}
                    onChange={(e) => {
                      setMecefToken(e.target.value);
                      setVerifiedNim(null);
                      setDgiError(null);
                    }}
                    placeholder="Collez ici le jeton recupere sur votre espace SyGMEF DGI..."
                    className="w-full rounded border border-border bg-background p-3 text-xs font-mono text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={testingDgi}
                    onClick={handleTestDedicatedToken}
                    className="min-h-[44px] border-border bg-background-secondary text-ink font-semibold text-xs"
                  >
                    {testingDgi ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    )}
                    Tester la connexion &amp; verifier l&apos;IFU
                  </Button>

                  {verifiedNim && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-success/15 px-3 py-1 text-[11px] font-semibold text-success-deep dark:text-success">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Compatible IFU {effectiveIfu} (NIM : {verifiedNim})
                    </span>
                  )}
                </div>
              </div>
            )}

            {dgiError && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 space-y-2">
                <div className="flex items-start gap-2 text-destructive-deep dark:text-error font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{dgiError.message}</span>
                </div>
                {dgiError.remediation.length > 0 && (
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-ink">
                    {dgiError.remediation.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ol>
                )}
              </div>
            )}

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Retour
              </Button>
              <Button
                type="button"
                disabled={creating || (tokenSource === "dedicated" && !verifiedNim)}
                onClick={handleCreateAndProceed}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 font-semibold text-xs"
              >
                {creating && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
                Valider et passer a l&apos;etape 3
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* ETAPE 3 : ACTIVATION / PREUVE DE PAIEMENT */}
        {step === 3 && createdProfile && (
          <div className="space-y-4 text-xs">
            {createdProfile.billing_status === "trialing" ? (
              <div className="rounded-lg border border-success/40 bg-success/10 p-4 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-success-deep dark:text-success">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Profil actif immediatement (fenetre d&apos;essai de 7 jours)</span>
                </div>
                <p className="text-ink">
                  <strong>{createdProfile.branch_name || createdProfile.name}</strong> (IFU{" "}
                  <code className="font-mono">{createdProfile.ifu}</code>, NIM{" "}
                  <code className="font-mono">{createdProfile.mecef_nim || "Verifie"}</code>) est pret a recevoir une cle API Production.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-lg border border-warning/40 bg-warning/10 p-3.5 text-ink space-y-1">
                  <p className="font-semibold">
                    Derniere etape : deposez votre capture de paiement pour activer cette entite
                  </p>
                  <p className="text-[11px] text-muted">
                    Chaque nouvel etablissement ou filiale hors fenetre d&apos;essai initial dispose de son propre forfait ({trialContext?.monthly_fee_xof?.toLocaleString("fr-FR") || "13 000"} FCFA/mois). Des l&apos;envoi de la preuve, l&apos;acces s&apos;ouvre immediatement sous verification Super-Admin.
                  </p>
                </div>

                <ApiPaymentProofForm
                  fiscalProfileId={createdProfile.id}
                  targetLabel={
                    createdProfile.branch_name
                      ? `${createdProfile.name} - ${createdProfile.branch_name}`
                      : createdProfile.name
                  }
                  monthlyFeeXof={createdProfile.monthly_fee_xof}
                  annualFeeXof={createdProfile.annual_fee_xof}
                  defaultFrequency={
                    createdProfile.billing_frequency === "yearly" ? "yearly" : "monthly"
                  }
                  instructions={paymentInstructions}
                  proofs={paymentProofs}
                  onSubmitted={() => {
                    onCompleted(createdProfile);
                    onOpenChange(false);
                  }}
                />
              </div>
            )}

            <DialogFooter className="gap-2">
              <Button
                type="button"
                onClick={() => onOpenChange(false)}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 font-semibold text-xs"
              >
                <KeyRound className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Terminer et gerer mes cles
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
