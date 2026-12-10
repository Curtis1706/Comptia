"use client";

import { useState, Fragment } from "react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WEBHOOK_EVENTS, type WebhookEventType } from "@/lib/validators/api-v1";
import { toast } from "sonner";
import {
  Webhook,
  Plus,
  Copy,
  Check,
  Send,
  Trash2,
  RotateCcw,
  Loader2,
  ChevronDown,
  ChevronRight,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function WebhooksManager() {
  const queryClient = useQueryClient();
  const [envTab, setEnvTab] = useState<"test" | "live">("test");
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [descInput, setDescInput] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<WebhookEventType[]>([
    "invoice.normalized",
    "invoice.mecef_failed",
    "invoice.paid",
  ]);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [selectedEndpointId, setSelectedEndpointId] = useState<string | null>(null);
  const [expandedDeliveryId, setExpandedDeliveryId] = useState<string | null>(null);
  const [pingingId, setPingingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; url: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data: epRes, isLoading } = useQuery<any>({
    queryKey: ["settings-webhooks", envTab],
    queryFn: () => fetcher(`/api/settings/webhooks?environment=${envTab}`),
  });
  const endpoints = (epRes?.data ?? epRes ?? []) as any[];

  const { data: delRes, isLoading: loadingDeliveries } = useQuery<any>({
    queryKey: ["settings-webhook-deliveries", selectedEndpointId],
    queryFn: () => fetcher(`/api/settings/webhooks/${selectedEndpointId}/deliveries`),
    enabled: Boolean(selectedEndpointId),
  });
  const deliveries = ((delRes?.data ?? delRes)?.items || []) as any[];

  const toggleEvent = (ev: WebhookEventType) => {
    setSelectedEvents((prev) =>
      prev.includes(ev) ? prev.filter((item) => item !== ev) : [...prev, ev]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || selectedEvents.length === 0) {
      toast.error("Renseignez une URL HTTPS valide et au moins un evenement.");
      return;
    }

    setCreating(true);
    try {
      const resp = await fetch("/api/settings/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          environment: envTab,
          url: urlInput.trim(),
          events: selectedEvents,
          description: descInput.trim() || undefined,
        }),
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success("Endpoint webhook cree. Copiez son secret HMAC maintenant.");
        setCreatedSecret(result.data.signing_secret);
        setCreateOpen(false);
        setUrlInput("");
        setDescInput("");
        queryClient.invalidateQueries({ queryKey: ["settings-webhooks", envTab] });
      } else {
        toast.error(result.error || "Impossible de creer le webhook.");
      }
    } catch {
      toast.error("Erreur reseau lors de la creation du webhook.");
    } finally {
      setCreating(false);
    }
  };

  const handlePing = async (endpointId: string) => {
    setPingingId(endpointId);
    try {
      const resp = await fetch(`/api/settings/webhooks/${endpointId}/test`, {
        method: "POST",
        credentials: "include",
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        const status = result.data?.status;
        if (status === "delivered") {
          toast.success("Ping webhook.ping delivre avec succes (HTTP 2xx).");
        } else {
          toast.warning("Ping envoye mais l'endpoint cible a retourne une erreur.");
        }
        setSelectedEndpointId(endpointId);
        queryClient.invalidateQueries({ queryKey: ["settings-webhook-deliveries", endpointId] });
      } else {
        toast.error(result.error || "Echec du test ping.");
      }
    } catch {
      toast.error("Erreur reseau lors du ping webhook.");
    } finally {
      setPingingId(null);
    }
  };

  const handleRetryDelivery = async (deliveryId: string) => {
    try {
      const resp = await fetch(`/api/settings/webhooks/deliveries/${deliveryId}/retry`, {
        method: "POST",
        credentials: "include",
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success("Nouvelle tentative de livraison declenchee.");
        queryClient.invalidateQueries({ queryKey: ["settings-webhook-deliveries", selectedEndpointId] });
      } else {
        toast.error(result.error || "Echec de la relance.");
      }
    } catch {
      toast.error("Erreur reseau lors de la relance.");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const resp = await fetch(`/api/settings/webhooks/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const result = await resp.json();
      if (resp.ok && result.success) {
        toast.success("Endpoint webhook supprime.");
        if (selectedEndpointId === deleteTarget.id) setSelectedEndpointId(null);
        queryClient.invalidateQueries({ queryKey: ["settings-webhooks", envTab] });
      } else {
        toast.error(result.error || "Erreur lors de la suppression.");
      }
    } catch {
      toast.error("Erreur reseau lors de la suppression.");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  if (isLoading) {
    return <Skeleton className="h-44 w-full" />;
  }

  return (
    <section className="space-y-4 font-sans tabular-nums">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-ink flex items-center gap-2">
            <Webhook className="h-4 w-4 text-ink" aria-hidden="true" />
            <span>Webhooks Sortants (HMAC-SHA256)</span>
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Recevez les notifications temps reel signees lors de la certification e-MECeF ou d&apos;un paiement.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 font-semibold text-xs"
        >
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Ajouter un endpoint ({envTab === "test" ? "Sandbox" : "Live"})
        </Button>
      </div>

      <div className="inline-flex rounded border border-border bg-background-secondary p-1 gap-1">
        <button
          type="button"
          onClick={() => {
            setEnvTab("test");
            setSelectedEndpointId(null);
          }}
          className={cn(
            "min-h-[44px] px-4 rounded text-xs font-semibold transition-colors cursor-pointer",
            envTab === "test" ? "bg-primary/15 text-ink" : "text-muted hover:text-ink"
          )}
        >
          Sandbox (Test)
        </button>
        <button
          type="button"
          onClick={() => {
            setEnvTab("live");
            setSelectedEndpointId(null);
          }}
          className={cn(
            "min-h-[44px] px-4 rounded text-xs font-semibold transition-colors cursor-pointer",
            envTab === "live" ? "bg-primary/15 text-ink" : "text-muted hover:text-ink"
          )}
        >
          Production (Live)
        </button>
      </div>

      {createdSecret && (
        <div className="rounded border border-border bg-background-secondary p-4 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink">Secret de signature HMAC (affichage unique)</p>
              <p className="text-xs text-muted">
                Utilisez ce secret pour verifier l&apos;en-tete <code className="font-mono">X-Ceilow-Signature</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreatedSecret(null)}
              aria-label="Fermer le secret webhook"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 bg-background border border-border rounded p-2">
            <code className="flex-1 font-mono text-xs text-ink break-all">{createdSecret}</code>
            <Button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(createdSecret);
                setCopiedSecret(true);
                toast.success("Secret HMAC copie.");
                setTimeout(() => setCopiedSecret(false), 1800);
              }}
              className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold shrink-0"
            >
              {copiedSecret ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
              {copiedSecret ? "Copie" : "Copier"}
            </Button>
          </div>
        </div>
      )}

      {endpoints.length === 0 ? (
        <div className="rounded border border-border bg-background p-8 text-center space-y-2">
          <Webhook className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink">
            Aucun endpoint webhook en {envTab === "test" ? "Sandbox" : "Production"}
          </p>
          <p className="text-xs text-muted max-w-md mx-auto">
            Enregistrez une URL HTTPS publique pour recevoir les notifications <code className="font-mono">invoice.normalized</code> et <code className="font-mono">invoice.paid</code>.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {endpoints.map((ep) => (
            <div key={ep.id} className="rounded border border-border bg-background p-4 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="font-mono text-xs font-semibold text-ink break-all">{ep.url}</p>
                  {ep.description && <p className="text-xs text-muted">{ep.description}</p>}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {ep.events?.map((ev: string) => (
                      <span
                        key={ev}
                        className="px-2 py-0.5 rounded bg-background-secondary border border-border font-mono text-[11px] text-ink"
                      >
                        {ev}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handlePing(ep.id)}
                    disabled={pingingId === ep.id}
                    className="min-h-[44px] border-border text-ink text-xs"
                  >
                    {pingingId === ep.id ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Ping test
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setSelectedEndpointId(selectedEndpointId === ep.id ? null : ep.id)
                    }
                    className="min-h-[44px] border-border text-ink text-xs"
                  >
                    Livraisons ({ep._count?.deliveries ?? 0})
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDeleteTarget({ id: ep.id, url: ep.url })}
                    aria-label="Supprimer cet endpoint"
                    className="min-h-[44px] border-error/40 text-error-deep hover:bg-error/10 text-xs"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {selectedEndpointId === ep.id && (
                <div className="border-t border-border pt-3 space-y-2">
                  <p className="text-xs font-semibold text-ink">Dernieres livraisons</p>
                  {loadingDeliveries ? (
                    <Skeleton className="h-24 w-full" />
                  ) : deliveries.length === 0 ? (
                    <p className="text-xs text-muted">Aucune livraison envoyee pour le moment.</p>
                  ) : (
                    <div className="space-y-2">
                      {deliveries.map((d) => {
                        const isExpanded = expandedDeliveryId === d.id;
                        return (
                          <Fragment key={d.id}>
                            <div className="rounded border border-border bg-background-secondary/50 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setExpandedDeliveryId(isExpanded ? null : d.id)}
                                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                                  aria-label="Afficher le detail de livraison"
                                >
                                  {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                </button>
                                <div>
                                  <span className="font-mono font-semibold text-ink">{d.event}</span>
                                  <span className="block text-[11px] text-muted">
                                    Tentatives : {d.attempts} · HTTP {d.http_status || "-"}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    "px-2 py-0.5 rounded font-semibold uppercase text-[11px] border",
                                    d.status === "delivered"
                                      ? "bg-success/15 text-success-deep border-success/40"
                                      : d.status === "dead_letter"
                                      ? "bg-error/15 text-error-deep border-error/40"
                                      : "bg-warning/15 text-warning-deep border-warning/40"
                                  )}
                                >
                                  {d.status === "delivered"
                                    ? "Livre"
                                    : d.status === "dead_letter"
                                    ? "Echec definitif"
                                    : "En attente"}
                                </span>

                                {(d.status === "dead_letter" || d.status === "failed") && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => handleRetryDelivery(d.id)}
                                    className="min-h-[44px] border-border text-ink text-xs"
                                  >
                                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                    Relancer
                                  </Button>
                                )}
                              </div>
                            </div>
                            {isExpanded && (
                              <pre className="rounded border border-border bg-background p-3 text-[11px] font-mono text-ink overflow-x-auto">
                                {JSON.stringify(
                                  {
                                    delivery_id: d.id,
                                    last_error: d.last_error,
                                    payload: d.payload,
                                    response_body: d.response_body,
                                  },
                                  null,
                                  2
                                )}
                              </pre>
                            )}
                          </Fragment>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modale Creation Endpoint */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="bg-background border-border max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-ink">
              Nouvel endpoint webhook ({envTab === "test" ? "Sandbox" : "Production"})
            </DialogTitle>
            <DialogDescription className="text-muted text-xs">
              URL HTTPS publique obligatoire (blocage automatique des adresses privees et metadonnees SSRF).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="webhook-url" className="block text-xs font-medium text-ink">
                URL de reception HTTPS
              </label>
              <input
                id="webhook-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://erp.exemple.bj/webhooks/ceilow"
                className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink font-mono focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="webhook-desc" className="block text-xs font-medium text-ink">
                Description (optionnelle)
              </label>
              <input
                id="webhook-desc"
                type="text"
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
                placeholder="Synchronisation ERP Odoo"
                className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-ink">Evenements abonnes</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {WEBHOOK_EVENTS.filter((e) => e !== "webhook.ping").map((ev) => (
                  <label key={ev} className="flex items-center gap-2 text-xs text-ink cursor-pointer py-1">
                    <input
                      type="checkbox"
                      checked={selectedEvents.includes(ev)}
                      onChange={() => toggleEvent(ev)}
                      className="h-4 w-4 accent-primary"
                    />
                    <span className="font-mono text-[11px]">{ev}</span>
                  </label>
                ))}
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
                {creating && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Enregistrer le webhook
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="bg-background border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-ink">Supprimer cet endpoint webhook ?</AlertDialogTitle>
            <AlertDialogDescription className="text-muted">
              L&apos;URL <code className="font-mono text-ink">{deleteTarget?.url}</code> ne recevra plus aucune notification.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px] border-border text-ink">Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="min-h-[44px] bg-error text-error-foreground hover:bg-error/90"
            >
              {deleting ? "Suppression..." : "Confirmer la suppression"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
