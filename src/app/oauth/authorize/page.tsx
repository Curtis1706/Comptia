"use client";

import { Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { fetcher } from "@/lib/fetcher";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { ShieldCheck, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";

const SCOPE_LABELS: Record<string, string> = {
  "company:read": "Consulter les informations fiscales de l'entreprise (IFU, regime)",
  "company:mecef_test": "Tester l'etat de la connexion DGI e-MECeF",
  "third_parties:read": "Consulter la liste et le grand livre de vos clients/fournisseurs",
  "third_parties:write": "Creer et mettre a jour vos clients et fournisseurs",
  "invoices:read": "Consulter vos devis, factures, avoirs, paiements et PDF",
  "invoices:write": "Creer et modifier des brouillons de factures ou enregistrer des reglements",
  "invoices:validate": "Valider et certifier des factures aupres de la DGI e-MECeF",
  "accounts:read": "Consulter votre plan comptable SYSCOHADA",
  "accounts:write": "Ajouter des comptes dans votre plan comptable",
  "accounting:read": "Consulter vos ecritures comptables",
  "accounting:write": "Creer des ecritures comptables (dont journal OD)",
  "accounting:validate": "Valider ou extourner des ecritures comptables",
  "reporting:read": "Consulter la synthese TVA, le bilan et le compte de resultat",
  "webhooks:read": "Consulter la configuration des webhooks",
  "webhooks:write": "Configurer des endpoints webhook",
};

function OAuthConsentContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  const clientId = searchParams.get("client_id") || "";
  const redirectUri = searchParams.get("redirect_uri") || "";
  const scopeRaw = searchParams.get("scope") || "";
  const environment = (searchParams.get("environment") === "test" ? "test" : "live") as "test" | "live";
  const codeChallenge = searchParams.get("code_challenge") || undefined;
  const state = searchParams.get("state") || undefined;

  const { data: res, isLoading, error } = useQuery<any>({
    queryKey: ["oauth-authorize-preview", clientId, redirectUri],
    queryFn: () =>
      fetcher(
        `/api/settings/oauth/authorize?client_id=${encodeURIComponent(
          clientId
        )}&redirect_uri=${encodeURIComponent(redirectUri)}`
      ),
    enabled: Boolean(clientId),
  });

  const payload = res?.data ?? res;
  const app = payload?.app;
  const requestedScopes = (
    scopeRaw ? scopeRaw.split(/[\s,]+/).filter(Boolean) : app?.default_scopes || []
  ) as string[];

  const handleApprove = async () => {
    setSubmitting(true);
    try {
      const resp = await fetch("/api/settings/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          scopes: requestedScopes,
          environment,
          code_challenge: codeChallenge,
          state,
        }),
      });
      const result = await resp.json();
      if (resp.ok && result.success && result.data?.redirect_to) {
        toast.success("Autorisation accordee. Redirection vers le partenaire...");
        window.location.href = result.data.redirect_to;
      } else {
        toast.error(result.error || "Impossible d'accorder l'autorisation.");
      }
    } catch {
      toast.error("Erreur reseau lors de la validation du consentement.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeny = () => {
    if (redirectUri) {
      const url = new URL(redirectUri);
      url.searchParams.set("error", "access_denied");
      if (state) url.searchParams.set("state", state);
      window.location.href = url.toString();
      return;
    }
    router.push("/dashboard");
  };

  return (
    <main className="min-h-screen bg-background-secondary flex items-center justify-center p-4 font-sans tabular-nums">
      <div className="w-full max-w-lg rounded border border-border bg-background p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3 border-b border-border pb-4">
          <div className="h-10 w-10 rounded bg-primary/15 flex items-center justify-center text-ink shrink-0">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-ink">Autorisation d&apos;acces Partenaire SaaS</h1>
            <p className="text-xs text-muted">
              Consentement delegue OAuth 2.0 (reserve aux roles Dirigeant et Administrateur)
            </p>
          </div>
        </div>

        {!clientId || !redirectUri ? (
          <div className="rounded border border-error/40 bg-error/10 p-4 text-xs text-error-deep flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>Parametres OAuth incomplets : client_id et redirect_uri sont obligatoires.</span>
          </div>
        ) : isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : error || !app ? (
          <div className="rounded border border-error/40 bg-error/10 p-4 text-xs text-error-deep space-y-1">
            <p className="font-semibold">Demande d&apos;autorisation refusee</p>
            <p>
              {(error as any)?.message ||
                "Seul le Dirigeant (owner) ou l'Administrateur (admin) peut autoriser une application partenaire verifiee."}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded border border-border bg-background-secondary p-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-ink">{app.name}</span>
                <span
                  className={
                    app.is_verified
                      ? "px-2 py-0.5 rounded bg-success/15 text-success-deep border border-success/40 font-semibold uppercase text-[11px]"
                      : "px-2 py-0.5 rounded bg-warning/15 text-warning-deep border border-warning/40 font-semibold uppercase text-[11px]"
                  }
                >
                  {app.is_verified ? "Partenaire verifie" : "Non verifie"}
                </span>
              </div>
              <p className="text-muted">Editeur : {app.owner_email}</p>
              <p className="text-muted">
                Environnement cible :{" "}
                <strong className="text-ink uppercase">
                  {environment === "test" ? "Sandbox (Test)" : "Production (Live)"}
                </strong>
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-ink uppercase tracking-wide">
                Permissions demandees sur votre entreprise :
              </p>
              <ul className="space-y-2 rounded border border-border p-3 bg-background">
                {requestedScopes.map((sc) => (
                  <li key={sc} className="flex items-start gap-2 text-xs text-ink">
                    <CheckCircle2 className="h-4 w-4 text-success-deep shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="block font-medium">
                        {SCOPE_LABELS[sc] || `Acces ${sc}`}
                      </span>
                      <code className="text-[11px] font-mono text-muted">{sc}</code>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleDeny}
                disabled={submitting}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                Refuser l&apos;acces
              </Button>
              <Button
                type="button"
                onClick={handleApprove}
                disabled={submitting || requestedScopes.length === 0}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 font-semibold text-xs"
              >
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Autoriser l&apos;application
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

export default function OAuthAuthorizePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background-secondary p-8" />}>
      <OAuthConsentContent />
    </Suspense>
  );
}
