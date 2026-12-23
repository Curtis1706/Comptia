"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetcher } from "@/lib/fetcher";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiAccessRequestDialog } from "@/components/features/api/ApiAccessRequestDialog";
import {
  ApiPaymentProofForm,
  type PaymentInstructionsView,
  type PaymentProofItem,
} from "@/components/features/api/ApiPaymentProofForm";
import { ApiUsageMeter } from "@/components/features/api/ApiUsageMeter";
import { ApiProfilesManager } from "@/components/features/api/ApiProfilesManager";
import { ApiInvoicesHistoryPanel } from "@/components/features/api/ApiInvoicesHistoryPanel";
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
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FlaskConical,
  KeyRound,
  Loader2,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ApiAccessPayload {
  sandbox: {
    available: boolean;
    blocked: boolean;
    daily_limit: number;
    used_today: number;
    active_keys_count: number;
  };
  production: {
    access_status: "none" | "pending" | "approved" | "rejected" | "revoked";
    billing_status:
      | "not_started"
      | "trialing"
      | "active"
      | "grace"
      | "suspended"
      | "payment_review";
    decision_reason: string | null;
    trial_ends_at: string | null;
    grace_ends_at: string | null;
    current_period_end: string | null;
    days_remaining: number | null;
    active_keys_count: number;
    prerequisites: {
      ifu_valid: boolean;
      mecef_verified: boolean;
    };
  };
  contract: {
    billing_mode: "direct" | "partner";
    billing_frequency: "monthly" | "yearly";
    monthly_fee_xof: number;
    annual_fee_xof: number;
    included_monthly_invoices: number;
    overage_unit_fee_xof: number;
  };
  usage_current_month: {
    billing_month: string;
    certified_invoices: number;
    included_quota: number;
    overage_invoices: number;
    estimated_total_due_xof: number;
  };
  pending_request: {
    id: string;
    use_case: string;
    estimated_monthly_volume: number;
    created_at: string;
  } | null;
  payment_instructions: PaymentInstructionsView;
  payment_proofs: PaymentProofItem[];
}

interface ApiAccessPanelProps {
  section?: "overview" | "profiles" | "invoices";
  onOpenTechnicalTools?: () => void;
  onGoToKeys?: () => void;
  onGoToTester?: () => void;
  onCreateKeyForProfile?: (profileId: string) => void;
}

function formatXof(value: number): string {
  return (
    new Intl.NumberFormat("fr-FR")
      .format(Math.round(value))
      .replace(/[\u202F\u00A0\s]/g, " ") + " FCFA"
  );
}

function formatDateFr(iso: string | null): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));
}

export function ApiAccessPanel({
  section = "overview",
  onOpenTechnicalTools,
  onGoToKeys,
  onGoToTester,
  onCreateKeyForProfile,
}: ApiAccessPanelProps) {
  const queryClient = useQueryClient();
  const [requestOpen, setRequestOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleGoToKeys = onGoToKeys ?? onOpenTechnicalTools ?? (() => {});

  const {
    data: payload,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<ApiAccessPayload>({
    queryKey: ["settings-api-access"],
    queryFn: () => fetcher<ApiAccessPayload>("/api/settings/api-access"),
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["settings-api-access"] });
    queryClient.invalidateQueries({ queryKey: ["settings-api-keys"] });
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (isError || !payload) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 font-sans">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-ink">
            Impossible de charger l&apos;etat de votre acces API
          </p>
          <p className="text-xs text-muted">
            {error instanceof Error
              ? error.message
              : "Une erreur reseau est survenue lors du chargement."}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => void refetch()}
          className="min-h-[44px] border-border bg-background text-ink text-xs font-semibold shrink-0"
        >
          Reessayer
        </Button>
      </div>
    );
  }

  const { sandbox, production, contract, usage_current_month, pending_request } = payload;
  const isApproved = production.access_status === "approved";

  const handleResetSandbox = async () => {
    setResetting(true);
    try {
      const resp = await fetch("/api/settings/sandbox/reset", {
        method: "POST",
        credentials: "include",
      });
      const result = await resp.json().catch(() => null);
      if (resp.ok && result?.success) {
        toast.success("Sandbox reinitialise avec succes (Production intacte).");
        refreshAll();
        queryClient.invalidateQueries({ queryKey: ["settings-api-invoices"] });
      } else {
        toast.error(result?.error || "Echec de la reinitialisation Sandbox.");
      }
    } catch {
      toast.error("Erreur reseau lors de la reinitialisation Sandbox.");
    } finally {
      setResetting(false);
      setResetOpen(false);
    }
  };

  if (section === "profiles") {
    if (!isApproved) return null;
    return (
      <ApiProfilesManager
        isApproved={isApproved}
        paymentInstructions={payload.payment_instructions}
        paymentProofs={payload.payment_proofs}
        onCreateKeyForProfile={onCreateKeyForProfile}
      />
    );
  }

  if (section === "invoices") {
    return <ApiInvoicesHistoryPanel isApproved={isApproved} />;
  }

  const step1Done = isApproved;
  const step2Done =
    isApproved &&
    (production.billing_status === "trialing" ||
      production.billing_status === "active" ||
      production.billing_status === "grace" ||
      production.billing_status === "payment_review");
  const step3Done = isApproved && production.billing_status === "active";

  return (
    <div className="space-y-6 font-sans tabular-nums">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* BLOC 1 : MODE TEST (SANDBOX) */}
        <section className="xl:col-span-5 rounded-xl border border-border bg-background-secondary p-5 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-ink shrink-0" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-ink">Mode Test (Sandbox)</h3>
                  <p className="text-[11px] text-muted">
                    Pour brancher et verifier votre caisse sans envoyer de vraies factures DGI
                  </p>
                </div>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                  sandbox.blocked
                    ? "border-destructive/40 bg-destructive/15 text-destructive-deep dark:text-error"
                    : "border-success/40 bg-success/15 text-success-deep dark:text-success"
                )}
              >
                {sandbox.blocked ? "Bloque" : "Pret gratuitement"}
              </span>
            </div>

            <p className="text-xs text-ink leading-relaxed">
              Aucune autorisation prealable n&apos;est requise. Creez une cle de test (
              <code className="font-mono text-[11px]">clw_test_...</code>) pour faire vos essais en conditions reelles dans un espace completement separe de votre comptabilite.
            </p>

            <div className="rounded-lg border border-border bg-background p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted">Factures de test aujourd&apos;hui</span>
                <span className="font-semibold text-ink">
                  {sandbox.used_today} / {sandbox.daily_limit}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Cles de test actives</span>
                <span className="font-semibold text-ink">{sandbox.active_keys_count}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Tarif</span>
                <span className="font-semibold text-success-deep dark:text-success">
                  0 FCFA, sans limite de duree
                </span>
              </div>
            </div>

            {sandbox.blocked && (
              <div className="rounded border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive-deep dark:text-error">
                Votre acces Sandbox a ete temporairement suspendu suite a un usage anormal. Contactez le support Ceilow pour le debloquer.
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {onGoToTester && (
              <Button
                type="button"
                disabled={sandbox.blocked}
                onClick={onGoToTester}
                className="min-h-[44px] w-full bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
              >
                <Sparkles className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Simuler un ticket
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={sandbox.blocked}
              onClick={handleGoToKeys}
              className="min-h-[44px] w-full border-border bg-background text-ink hover:bg-background-secondary text-xs font-semibold"
            >
              <KeyRound className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Gerer mes cles
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={sandbox.blocked || resetting}
              onClick={() => setResetOpen(true)}
              title="Vider les factures et compteurs Sandbox sans toucher aux donnees reelles"
              className={cn(
                "min-h-[44px] w-full border-border bg-background text-muted hover:text-ink hover:bg-background-secondary text-xs",
                onGoToTester && "sm:col-span-2"
              )}
            >
              {resetting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="ml-1.5">Reinitialiser le Sandbox</span>
            </Button>
          </div>
        </section>

        {/* BLOC 2 : MODE REEL (PRODUCTION) EN 3 ETAPES SIMPLES */}
        <section className="xl:col-span-7 rounded-xl border border-border bg-background-secondary p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              {isApproved ? (
                <ShieldCheck className="h-5 w-5 text-success-deep dark:text-success shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="h-5 w-5 text-ink shrink-0" aria-hidden="true" />
              )}
              <div>
                <h3 className="text-sm font-semibold text-ink">Mode Reel (Production)</h3>
                <p className="text-[11px] text-muted">
                  Pour emettre de vraies factures normalisees DGI depuis votre logiciel externe
                </p>
              </div>
            </div>
            <ProductionStatusPill
              accessStatus={production.access_status}
              billingStatus={production.billing_status}
            />
          </div>

          {/* 3 etapes claires (inspire Step Card 21st.dev, tokens Ceilow) */}
          <ol className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
            <li
              className={cn(
                "rounded-lg border p-3 space-y-1",
                step1Done
                  ? "border-success/40 bg-background"
                  : "border-primary/50 bg-background"
              )}
            >
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/25 text-[11px] font-bold text-ink">
                  1
                </span>
                Autorisation Ceilow
              </span>
              <p className="text-[11px] text-muted">
                {isApproved
                  ? "Votre acces Production est autorise."
                  : production.access_status === "pending"
                  ? "Demande en cours d'examen par notre equipe."
                  : "Envoyez une courte demande d'ouverture."}
              </p>
            </li>

            <li className="rounded-lg border border-border bg-background p-3 space-y-1">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <span
                  className={cn(
                    "inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold",
                    step2Done ? "bg-success/25 text-success-deep dark:text-success" : "bg-background-secondary text-muted"
                  )}
                >
                  2
                </span>
                Essai 7 jours &amp; cle
              </span>
              <p className="text-[11px] text-muted">
                L&apos;essai gratuit de 7 jours commence a la creation de votre premiere cle reelle.
              </p>
            </li>

            <li className="rounded-lg border border-border bg-background p-3 space-y-1">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <span
                  className={cn(
                    "inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold",
                    step3Done ? "bg-success/25 text-success-deep dark:text-success" : "bg-background-secondary text-muted"
                  )}
                >
                  3
                </span>
                Reglement &amp; suivi
              </span>
              <p className="text-[11px] text-muted">
                Choisissez mensuel ou annuel puis deposez votre capture de paiement.
              </p>
            </li>
          </ol>

          {/* Tarification transparente */}
          <div className="rounded-lg border border-border bg-background p-3.5 text-xs space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">Conditions applicables a votre dossier</span>
              <span className="text-muted">Independant de l&apos;abonnement comptable Ceilow</span>
            </div>
            {!isApproved && (
              <p className="text-[11px] text-muted">
                Les conditions tarifaires adaptees a votre activite sont definies par l&apos;equipe Ceilow lors de l&apos;examen de votre demande.
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1.5">
              <div>
                <span className="block text-[11px] text-muted">Mensuel / Annuel</span>
                <span className="font-semibold text-ink">
                  {isApproved
                    ? `${formatXof(contract.monthly_fee_xof)} ou ${formatXof(contract.annual_fee_xof)}`
                    : "A definir par l'equipe Ceilow"}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-muted">Inclus chaque mois</span>
                <span className="font-semibold text-ink">
                  {isApproved
                    ? `${contract.included_monthly_invoices.toLocaleString("fr-FR")} factures certifiees`
                    : "A definir par l'equipe Ceilow"}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-muted">Au-dela (sans coupure)</span>
                <span className="font-semibold text-ink">
                  {isApproved
                    ? `${formatXof(contract.overage_unit_fee_xof)} / facture`
                    : "A definir par l'equipe Ceilow"}
                </span>
              </div>
            </div>
          </div>

          {/* Etats specifiques Production */}
          {production.access_status === "none" && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-border bg-background p-4">
              <p className="text-xs text-muted">
                Pret a facturer en reel depuis votre caisse ou ERP ? Demandez l&apos;ouverture en quelques clics.
              </p>
              <Button
                type="button"
                onClick={() => setRequestOpen(true)}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold shrink-0"
              >
                Demander l&apos;acces Production
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          )}

          {production.access_status === "pending" && (
            <div className="rounded-lg border border-warning/40 bg-warning/10 p-4 flex items-start gap-3 text-xs text-ink">
              <Clock className="h-4 w-4 text-warning-deep dark:text-warning shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">Demande en cours de verification</p>
                <p className="text-muted">
                  Demande deposee le {formatDateFr(pending_request?.created_at ?? null) || "recemment"}
                  {pending_request
                    ? ` (${pending_request.estimated_monthly_volume.toLocaleString("fr-FR")} factures/mois estimees)`
                    : ""}
                  . Vous pouvez continuer vos tests en Sandbox librement pendant ce temps.
                </p>
              </div>
            </div>
          )}

          {(production.access_status === "rejected" || production.access_status === "revoked") && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 space-y-3 text-xs text-ink">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-4 w-4 text-destructive-deep dark:text-error shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    {production.access_status === "rejected"
                      ? "Demande d'acces Production refusee"
                      : "Acces Production revoque"}
                  </p>
                  {production.decision_reason && (
                    <p className="text-muted">Motif : {production.decision_reason}</p>
                  )}
                </div>
              </div>
              <Button
                type="button"
                onClick={() => setRequestOpen(true)}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
              >
                Deposer une nouvelle demande
              </Button>
            </div>
          )}

          {isApproved && (
            <div className="space-y-3">
              {/* Alertes de cycle de vie essai / grace / suspension / paiement a verifier */}
              {production.billing_status === "trialing" && (
                <div className="rounded-lg border border-primary/50 bg-primary/10 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-ink">
                  <span>
                    <strong>Essai gratuit en cours</strong> : valable jusqu&apos;au{" "}
                    {formatDateFr(production.trial_ends_at) || "bientot"}
                    {production.days_remaining !== null
                      ? ` (${production.days_remaining} jour(s) restant(s))`
                      : ""}
                    .
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onOpenTechnicalTools}
                    className="min-h-[44px] border-border bg-background text-ink text-xs font-semibold shrink-0"
                  >
                    Gerer mes cles Production
                  </Button>
                </div>
              )}

              {production.billing_status === "not_started" && (
                <div className="rounded-lg border border-border bg-background p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-ink">
                  <span>
                    Acces autorise. Verifiez votre IFU (13 chiffres) et votre jeton e-MECeF, puis creez votre premiere cle Production pour lancer les 7 jours gratuits.
                  </span>
                  <Button
                    type="button"
                    onClick={handleGoToKeys}
                    className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold shrink-0"
                  >
                    Creer ma cle Production
                  </Button>
                </div>
              )}

              {production.billing_status === "payment_review" && (
                <div className="rounded-lg border border-warning/40 bg-warning/10 p-3.5 text-xs text-ink flex items-start gap-2.5">
                  <Clock className="h-4 w-4 text-warning-deep dark:text-warning shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Paiement a verifier</strong> : votre cle Production est utilisable des maintenant. Pensez a soumettre votre justificatif ci-dessous pour maintenir cet acces ouvert.
                  </span>
                </div>
              )}

              {production.billing_status === "grace" && (
                <div className="rounded-lg border border-warning/40 bg-warning/10 p-3.5 text-xs text-ink flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 text-warning-deep dark:text-warning shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Delai de grace actif</strong> : votre API continue de fonctionner jusqu&apos;au{" "}
                    {formatDateFr(production.grace_ends_at) || "terme des 3 jours"}. Deposez votre preuve de paiement ci-dessous pour eviter la suspension.
                  </span>
                </div>
              )}

              {production.billing_status === "suspended" && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive-deep dark:text-error flex items-start gap-2.5">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Acces Production suspendu</strong> : les nouvelles certifications via API sont bloquees jusqu&apos;a validation d&apos;un reglement. Vos factures deja certifiees restent consultables.
                  </span>
                </div>
              )}

              {production.billing_status === "active" && (
                <div className="rounded-lg border border-success/40 bg-success/10 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-ink">
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-success-deep dark:text-success shrink-0" aria-hidden="true" />
                    <span>
                      <strong>Abonnement actif</strong>
                      {production.current_period_end
                        ? ` jusqu'au ${formatDateFr(production.current_period_end)}`
                        : " (exoneration active)"}
                      .
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleGoToKeys}
                    className="min-h-[44px] border-border bg-background text-ink text-xs font-semibold shrink-0"
                  >
                    Voir mes cles Production ({production.active_keys_count})
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Consommation mensuelle et depot de preuve une fois approuve */}
      {isApproved && (
        <div className="space-y-6">
          <ApiUsageMeter
            certifiedInvoices={usage_current_month.certified_invoices}
            includedQuota={usage_current_month.included_quota}
            overageInvoices={usage_current_month.overage_invoices}
            overageUnitFeeXof={contract.overage_unit_fee_xof}
            estimatedTotalDueXof={usage_current_month.estimated_total_due_xof}
            billingMonth={usage_current_month.billing_month}
          />

          {(contract.monthly_fee_xof > 0 || contract.annual_fee_xof > 0) && (
            <ApiPaymentProofForm
              monthlyFeeXof={contract.monthly_fee_xof}
              annualFeeXof={contract.annual_fee_xof}
              defaultFrequency={contract.billing_frequency}
              instructions={payload.payment_instructions}
              proofs={payload.payment_proofs}
              onSubmitted={refreshAll}
            />
          )}
        </div>
      )}

      <ApiAccessRequestDialog
        open={requestOpen}
        onOpenChange={setRequestOpen}
        onSubmitted={refreshAll}
      />

      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent className="bg-background border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-ink">
              Reinitialiser l&apos;espace Sandbox ?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted">
              Toutes les factures simulees et ecritures de test du Sandbox seront supprimees pour repartir de zero. Votre comptabilite reelle et vos cles Production ne sont jamais modifiees.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px] border-border text-ink text-xs">
              Annuler
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={resetting}
              onClick={(e) => {
                e.preventDefault();
                void handleResetSandbox();
              }}
              className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
            >
              {resetting ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Suppression...
                </>
              ) : (
                "Vider le Sandbox"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ProductionStatusPill({
  accessStatus,
  billingStatus,
}: {
  accessStatus: ApiAccessPayload["production"]["access_status"];
  billingStatus: ApiAccessPayload["production"]["billing_status"];
}) {
  if (accessStatus === "none") {
    return (
      <span className="shrink-0 rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-semibold text-muted">
        Verrouille
      </span>
    );
  }
  if (accessStatus === "pending") {
    return (
      <span className="shrink-0 rounded-full border border-warning/40 bg-warning/15 px-2.5 py-0.5 text-[11px] font-semibold text-warning-deep dark:text-warning">
        En attente
      </span>
    );
  }
  if (accessStatus === "rejected") {
    return (
      <span className="shrink-0 rounded-full border border-destructive/40 bg-destructive/15 px-2.5 py-0.5 text-[11px] font-semibold text-destructive-deep dark:text-error">
        Refusee
      </span>
    );
  }
  if (accessStatus === "revoked") {
    return (
      <span className="shrink-0 rounded-full border border-destructive/40 bg-destructive/15 px-2.5 py-0.5 text-[11px] font-semibold text-destructive-deep dark:text-error">
        Revoquee
      </span>
    );
  }

  const labelByBilling: Record<ApiAccessPayload["production"]["billing_status"], { label: string; tone: string }> = {
    not_started: {
      label: "Autorise (pret)",
      tone: "border-primary/50 bg-primary/15 text-ink",
    },
    trialing: {
      label: "Essai gratuit 7j",
      tone: "border-primary/50 bg-primary/15 text-ink",
    },
    active: {
      label: "Actif",
      tone: "border-success/40 bg-success/15 text-success-deep dark:text-success",
    },
    grace: {
      label: "Delai de grace",
      tone: "border-warning/40 bg-warning/15 text-warning-deep dark:text-warning",
    },
    payment_review: {
      label: "Paiement a verifier",
      tone: "border-warning/40 bg-warning/15 text-warning-deep dark:text-warning",
    },
    suspended: {
      label: "Suspendu",
      tone: "border-destructive/40 bg-destructive/15 text-destructive-deep dark:text-error",
    },
  };

  const cfg = labelByBilling[billingStatus];
  return (
    <span className={cn("shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", cfg.tone)}>
      {cfg.label}
    </span>
  );
}
