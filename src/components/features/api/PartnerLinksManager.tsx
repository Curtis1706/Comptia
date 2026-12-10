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
import { Link2, ShieldOff, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export function PartnerLinksManager() {
  const queryClient = useQueryClient();
  const [revokeTarget, setRevokeTarget] = useState<{ id: string; name: string } | null>(null);
  const [revoking, setRevoking] = useState(false);

  const { data: res, isLoading } = useQuery<any>({
    queryKey: ["settings-partner-links"],
    queryFn: () => fetcher("/api/settings/partner-links"),
  });

  const links = (res?.data ?? res ?? []) as any[];

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      const resp = await fetch(`/api/settings/partner-links/${revokeTarget.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success(`Acces de ${revokeTarget.name} revoque immediatement.`);
        queryClient.invalidateQueries({ queryKey: ["settings-partner-links"] });
      } else {
        toast.error(result.error || "Echec de la revocation partenaire.");
      }
    } catch {
      toast.error("Erreur reseau lors de la revocation partenaire.");
    } finally {
      setRevoking(false);
      setRevokeTarget(null);
    }
  };

  if (isLoading) {
    return <Skeleton className="h-36 w-full" />;
  }

  return (
    <section className="space-y-4 font-sans tabular-nums">
      <div>
        <h3 className="text-base font-semibold text-ink flex items-center gap-2">
          <Link2 className="h-4 w-4 text-ink" aria-hidden="true" />
          <span>Applications Partenaires SaaS Autorisees (OAuth 2.0)</span>
        </h3>
        <p className="text-xs text-muted mt-0.5">
          Gerez les editeurs tiers connectes a votre entreprise. La revocation coupe immediatement leurs jetons.
        </p>
      </div>

      {links.length === 0 ? (
        <div className="rounded border border-border bg-background p-8 text-center space-y-2">
          <Inbox className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink">Aucune application partenaire autorisee</p>
          <p className="text-xs text-muted">
            Lorsqu&apos;un Dirigeant ou Administrateur autorisera un SaaS partenaire via OAuth 2.0, il apparaitra ici.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {links.map((link) => {
            const isActive = link.status === "active" && !link.revoked_at;
            return (
              <div
                key={link.id}
                className="rounded border border-border bg-background p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-ink">
                      {link.partner_app?.name || "Application partenaire"}
                    </span>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded text-[11px] font-semibold uppercase border",
                        isActive
                          ? "bg-success/15 text-success-deep border-success/40"
                          : "bg-error/15 text-error-deep border-error/40"
                      )}
                    >
                      {isActive ? "Actif" : "Revoque"}
                    </span>
                  </div>
                  <p className="text-muted">
                    Environnement : <strong className="uppercase text-ink">{link.environment}</strong> ·{" "}
                    {link.scopes?.length || 0} permission(s)
                  </p>
                </div>

                {isActive && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setRevokeTarget({
                        id: link.id,
                        name: link.partner_app?.name || "Partenaire",
                      })
                    }
                    className="min-h-[44px] border-error/40 text-error-deep hover:bg-error/10 text-xs shrink-0"
                  >
                    <ShieldOff className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Revoquer l&apos;acces
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <AlertDialog open={Boolean(revokeTarget)} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <AlertDialogContent className="bg-background border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-ink">Revoquer l&apos;application partenaire ?</AlertDialogTitle>
            <AlertDialogDescription className="text-muted">
              Tous les jetons OAuth actifs de <strong className="text-ink">{revokeTarget?.name}</strong> pour votre entreprise seront invalides sur-le-champ.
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
