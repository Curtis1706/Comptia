"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetcher } from "@/lib/fetcher";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ApiProfileWizardModal } from "@/components/features/api/ApiProfileWizardModal";
import {
  ApiPaymentProofForm,
  type PaymentInstructionsView,
  type PaymentProofItem,
} from "@/components/features/api/ApiPaymentProofForm";
import type { SerializedApiFiscalProfile } from "@/lib/services/api-fiscal-profile.service";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  GitBranch,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface ProfilesApiPayload {
  profiles: SerializedApiFiscalProfile[];
  web_company_mecef: any;
  trial_context: any;
}

interface ApiProfilesManagerProps {
  isApproved: boolean;
  paymentInstructions: PaymentInstructionsView;
  paymentProofs: PaymentProofItem[];
  onCreateKeyForProfile?: (profileId: string) => void;
}

const TOKEN_SOURCE_LABELS: Record<string, string> = {
  dedicated: "Jeton dedie API",
  copied_from_web: "Copie depuis Ceilow Web",
  inherited_from_parent: "Herite de l'etablissement",
};

const BILLING_PILLS: Record<string, { label: string; cls: string }> = {
  trialing: { label: "Essai 7j", cls: "border-primary/50 bg-primary/15 text-ink" },
  active: { label: "Actif", cls: "border-success/40 bg-success/15 text-success-deep dark:text-success" },
  payment_review: { label: "Preuve en verif.", cls: "border-warning/40 bg-warning/15 text-warning-deep dark:text-warning" },
  grace: { label: "Delai grace", cls: "border-warning/40 bg-warning/15 text-warning-deep dark:text-warning" },
  suspended: { label: "Suspendu", cls: "border-destructive/40 bg-destructive/15 text-destructive-deep dark:text-error" },
  not_started: { label: "Preuve requise", cls: "border-warning/40 bg-warning/15 text-warning-deep dark:text-warning" },
};

export function ApiProfilesManager({
  isApproved,
  paymentInstructions,
  paymentProofs,
  onCreateKeyForProfile,
}: ApiProfilesManagerProps) {
  const queryClient = useQueryClient();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardParent, setWizardParent] = useState<SerializedApiFiscalProfile | null>(null);
  const [payTarget, setPayTarget] = useState<SerializedApiFiscalProfile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SerializedApiFiscalProfile | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery<ProfilesApiPayload>({
    queryKey: ["settings-api-profiles"],
    queryFn: () => fetcher<ProfilesApiPayload>("/api/settings/api-profiles"),
    enabled: isApproved,
  });

  const refreshProfiles = () => {
    queryClient.invalidateQueries({ queryKey: ["settings-api-profiles"] });
    queryClient.invalidateQueries({ queryKey: ["settings-api-keys"] });
    queryClient.invalidateQueries({ queryKey: ["settings-api-access"] });
  };

  if (!isApproved) return null;

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 flex items-center justify-between gap-3 text-xs">
        <span className="text-ink">Impossible de charger vos etablissements et filiales API.</span>
        <Button type="button" variant="outline" onClick={() => void refetch()} className="min-h-[44px] border-border">
          Reessayer
        </Button>
      </div>
    );
  }

  const establishments = data.profiles.filter((p) => p.profile_type === "establishment");

  const handleTestDgi = async (profile: SerializedApiFiscalProfile) => {
    setBusyId(`test:${profile.id}`);
    try {
      const resp = await fetch(`/api/settings/api-profiles/${profile.id}/mecef/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      });
      const res = await resp.json().catch(() => null);
      if (resp.ok && res?.success) {
        toast.success(res.message || "Connexion e-MECeF DGI validee.");
        refreshProfiles();
      } else {
        toast.error(res?.error || "Echec du test e-MECeF DGI.");
      }
    } catch {
      toast.error("Erreur reseau lors du test e-MECeF.");
    } finally {
      setBusyId(null);
    }
  };

  const handleImportWeb = async (profile: SerializedApiFiscalProfile) => {
    setBusyId(`import:${profile.id}`);
    try {
      const resp = await fetch(`/api/settings/api-profiles/${profile.id}/mecef/import-web`, {
        method: "POST",
        credentials: "include",
      });
      const res = await resp.json().catch(() => null);
      if (resp.ok && res?.success) {
        toast.success(res.message || "Jeton web copie avec succes.");
        refreshProfiles();
      } else {
        toast.error(res?.error || "Impossible d'importer le jeton web.");
      }
    } catch {
      toast.error("Erreur reseau lors de l'import.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(`del:${deleteTarget.id}`);
    try {
      const resp = await fetch(`/api/settings/api-profiles/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const res = await resp.json().catch(() => null);
      if (resp.ok && res?.success) {
        toast.success("Profil fiscal supprime.");
        refreshProfiles();
      } else {
        toast.error(res?.error || "Suppression impossible.");
      }
    } catch {
      toast.error("Erreur reseau lors de la suppression.");
    } finally {
      setBusyId(null);
      setDeleteTarget(null);
    }
  };

  return (
    <section className="rounded-xl border border-border bg-background-secondary p-5 space-y-4 font-sans tabular-nums">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
            <Building2 className="h-4 w-4 text-ink shrink-0" aria-hidden="true" />
            Etablissements fiscaux (Multi-IFU) &amp; Filiales API
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Chaque etablissement (IFU propre) ou filiale (meme IFU) possede son identite, son jeton e-MECeF verifie et son suivi independant. Ajouter plusieurs cles sur une meme filiale est gratuit.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            setWizardParent(null);
            setWizardOpen(true);
          }}
          className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold shrink-0"
        >
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Ajouter un etablissement
        </Button>
      </div>

      {data.profiles.length === 0 ? (
        <div className="rounded-lg border border-border bg-background p-6 text-center space-y-2.5 text-xs">
          <Store className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="font-semibold text-ink">Aucun etablissement ou filiale API configure</p>
          <p className="text-muted max-w-lg mx-auto">
            Ajoutez votre premier etablissement (ou pre-remplissez avec votre entreprise Ceilow) pour emettre des factures Production et gerer vos filiales.
          </p>
          <div className="pt-1">
            <Button
              type="button"
              onClick={() => {
                setWizardParent(null);
                setWizardOpen(true);
              }}
              className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
            >
              Configurer mon premier etablissement
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {data.profiles.map((prof) => {
            const billPill = prof.is_revoked
              ? { label: "Revoque", cls: "border-destructive/40 bg-destructive/15 text-destructive-deep dark:text-error" }
              : BILLING_PILLS[prof.effective_billing_status] || BILLING_PILLS.not_started;
            const needsPayment =
              !prof.is_revoked &&
              (prof.effective_billing_status === "not_started" ||
                prof.effective_billing_status === "grace" ||
                prof.effective_billing_status === "suspended");

            return (
              <div
                key={prof.id}
                className="rounded-lg border border-border bg-background p-4 space-y-3 text-xs flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5">
                        {prof.profile_type === "branch" ? (
                          <GitBranch className="h-3.5 w-3.5 text-muted shrink-0" aria-hidden="true" />
                        ) : (
                          <Building2 className="h-3.5 w-3.5 text-ink shrink-0" aria-hidden="true" />
                        )}
                        <p className="font-semibold text-ink truncate">
                          {prof.branch_name || prof.name}
                        </p>
                      </div>
                      {prof.branch_name && (
                        <p className="text-[11px] text-muted truncate">{prof.name}</p>
                      )}
                      <p className="font-mono text-[11px] text-muted">IFU : {prof.ifu}</p>
                    </div>
                    <span className={cn("shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", billPill.cls)}>
                      {billPill.label}
                    </span>
                  </div>

                  {prof.is_revoked && prof.revoked_reason && (
                    <div className="rounded border border-destructive/40 bg-destructive/10 p-2.5 text-[11px] text-destructive-deep dark:text-error flex items-start gap-2">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>Revoque : {prof.revoked_reason}</span>
                    </div>
                  )}

                  <div className="rounded border border-border bg-background-secondary p-2.5 space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted">Source jeton</span>
                      <span className="font-medium text-ink">
                        {TOKEN_SOURCE_LABELS[prof.mecef_token_source] || prof.mecef_token_source}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted">NIM DGI actif ({prof.mecef_mode})</span>
                      <span className="font-mono font-semibold text-ink inline-flex items-center gap-1">
                        {prof.mecef_verified ? (
                          <CheckCircle2 className="h-3 w-3 text-success-deep dark:text-success" aria-hidden="true" />
                        ) : null}
                        {prof.mecef_nim || "Non detecte"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted">Factures ce mois / Cles</span>
                      <span className="font-semibold text-ink">
                        {prof.monthly_usage.certified_invoices} / {prof.monthly_usage.included_quota} · {prof.keys_count} cle(s)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busyId === `test:${prof.id}`}
                    onClick={() => handleTestDgi(prof)}
                    className="min-h-[44px] border-border bg-background text-ink text-xs"
                  >
                    {busyId === `test:${prof.id}` ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Tester DGI
                  </Button>

                  {prof.can_import_web_token && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busyId === `import:${prof.id}`}
                      onClick={() => handleImportWeb(prof)}
                      title="Copier le jeton verifie depuis Parametres > Certification e-MECeF"
                      className="min-h-[44px] border-border bg-background text-ink text-xs"
                    >
                      {busyId === `import:${prof.id}` ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Importer jeton web (1 clic)
                    </Button>
                  )}

                  {prof.profile_type === "establishment" && !prof.is_revoked && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setWizardParent(prof);
                        setWizardOpen(true);
                      }}
                      className="min-h-[44px] border-border bg-background text-ink text-xs"
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                      Ajouter filiale
                    </Button>
                  )}

                  {needsPayment && (
                    <Button
                      type="button"
                      onClick={() => setPayTarget(prof)}
                      className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
                    >
                      <CreditCard className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Payer / Activer
                    </Button>
                  )}

                  {!needsPayment && !prof.is_revoked && onCreateKeyForProfile && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => onCreateKeyForProfile(prof.id)}
                      className="min-h-[44px] border-border bg-background text-ink text-xs font-semibold"
                    >
                      <KeyRound className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Nouvelle cle
                    </Button>
                  )}

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(prof)}
                    aria-label={`Supprimer ${prof.branch_name || prof.name}`}
                    className="ml-auto min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded border border-border text-muted hover:text-destructive-deep cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ApiProfileWizardModal
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        initialParentProfile={wizardParent}
        establishments={establishments}
        webCompanyMecef={data.web_company_mecef}
        trialContext={data.trial_context}
        paymentInstructions={paymentInstructions}
        paymentProofs={paymentProofs}
        onCompleted={() => refreshProfiles()}
      />

      <Dialog open={Boolean(payTarget)} onOpenChange={(o) => !o && setPayTarget(null)}>
        <DialogContent className="bg-background border-border max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-ink text-sm">
              Justificatif de paiement pour {payTarget?.branch_name || payTarget?.name}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted">
              Activation immediate apres envoi de la preuve de paiement (verification Super-Admin a posteriori).
            </DialogDescription>
          </DialogHeader>
          {payTarget && (
            <ApiPaymentProofForm
              fiscalProfileId={payTarget.id}
              targetLabel={`${payTarget.branch_name || payTarget.name} (${payTarget.ifu})`}
              monthlyFeeXof={payTarget.monthly_fee_xof}
              annualFeeXof={payTarget.annual_fee_xof}
              defaultFrequency={payTarget.billing_frequency === "yearly" ? "yearly" : "monthly"}
              instructions={paymentInstructions}
              proofs={paymentProofs}
              onSubmitted={() => {
                refreshProfiles();
                setPayTarget(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="bg-background border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-ink">Supprimer ce profil API ?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted">
              Le profil <strong className="text-ink">{deleteTarget?.branch_name || deleteTarget?.name}</strong> sera supprime definitivement (uniquement s&apos;il n&apos;a aucune facture emise).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px] border-border text-ink">Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="min-h-[44px] bg-error text-error-foreground hover:bg-error/90"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
