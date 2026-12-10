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
import { FlaskConical, RotateCcw, Loader2 } from "lucide-react";

export function SandboxStatusCard() {
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const { data: res, isLoading } = useQuery<any>({
    queryKey: ["settings-api-keys"],
    queryFn: () => fetcher("/api/settings/api-keys"),
  });

  const sandbox = (res?.data ?? res)?.sandbox;

  const handleReset = async () => {
    setResetting(true);
    try {
      const resp = await fetch("/api/settings/sandbox/reset", {
        method: "POST",
        credentials: "include",
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success("Sandbox reinitialise avec succes (Production intacte).");
        queryClient.invalidateQueries({ queryKey: ["settings-api-keys"] });
      } else {
        toast.error(result.error || "Echec de la reinitialisation Sandbox.");
      }
    } catch {
      toast.error("Erreur reseau lors de la reinitialisation Sandbox.");
    } finally {
      setResetting(false);
      setConfirmOpen(false);
    }
  };

  if (isLoading) {
    return <Skeleton className="h-32 w-full" />;
  }

  const used = sandbox?.daily_invoices_used ?? 0;
  const limit = sandbox?.daily_invoices_limit ?? 500;

  return (
    <div className="rounded border border-border bg-background-secondary p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 font-sans tabular-nums">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-ink shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            Environnement Sandbox API (strictement isole de la comptabilite reelle)
          </h3>
        </div>
        <p className="text-xs text-muted">
          Le Sandbox est accessible exclusivement par cle API <code className="font-mono">clw_test_...</code>. Ses factures et ecritures n&apos;apparaissent jamais dans votre tableau de bord reel.
        </p>
        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-ink">
          <span>
            Factures Sandbox actives : <strong>{sandbox?.invoices_count ?? 0}</strong>
          </span>
          <span>
            Quota journalier : <strong>{used} / {limit}</strong> factures/jour
          </span>
        </div>
      </div>

      <Button
        type="button"
        variant="outline"
        onClick={() => setConfirmOpen(true)}
        disabled={resetting}
        className="min-h-[44px] border-border bg-background text-ink hover:bg-background-secondary text-xs font-semibold shrink-0"
      >
        {resetting ? (
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden="true" />
        )}
        Reinitialiser le Sandbox
      </Button>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="bg-background border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-ink">Reinitialiser l&apos;environnement Sandbox ?</AlertDialogTitle>
            <AlertDialogDescription className="text-muted">
              Toutes les factures, tiers, paiements et ecritures de test de votre Sandbox seront supprimes, et le plan comptable SYSCOHADA sera remis a zero. Vos donnees de Production ne sont jamais affectees.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px] border-border text-ink">Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleReset}
              disabled={resetting}
              className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 font-semibold"
            >
              {resetting ? "Reinitialisation..." : "Confirmer la purge Sandbox"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
