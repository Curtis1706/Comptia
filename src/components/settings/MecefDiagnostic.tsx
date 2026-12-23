"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { toast } from "sonner";
import {
  ShieldCheck,
  RefreshCw,
  Server,
  KeyRound,
  CheckCircle2,
  XCircle,
  Layers,
  Loader2,
  Inbox,
  Trash2,
  Lock,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface MecefDiagnosticProps {
  canManage?: boolean;
}

export function MecefDiagnostic({ canManage = true }: MecefDiagnosticProps) {
  const queryClient = useQueryClient();
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);

  const [tokenInput, setTokenInput] = useState("");
  const [modeInput, setModeInput] = useState<"sandbox" | "production">("production");
  const [currentPassword, setCurrentPassword] = useState("");
  const [showConfigForm, setShowConfigForm] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveRemediation, setSaveRemediation] = useState<string[]>([]);

  const { data: settingsRes, isLoading: loadingSettings } = useQuery<any>({
    queryKey: ["settings-mecef"],
    queryFn: () => fetcher("/api/settings/mecef"),
    enabled: canManage,
  });

  const { data: diagRes, isLoading: loadingDiag } = useQuery<any>({
    queryKey: ["mecef-diagnostic"],
    queryFn: () => fetcher("/api/mecef/diagnostic"),
  });

  const settings = settingsRes?.data ?? settingsRes;
  const diag = diagRes?.data ?? diagRes;

  const handleSaveToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim() || !currentPassword) {
      toast.error("Renseignez le jeton e-MECeF et votre mot de passe actuel.");
      return;
    }

    setSaving(true);
    setSaveError(null);
    setSaveRemediation([]);
    try {
      const resp = await fetch("/api/settings/mecef", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          token: tokenInput.trim(),
          mode: modeInput,
          current_password: currentPassword,
        }),
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success(
          result.message || "Jeton e-MECeF verifie, chiffre et enregistre avec succes."
        );
        setTokenInput("");
        setCurrentPassword("");
        setSaveError(null);
        setSaveRemediation([]);
        setShowConfigForm(false);
        queryClient.invalidateQueries({ queryKey: ["settings-mecef"] });
        queryClient.invalidateQueries({ queryKey: ["mecef-diagnostic"] });
      } else {
        const msg = result.error || "Impossible d'enregistrer le jeton e-MECeF.";
        setSaveError(msg);
        setSaveRemediation(
          Array.isArray(result.details?.remediation_steps)
            ? result.details.remediation_steps
            : []
        );
        toast.error(msg);
      }
    } catch {
      toast.error("Erreur reseau lors de l'enregistrement du jeton.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteToken = async () => {
    setDeleting(true);
    try {
      const resp = await fetch("/api/settings/mecef", {
        method: "DELETE",
        credentials: "include",
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success("Jeton e-MECeF supprime de cette entreprise.");
        queryClient.invalidateQueries({ queryKey: ["settings-mecef"] });
        queryClient.invalidateQueries({ queryKey: ["mecef-diagnostic"] });
      } else {
        toast.error(result.error || "Echec de la suppression du jeton.");
      }
    } catch {
      toast.error("Erreur reseau lors de la suppression.");
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    try {
      const resp = await fetch("/api/settings/mecef/test", {
        method: "POST",
        credentials: "include",
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success("Connexion DGI e-MECeF verifiee et NIM synchronise.");
        setTestResult(result.data);
        queryClient.invalidateQueries({ queryKey: ["settings-mecef"] });
        queryClient.invalidateQueries({ queryKey: ["mecef-diagnostic"] });
      } else {
        toast.error(result.error || "Erreur de connexion au serveur DGI e-MECeF.");
        setTestResult({ error: result.error });
      }
    } catch {
      toast.error("Echec du test reseau vers la DGI.");
    } finally {
      setTesting(false);
    }
  };

  if (loadingDiag || (canManage && loadingSettings)) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const isConfigured = Boolean(settings?.configured);
  const effectiveMode =
    settings?.mode_override || (isConfigured ? diag?.mode : "production") || "production";
  const effectiveNim = settings?.nim || diag?.nim || "Non synchronise";

  return (
    <div className="space-y-6 font-sans tabular-nums">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-ink shrink-0" aria-hidden="true" />
            <span>Diagnostic et Certification e-MECeF (DGI Benin)</span>
          </h2>
          <p className="mt-1 text-xs text-muted">
            Configuration chiffree du jeton contribuable par entreprise, synchronisation automatique du NIM et journal DGI.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowConfigForm((v) => {
                  const next = !v;
                  if (next) {
                    setSaveError(null);
                    setSaveRemediation([]);
                    if (
                      settings?.mode_override === "sandbox" ||
                      settings?.mode_override === "production"
                    ) {
                      setModeInput(settings.mode_override);
                    } else {
                      setModeInput("production");
                    }
                  }
                  return next;
                });
              }}
              className="min-h-[44px] border-border text-ink hover:bg-background-secondary text-xs font-semibold"
            >
              <KeyRound className="mr-2 h-4 w-4" aria-hidden="true" />
              {isConfigured ? "Mettre a jour le jeton" : "Configurer le jeton"}
            </Button>

            <Button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
            >
              {testing ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
              )}
              Tester la connexion DGI
            </Button>
          </div>
        )}
      </div>

      {!canManage && (
        <div className="rounded border border-warning/40 bg-warning/10 p-4 text-xs text-ink">
          Seuls les roles Dirigeant et Administrateur peuvent configurer ou tester le jeton e-MECeF de l&apos;entreprise.
        </div>
      )}

      {/* Formulaire chiffre du jeton par entreprise */}
      {canManage && showConfigForm && (
        <form
          onSubmit={handleSaveToken}
          className="rounded border border-border bg-background-secondary p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Lock className="h-4 w-4 text-ink" aria-hidden="true" />
                <span>Enregistrement securise du jeton DGI e-MECeF</span>
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Chiffre en AES-256-GCM. Le NIM de votre machine est extrait automatiquement lors du test DGI.
              </p>
            </div>
            {isConfigured && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmDeleteOpen(true)}
                className="min-h-[44px] border-error/40 text-error-deep hover:bg-error/10 text-xs"
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Supprimer
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-1.5">
              <label htmlFor="mecef-token-input" className="block text-xs font-medium text-ink">
                Jeton d&apos;acces e-MECeF (fourni par e-services DGI)
              </label>
              <input
                id="mecef-token-input"
                type="password"
                autoComplete="off"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder={settings?.last4 ? `Jeton actuel masque (${settings.last4})` : "Collez votre jeton JWT DGI..."}
                className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink font-mono focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="mecef-mode-select" className="block text-xs font-medium text-ink">
                Mode de raccordement DGI
              </label>
              <select
                id="mecef-mode-select"
                value={modeInput}
                onChange={(e) => setModeInput(e.target.value as "sandbox" | "production")}
                className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="production">Production DGI (sygmef.impots.bj)</option>
                <option value="sandbox">Bac a sable DGI (developper.impots.bj)</option>
              </select>
            </div>
          </div>

          {saveError && (
            <div className="rounded border border-error/30 bg-error/10 p-3.5 text-xs text-ink space-y-2">
              <p className="font-semibold text-error-deep">{saveError}</p>
              {saveRemediation.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 text-ink">
                  {saveRemediation.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div className="space-y-1.5">
              <label htmlFor="mecef-password-confirm" className="block text-xs font-medium text-ink">
                Reconfirmation par mot de passe actuel
              </label>
              <input
                id="mecef-password-confirm"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Saisissez votre mot de passe Ceilow"
                className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowConfigForm(false)}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                Annuler
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Enregistrer et chiffrer
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Cartes d'etat */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded border border-border bg-background p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted flex items-center gap-1.5">
              <Server className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Environnement DGI</span>
            </span>
            <span
              className={cn(
                "rounded px-2 py-0.5 text-[11px] font-semibold uppercase border",
                effectiveMode === "production"
                  ? "bg-success/15 text-success-deep border-success/40"
                  : "bg-warning/15 text-warning-deep border-warning/40"
              )}
            >
              {effectiveMode === "production" ? "Production DGI" : "Sandbox DGI"}
            </span>
          </div>
          <p className="font-mono text-xs font-semibold text-ink truncate">
            IFU : {settings?.ifu || diag?.ifu || "Non defini"}
          </p>
          <p className="text-xs text-muted">
            NIM e-MCF : <span className="font-mono font-semibold text-ink">{effectiveNim}</span>
          </p>
        </div>

        <div className="rounded border border-border bg-background p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Jeton Entreprise</span>
            </span>
            <span
              className={cn(
                "rounded px-2 py-0.5 text-[11px] font-semibold uppercase border",
                isConfigured
                  ? "bg-success/15 text-success-deep border-success/40"
                  : "bg-error/15 text-error-deep border-error/40"
              )}
            >
              {isConfigured ? "Configure" : "Absent"}
            </span>
          </div>
          <p className="font-mono text-xs font-semibold text-ink">
            {settings?.last4 ? `Jeton ${settings.last4}` : "Aucun jeton propre enregistre"}
          </p>
          <p className="text-xs text-muted">
            {settings?.verified_at
              ? `Verifie le ${new Date(settings.verified_at).toLocaleDateString("fr-FR")}`
              : "Verification DGI requise pour les cles API Live"}
          </p>
        </div>

        <div className="rounded border border-border bg-background p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Portail Verification QR</span>
            </span>
            <span className="rounded px-2 py-0.5 text-[11px] font-semibold uppercase border bg-background-secondary text-ink border-border">
              DGI Officiel
            </span>
          </div>
          <p className="font-mono text-xs text-ink truncate">
            {effectiveMode === "production"
              ? "https://mecef.impots.bj/verify"
              : "https://developper.impots.bj/sygmef-test/verification"}
          </p>
          <p className="text-xs text-muted">
            Utilise sur les QR codes et PDF de factures certifiees.
          </p>
        </div>
      </div>

      {/* Resultat du test DGI en direct */}
      {testResult && !testResult.error && (
        <div className="rounded border border-border bg-primary/10 p-4 space-y-3">
          <div className="flex items-center gap-2 text-ink font-semibold text-sm">
            <CheckCircle2 className="h-4 w-4 text-success-deep" aria-hidden="true" />
            <span>Reponse des services DGI (NIM synchronise : {testResult.nim || effectiveNim})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="bg-background border border-border p-3 rounded">
              <p className="text-muted">Statut machine e-MCF</p>
              <p className="font-semibold text-ink mt-1">
                {testResult.status?.status ? "Actif" : "Inactif"} ({testResult.status?.version || "v1"})
              </p>
            </div>
            <div className="bg-background border border-border p-3 rounded">
              <p className="text-muted">Mode</p>
              <p className="font-semibold text-ink mt-1 uppercase">{testResult.mode}</p>
            </div>
            <div className="bg-background border border-border p-3 rounded">
              <p className="text-muted">Horodatage verification</p>
              <p className="font-semibold text-ink mt-1">
                {testResult.verified_at ? new Date(testResult.verified_at).toLocaleString("fr-FR") : "-"}
              </p>
            </div>
            <div className="bg-background border border-border p-3 rounded">
              <p className="text-muted">Types de factures</p>
              <p className="font-semibold text-ink mt-1">
                {Array.isArray(testResult.invoiceTypes)
                  ? testResult.invoiceTypes.map((t: any) => t.type).join(", ")
                  : "FV, FA, EV, EA"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Historique MecefLog */}
      <div className="space-y-3">
        <h3 className="font-semibold text-sm text-ink flex items-center gap-2">
          <Layers className="h-4 w-4 text-muted" aria-hidden="true" />
          <span>Historique des 50 derniers echanges DGI (MecefLog)</span>
        </h3>

        {!diag?.logs || diag.logs.length === 0 ? (
          <div className="rounded border border-border bg-background py-10 px-4 text-center">
            <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
              <Inbox className="h-8 w-8 text-muted" aria-hidden="true" />
              <span className="text-sm font-semibold text-ink">Aucun echange DGI enregistre</span>
              <p className="text-xs text-muted">
                Les demandes de certification envoyees depuis la facturation web ou l&apos;API v1 apparaitront ici.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Cartes empilees sous lg */}
            <div className="space-y-2 lg:hidden">
              {diag.logs.map((log: any) => {
                const isSuccess = log.http_status === 200 || log.http_status === 201;
                return (
                  <div key={log.id} className="rounded border border-border bg-background p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-ink">
                        {log.method} {log.endpoint}
                      </span>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded font-mono font-semibold text-[11px] border",
                          isSuccess
                            ? "bg-success/15 text-success-deep border-success/40"
                            : "bg-error/15 text-error-deep border-error/40"
                        )}
                      >
                        {log.http_status || "ERR"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-muted">
                      <span>{new Date(log.created_at).toLocaleString("fr-FR")}</span>
                      <span className="font-mono">{log.duration_ms ? `${log.duration_ms} ms` : "-"}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Tableau desktop */}
            <div className="hidden lg:block rounded border border-border bg-background overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-background-secondary text-left text-muted uppercase font-semibold">
                    <th className="px-3 py-2.5">Date et Heure</th>
                    <th className="px-3 py-2.5">Methode</th>
                    <th className="px-3 py-2.5">Endpoint</th>
                    <th className="px-3 py-2.5 text-center">HTTP</th>
                    <th className="px-3 py-2.5 text-right">Duree</th>
                    <th className="px-3 py-2.5 text-center">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {diag.logs.map((log: any) => {
                    const isSuccess = log.http_status === 200 || log.http_status === 201;
                    return (
                      <tr key={log.id} className="hover:bg-background-secondary/50 transition-colors">
                        <td className="px-3 py-2.5 text-muted whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString("fr-FR")}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-ink">{log.method}</td>
                        <td className="px-3 py-2.5 font-mono text-ink">{log.endpoint}</td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded font-mono font-semibold text-[11px] border",
                              isSuccess
                                ? "bg-success/15 text-success-deep border-success/40"
                                : "bg-error/15 text-error-deep border-error/40"
                            )}
                          >
                            {log.http_status || "ERR"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right text-muted font-mono">
                          {log.duration_ms ? `${log.duration_ms} ms` : "-"}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {isSuccess ? (
                            <span className="text-success-deep font-semibold inline-flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Succes
                            </span>
                          ) : (
                            <span
                              className="text-error-deep font-semibold inline-flex items-center gap-1"
                              title={log.error_desc || "Erreur DGI"}
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              {log.error_code || "Echec"}
                            </span>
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
      </div>

      {/* Confirmation suppression jeton */}
      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent className="bg-background border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-ink">Supprimer le jeton e-MECeF ?</AlertDialogTitle>
            <AlertDialogDescription className="text-muted">
              Cette action suspendra immediatement toute nouvelle certification e-MECeF en Production via l&apos;API ou l&apos;application web jusqu&apos;a l&apos;enregistrement d&apos;un nouveau jeton.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px] border-border text-ink">Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteToken}
              disabled={deleting}
              className="min-h-[44px] bg-error text-error-foreground hover:bg-error/90"
            >
              {deleting ? "Suppression..." : "Confirmer la suppression"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
