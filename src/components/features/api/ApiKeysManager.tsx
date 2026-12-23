"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SerializedApiFiscalProfile } from "@/lib/services/api-fiscal-profile.service";
import { fetcher } from "@/lib/fetcher";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { API_V1_PRESETS, API_V1_SCOPES, type ApiPreset, type ApiScope } from "@/lib/validators/api-v1";
import { toast } from "sonner";
import {
  KeyRound,
  Plus,
  Copy,
  Check,
  Eye,
  EyeOff,
  Trash2,
  ShieldAlert,
  Loader2,
  X,
  ExternalLink,
  Terminal,
} from "lucide-react";
import { cn } from "@/lib/utils";

const PRESET_LABELS: Record<ApiPreset, { title: string; desc: string }> = {
  pos: {
    title: "Caisse / Point de vente (POS)",
    desc: "Tiers, proformas, factures, normalisation e-MECeF et encaissements.",
  },
  erp_full: {
    title: "ERP Complet",
    desc: "Facturation e-MECeF, comptabilite SYSCOHADA, reporting et webhooks.",
  },
  invoicing_only: {
    title: "Facturation seule",
    desc: "Gestion clients, devis, factures, avoirs et PDF/QR e-MECeF.",
  },
  read_only: {
    title: "Lecture seule (BI / Export)",
    desc: "Consultation factures, ecritures, balance et etats financiers.",
  },
  custom: {
    title: "Permissions personnalisees",
    desc: "Selection manuelle fine des scopes autorises.",
  },
};

interface ApiKeysManagerProps {
  preselectedProfileId?: string | null;
  onConsumePreselectedProfile?: () => void;
}

export function ApiKeysManager({
  preselectedProfileId,
  onConsumePreselectedProfile,
}: ApiKeysManagerProps = {}) {
  const queryClient = useQueryClient();
  const [envTab, setEnvTab] = useState<"test" | "live">("test");
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [secretVisible, setSecretVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  const [name, setName] = useState("");
  const [fiscalProfileId, setFiscalProfileId] = useState<string>("");
  const [preset, setPreset] = useState<ApiPreset>("pos");
  const [customScopes, setCustomScopes] = useState<ApiScope[]>([...API_V1_PRESETS.pos]);
  const [ipAllowlistRaw, setIpAllowlistRaw] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  const [revokeTarget, setRevokeTarget] = useState<{ id: string; name: string; prefix: string } | null>(null);
  const [revoking, setRevoking] = useState(false);

  const { data: res, isLoading } = useQuery<any>({
    queryKey: ["settings-api-keys"],
    queryFn: () => fetcher("/api/settings/api-keys"),
  });

  const payload = res?.data ?? res;
  const allKeys = (payload?.keys || []) as any[];
  const access = payload?.access || {
    access_status: "none",
    effective_billing_status: "not_started",
    sandbox_blocked: false,
  };
  const productionApproved = access.access_status === "approved";
  const effectiveEnvTab: "test" | "live" = productionApproved ? envTab : "test";
  const keys = allKeys.filter((k) => k.environment === effectiveEnvTab);
  const prereq = payload?.live_prerequisites || { ifu_valid: false, mecef_verified: false };

  const { data: profilesPayload } = useQuery<{ profiles: SerializedApiFiscalProfile[] }>({
    queryKey: ["settings-api-profiles"],
    queryFn: () => fetcher<{ profiles: SerializedApiFiscalProfile[] }>("/api/settings/api-profiles"),
    enabled: productionApproved,
  });

  const allProfiles = profilesPayload?.profiles || [];
  const readyProfiles = allProfiles.filter(
    (p) =>
      !p.revoked_at &&
      p.is_active &&
      Boolean(p.mecef_verified_at) &&
      p.billing_status !== "not_started" &&
      p.effective_billing_status !== "suspended"
  );
  const mainCompanyReady =
    Boolean(prereq.ifu_valid) &&
    Boolean(prereq.mecef_verified) &&
    access.effective_billing_status !== "suspended";
  const liveReady =
    productionApproved && (mainCompanyReady || readyProfiles.length > 0);

  useEffect(() => {
    if (preselectedProfileId && productionApproved) {
      setEnvTab("live");
      setFiscalProfileId(preselectedProfileId);
      setCreateOpen(true);
      onConsumePreselectedProfile?.();
    }
  }, [preselectedProfileId, productionApproved, onConsumePreselectedProfile]);

  useEffect(() => {
    if (effectiveEnvTab === "live" && !fiscalProfileId && readyProfiles.length > 0) {
      setFiscalProfileId(readyProfiles[0].id);
    }
  }, [effectiveEnvTab, fiscalProfileId, readyProfiles]);

  const handleToggleScope = (scope: ApiScope) => {
    setCustomScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Indiquez un nom explicite pour cette cle API.");
      return;
    }

    setCreating(true);
    try {
      const ipList = ipAllowlistRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const resp = await fetch("/api/settings/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: name.trim(),
          environment: effectiveEnvTab,
          fiscal_profile_id:
            effectiveEnvTab === "live" && fiscalProfileId ? fiscalProfileId : undefined,
          preset,
          scopes: preset === "custom" ? customScopes : undefined,
          ip_allowlist: ipList,
          expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        }),
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success("Cle API creee. Copiez le secret affiche ci-dessous.");
        setCreatedSecret(result.data.raw_secret);
        setSecretVisible(false);
        setCreateOpen(false);
        setName("");
        setIpAllowlistRaw("");
        setExpiresAt("");
        queryClient.invalidateQueries({ queryKey: ["settings-api-keys"] });
        queryClient.invalidateQueries({ queryKey: ["settings-api-access"] });
      } else {
        toast.error(result.error || "Creation de cle refusee.");
      }
    } catch {
      toast.error("Erreur reseau lors de la creation de cle.");
    } finally {
      setCreating(false);
    }
  };

  const handleCopySecret = async () => {
    if (!createdSecret) return;
    await navigator.clipboard?.writeText(createdSecret);
    setCopied(true);
    toast.success("Secret copie dans le presse-papiers.");
    setTimeout(() => setCopied(false), 1800);
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      const resp = await fetch(`/api/settings/api-keys/${revokeTarget.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success(`Cle "${revokeTarget.name}" revoquee immediatement.`);
        queryClient.invalidateQueries({ queryKey: ["settings-api-keys"] });
        queryClient.invalidateQueries({ queryKey: ["settings-api-access"] });
      } else {
        toast.error(result.error || "Echec de la revocation.");
      }
    } catch {
      toast.error("Erreur reseau lors de la revocation.");
    } finally {
      setRevoking(false);
      setRevokeTarget(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  return (
    <section className="space-y-4 font-sans tabular-nums">
      {/* Encart explicatif rapide : Comment connecter votre ERP ou Caisse (POS) */}
      <div className="rounded border border-border bg-background-secondary p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-ink shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink">
              Comment connecter votre ERP, site e-commerce ou caisse (POS) ?
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/developers"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded border border-border bg-background text-xs font-semibold text-ink hover:bg-background-secondary transition-colors"
            >
              <span>Guide API &amp; exemples</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href="/api/v1/openapi.json?download=1"
              download="ceilow-api-v1-openapi.json"
              title="Telecharge le plan complet des routes API a importer en 1 clic dans Postman ou Insomnia"
              className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded border border-border bg-background text-xs font-medium text-muted hover:text-ink transition-colors"
            >
              <span>Importer dans Postman (OpenAPI)</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-ink">
          <li className="rounded border border-border bg-background p-3 space-y-1">
            <span className="font-semibold text-ink">1. Creez votre cle ci-dessous</span>
            <p className="text-muted">
              Utilisez l&apos;onglet <strong>Sandbox (Test)</strong> pour tester sans valeur fiscale, puis basculez sur <strong>Production (Live)</strong> apres verification e-MECeF.
            </p>
          </li>
          <li className="rounded border border-border bg-background p-3 space-y-1.5">
            <span className="font-semibold text-ink">2. Renseignez l&apos;URL dans votre ERP</span>
            <div className="flex items-center justify-between gap-2 rounded border border-border bg-background-secondary px-2 py-1">
              <code className="font-mono text-[11px] text-ink truncate">https://ceilow.com/api/v1</code>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText("https://ceilow.com/api/v1");
                  toast.success("URL de base API copiee.");
                }}
                className="text-muted hover:text-ink shrink-0 cursor-pointer"
                title="Copier l'URL de base"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </li>
          <li className="rounded border border-border bg-background p-3 space-y-1">
            <span className="font-semibold text-ink">3. Ajoutez l&apos;en-tete Bearer</span>
            <p className="text-muted">
              Chaque requete HTTP doit inclure <code className="font-mono text-[11px] text-ink">Authorization: Bearer clw_...</code> (+ <code className="font-mono text-[11px] text-ink">Idempotency-Key</code> en POST).
            </p>
          </li>
        </ol>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-ink">Cles d&apos;acces API (v1)</h3>
          <p className="text-xs text-muted mt-0.5">
            Plusieurs cles actives peuvent coexister par environnement pour vos rotations sans coupure.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setCreateOpen(true)}
          disabled={
            (effectiveEnvTab === "live" && !liveReady) ||
            (effectiveEnvTab === "test" && Boolean(access.sandbox_blocked))
          }
          className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 font-semibold text-xs"
        >
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Creer une cle {effectiveEnvTab === "test" ? "Sandbox" : "Production"}
        </Button>
      </div>

      {/* Onglets environnement Test vs Live (Production masquee tant que non autorisee) */}
      <div className="inline-flex rounded border border-border bg-background-secondary p-1 gap-1">
        <button
          type="button"
          onClick={() => setEnvTab("test")}
          className={cn(
            "min-h-[44px] px-4 rounded text-xs font-semibold transition-colors cursor-pointer",
            effectiveEnvTab === "test"
              ? "bg-primary/15 text-ink"
              : "text-muted hover:text-ink"
          )}
        >
          Sandbox (Test)
        </button>
        {productionApproved && (
          <button
            type="button"
            onClick={() => setEnvTab("live")}
            className={cn(
              "min-h-[44px] px-4 rounded text-xs font-semibold transition-colors cursor-pointer",
              effectiveEnvTab === "live"
                ? "bg-primary/15 text-ink"
                : "text-muted hover:text-ink"
            )}
          >
            Production (Live)
          </button>
        )}
      </div>

      {/* Bandeau prerequis Live (visible uniquement apres approbation Production) */}
      {productionApproved && effectiveEnvTab === "live" && !liveReady && (
        <div className="rounded border border-warning/40 bg-warning/10 p-4 flex items-start gap-3 text-xs text-ink">
          <ShieldAlert className="h-4 w-4 text-warning-deep shrink-0 mt-0.5" aria-hidden="true" />
          <div>
              <p className="font-semibold">Conditions requises avant d&apos;emettre une cle Production</p>
              <ul className="mt-1 space-y-0.5 text-muted list-disc list-inside">
                <li>
                  Ajoutez et activez au moins un etablissement / filiale dans le bloc « Etablissements &amp; filiales API » ci-dessus (avec test e-MECeF reussi et essai ou preuve de paiement deposee), ou configurez l&apos;e-MECeF sur votre compte principal.
                </li>
                {!prereq.ifu_valid && <li>IFU du compte principal manquant dans Parametres &gt; Entreprise.</li>}
                {access.effective_billing_status === "suspended" && readyProfiles.length === 0 && (
                  <li>Abonnement API suspendu : deposez une preuve de paiement ci-dessus pour reactiver la creation de cle.</li>
                )}
              </ul>
          </div>
        </div>
      )}

      {/* Encart affichage unique du secret (adapte 21st.dev #27018) */}
      {createdSecret && (
        <div className="rounded border border-border bg-background-secondary p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <KeyRound className="h-4 w-4 text-ink shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-ink">
                  Copiez votre cle secrete maintenant
                </p>
                <p className="text-xs text-muted mt-0.5">
                  Pour votre securite, elle ne sera plus jamais affichee apres fermeture de cet encart.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCreatedSecret(null)}
              aria-label="Fermer l'affichage du secret"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded text-muted hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded border border-border bg-background p-2">
            <code className="flex-1 font-mono text-xs text-ink break-all px-1">
              {secretVisible
                ? createdSecret
                : `${createdSecret.slice(0, 12)}••••••••••••••••${createdSecret.slice(-4)}`}
            </code>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSecretVisible((v) => !v)}
                aria-label={secretVisible ? "Masquer la cle" : "Afficher la cle"}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                {secretVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
              <Button
                type="button"
                onClick={handleCopySecret}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
              >
                {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
                {copied ? "Copie" : "Copier"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Liste vide / Tableau Desktop / Cartes Mobile */}
      {keys.length === 0 ? (
        <div className="rounded border border-border bg-background p-8 text-center space-y-2">
          <KeyRound className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink">
            Aucune cle API {envTab === "test" ? "Sandbox" : "Production"}
          </p>
          <p className="text-xs text-muted max-w-md mx-auto">
            {envTab === "test"
              ? "Creez une cle Sandbox pour tester gratuitement votre integration sans ecrire dans votre comptabilite reelle."
              : "Creez votre premiere cle Live une fois votre jeton e-MECeF DGI verifie."}
          </p>
        </div>
      ) : (
        <>
          {/* Cartes empilees sous lg */}
          <div className="space-y-3 lg:hidden">
            {keys.map((k) => {
              const revoked = Boolean(k.revoked_at);
              return (
                <div key={k.id} className="rounded border border-border bg-background p-4 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink">{k.name}</p>
                      <code className="text-muted font-mono">{k.prefix}••••••••</code>
                      {k.fiscal_profile && (
                        <span className="mt-1 inline-block rounded border border-border bg-background-secondary px-2 py-0.5 text-[11px] font-medium text-ink">
                          {k.fiscal_profile.branch_name || k.fiscal_profile.name} (IFU {k.fiscal_profile.ifu})
                        </span>
                      )}
                    </div>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded text-[11px] font-semibold uppercase border",
                        revoked
                          ? "bg-error/15 text-error-deep border-error/40"
                          : "bg-success/15 text-success-deep border-success/40"
                      )}
                    >
                      {revoked ? "Revoquee" : "Active"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-muted">
                    <div>
                      <span className="block text-[11px]">Profil</span>
                      <span className="font-medium text-ink">{k.preset}</span>
                    </div>
                    <div>
                      <span className="block text-[11px]">Derniere utilisation</span>
                      <span className="text-ink">
                        {k.last_used_at ? new Date(k.last_used_at).toLocaleDateString("fr-FR") : "Jamais"}
                      </span>
                    </div>
                  </div>

                  {!revoked && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setRevokeTarget({ id: k.id, name: k.name, prefix: k.prefix })}
                      className="w-full min-h-[44px] border-error/40 text-error-deep hover:bg-error/10 text-xs"
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Revoquer cette cle
                    </Button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Tableau Desktop */}
          <div className="hidden lg:block rounded border border-border bg-background overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-border bg-background-secondary text-muted uppercase font-semibold">
                  <th className="px-4 py-3">Nom</th>
                  <th className="px-4 py-3">Prefixe</th>
                  <th className="px-4 py-3">Profil / Scopes</th>
                  <th className="px-4 py-3">Derniere utilisation</th>
                  <th className="px-4 py-3">Expiration</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {keys.map((k) => {
                  const revoked = Boolean(k.revoked_at);
                  return (
                    <tr key={k.id} className="hover:bg-background-secondary/40">
                      <td className="px-4 py-3 font-semibold text-ink">
                        <span>{k.name}</span>
                        {k.fiscal_profile && (
                          <span className="mt-1 inline-block rounded border border-border bg-background-secondary px-2 py-0.5 text-[11px] font-medium text-ink">
                            {k.fiscal_profile.branch_name || k.fiscal_profile.name} (IFU {k.fiscal_profile.ifu})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-muted">{k.prefix}••••••••</td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-ink">{k.preset}</span>
                        <span className="block text-[11px] text-muted">
                          {k.scopes?.length || 0} permission(s) · {k.rate_limit_rpm} req/min
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {k.last_used_at ? new Date(k.last_used_at).toLocaleString("fr-FR") : "Jamais"}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {k.expires_at ? new Date(k.expires_at).toLocaleDateString("fr-FR") : "Illimitee"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded text-[11px] font-semibold uppercase border",
                            revoked
                              ? "bg-error/15 text-error-deep border-error/40"
                              : "bg-success/15 text-success-deep border-success/40"
                          )}
                        >
                          {revoked ? "Revoquee" : "Active"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!revoked && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setRevokeTarget({ id: k.id, name: k.name, prefix: k.prefix })}
                            className="min-h-[44px] border-error/40 text-error-deep hover:bg-error/10 text-xs"
                          >
                            Revoquer
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Modale Creation Cle API */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="bg-background border-border max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-ink">
              Nouvelle cle API ({effectiveEnvTab === "test" ? "Sandbox" : "Production"})
            </DialogTitle>
            <DialogDescription className="text-muted text-xs">
              Definissez le profil de permissions. Aucune date d&apos;expiration n&apos;est imposee par defaut.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4">
            {effectiveEnvTab === "live" && (
              <div className="space-y-1.5 rounded-lg border border-border bg-background-secondary p-3">
                <label htmlFor="api-key-profile" className="block text-xs font-medium text-ink">
                  Etablissement ou filiale rattachee
                </label>
                <select
                  id="api-key-profile"
                  value={fiscalProfileId}
                  onChange={(e) => setFiscalProfileId(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                  required={!mainCompanyReady}
                >
                  {mainCompanyReady && (
                    <option value="">Compte principal Ceilow (sans filiale separee)</option>
                  )}
                  {readyProfiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.branch_name ? `${p.name} - ${p.branch_name}` : p.name} (IFU {p.ifu})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-muted">
                  Vous pouvez creer ou renouveler plusieurs cles pour la meme filiale sans aucun cout supplementaire.
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="api-key-name" className="block text-xs font-medium text-ink">
                Nom de la cle
              </label>
              <input
                id="api-key-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Caisse Comptoir Kilimandjaro"
                className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="api-key-preset" className="block text-xs font-medium text-ink">
                Profil de permissions
              </label>
              <select
                id="api-key-preset"
                value={preset}
                onChange={(e) => setPreset(e.target.value as ApiPreset)}
                className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {Object.entries(PRESET_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.title}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-muted">{PRESET_LABELS[preset].desc}</p>
            </div>

            {preset === "custom" && (
              <div className="space-y-2 rounded border border-border bg-background-secondary p-3">
                <p className="text-xs font-semibold text-ink">Scopes selectionnes</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto">
                  {API_V1_SCOPES.map((sc) => (
                    <label
                      key={sc}
                      className="flex items-center gap-2 text-xs text-ink cursor-pointer py-1"
                    >
                      <input
                        type="checkbox"
                        checked={customScopes.includes(sc)}
                        onChange={() => handleToggleScope(sc)}
                        className="h-4 w-4 accent-primary"
                      />
                      <span className="font-mono text-[11px]">{sc}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="api-key-expires" className="block text-xs font-medium text-ink">
                  Expiration (optionnelle)
                </label>
                <input
                  id="api-key-expires"
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="api-key-ip" className="block text-xs font-medium text-ink">
                  IP autorisees (optionnel)
                </label>
                <input
                  id="api-key-ip"
                  type="text"
                  value={ipAllowlistRaw}
                  onChange={(e) => setIpAllowlistRaw(e.target.value)}
                  placeholder="Ex: 197.234.10.2, 10.0.0.0/24"
                  className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink font-mono focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                Annuler
              </Button>
              <Button
                type="submit"
                disabled={creating}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 font-semibold text-xs"
              >
                {creating && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
                Generer la cle API
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modale confirmation revocation */}
      <AlertDialog open={Boolean(revokeTarget)} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <AlertDialogContent className="bg-background border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-ink">Revoquer la cle API ?</AlertDialogTitle>
            <AlertDialogDescription className="text-muted">
              La cle <strong className="text-ink">{revokeTarget?.name}</strong> (
              <code className="font-mono">{revokeTarget?.prefix}...</code>) sera immediatement bloquee. Toute application qui l&apos;utilise recevra une erreur 401.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px] border-border text-ink">Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRevoke}
              disabled={revoking}
              className="min-h-[44px] bg-error text-error-foreground hover:bg-error/90"
            >
              {revoking ? "Revocation..." : "Confirmer la revocation"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
