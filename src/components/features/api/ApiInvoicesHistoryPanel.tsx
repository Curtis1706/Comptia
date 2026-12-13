"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetcher } from "@/lib/fetcher";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { SerializedApiFiscalProfile } from "@/lib/services/api-fiscal-profile.service";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  Link2,
  Loader2,
  Printer,
  Search,
} from "lucide-react";
import { toast } from "sonner";

interface ApiInvoicesHistoryPanelProps {
  profiles?: SerializedApiFiscalProfile[];
  isApproved?: boolean;
}

export function ApiInvoicesHistoryPanel({
  profiles,
  isApproved = false,
}: ApiInvoicesHistoryPanelProps = {}) {
  const [envFilter, setEnvFilter] = useState<"all" | "live" | "test">("all");
  const [profileFilter, setProfileFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [creatingLinkId, setCreatingLinkId] = useState<string | null>(null);
  const [generatedLinks, setGeneratedLinks] = useState<Record<string, string>>({});

  const { data: cachedProfiles } = useQuery<{ profiles: SerializedApiFiscalProfile[] }>({
    queryKey: ["settings-api-profiles"],
    queryFn: () => fetcher<{ profiles: SerializedApiFiscalProfile[] }>("/api/settings/api-profiles"),
    enabled: Boolean(isApproved) && !profiles,
  });

  const resolvedProfiles = profiles ?? cachedProfiles?.profiles ?? [];

  const queryString = new URLSearchParams({
    environment: envFilter,
    ...(profileFilter ? { fiscal_profile_id: profileFilter } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    page: String(page),
    limit: "10",
  }).toString();

  const { data, isLoading, isError, refetch } = useQuery<any>({
    queryKey: ["settings-api-invoices", envFilter, profileFilter, search, page],
    queryFn: () => fetcher(`/api/settings/api-invoices?${queryString}`),
  });

  const items = (data?.items || []) as any[];
  const totalPages = data?.total_pages || 1;

  const handleCopyQrRaw = async (raw: string | null | undefined) => {
    if (!raw) {
      toast.error("Aucun contenu QR brut disponible pour ce document.");
      return;
    }
    await navigator.clipboard?.writeText(raw);
    toast.success("Contenu QR brut copie pour imprimante thermique.");
  };

  const handleCreatePublicLink = async (
    invoiceId: string,
    format: "ticket" | "ticket58" | "a4" = "ticket"
  ) => {
    setCreatingLinkId(invoiceId);
    try {
      const resp = await fetch(`/api/settings/api-invoices/${invoiceId}/public-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ format, expires_in_minutes: 10080 }),
      });
      const res = await resp.json().catch(() => null);
      if (resp.ok && res?.success && res?.data?.url) {
        setGeneratedLinks((prev) => ({ ...prev, [invoiceId]: res.data.url }));
        await navigator.clipboard?.writeText(res.data.url).catch(() => {});
        toast.success("Lien public temporaire (7 jours) genere et copie.");
      } else {
        toast.error(res?.error || "Impossible de generer le lien temporaire.");
      }
    } catch {
      toast.error("Erreur reseau lors de la generation du lien.");
    } finally {
      setCreatingLinkId(null);
    }
  };

  return (
    <section className="rounded-xl border border-border bg-background-secondary p-5 space-y-4 font-sans tabular-nums">
      <div>
        <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
          <FileText className="h-4 w-4 text-ink shrink-0" aria-hidden="true" />
          Historique isole des factures emises par API
        </h3>
        <p className="text-xs text-muted mt-0.5">
          Suivi dedie par etablissement et filiale. Les factures d&apos;IFU tiers n&apos;apparaissent jamais dans votre comptabilite web.
        </p>
      </div>

      {/* Filtres */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Reference, client, filiale, code DGI..."
            className="w-full min-h-[44px] rounded border border-border bg-background pl-8 pr-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <select
          aria-label="Filtrer par environnement"
          value={envFilter}
          onChange={(e) => {
            setEnvFilter(e.target.value as "all" | "live" | "test");
            setPage(1);
          }}
          className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="all">Tous environnements (Production + Sandbox)</option>
          <option value="live">Production uniquement</option>
          <option value="test">Sandbox (Test) uniquement</option>
        </select>

        <select
          aria-label="Filtrer par etablissement ou filiale"
          value={profileFilter}
          onChange={(e) => {
            setProfileFilter(e.target.value);
            setPage(1);
          }}
          className="w-full min-h-[44px] rounded border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">Tous etablissements / filiales</option>
          {resolvedProfiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.branch_name || p.name} ({p.ifu})
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : isError ? (
        <div className="rounded border border-destructive/40 bg-destructive/10 p-4 flex items-center justify-between text-xs">
          <span>Erreur lors du chargement de l&apos;historique API.</span>
          <Button type="button" variant="outline" onClick={() => void refetch()} className="min-h-[40px] border-border">
            Reessayer
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded border border-border bg-background p-6 text-center text-xs text-muted">
          Aucune facture API ne correspond a vos filtres pour l&apos;instant.
        </div>
      ) : (
        <>
          {/* Mobile stacked cards (< lg) */}
          <div className="space-y-2.5 lg:hidden">
            {items.map((inv) => (
              <div key={inv.id} className="rounded border border-border bg-background p-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono font-semibold text-ink">{inv.reference}</p>
                    <p className="text-[11px] text-muted">
                      {inv.issuer?.branch_name || inv.issuer?.name} · {inv.client?.name}
                    </p>
                  </div>
                  <span className="font-semibold text-ink">
                    {Number(inv.total_ttc || 0).toLocaleString("fr-FR")} F
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleCopyQrRaw(inv.mecef?.qr_code_raw)}
                    className="min-h-[40px] border-border text-xs"
                  >
                    <Copy className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    QR brut
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={creatingLinkId === inv.id}
                    onClick={() => handleCreatePublicLink(inv.id, "ticket")}
                    className="min-h-[40px] border-border text-xs"
                  >
                    {creatingLinkId === inv.id ? (
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Link2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Lien 7j
                  </Button>
                </div>
                {generatedLinks[inv.id] && (
                  <a
                    href={generatedLinks[inv.id]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block truncate font-mono text-[11px] text-primary underline"
                  >
                    {generatedLinks[inv.id]}
                  </a>
                )}
              </div>
            ))}
          </div>

          {/* Desktop expandable table (>= lg) */}
          <div className="hidden lg:block overflow-hidden rounded border border-border bg-background">
            <table className="w-full text-left text-xs">
              <thead className="bg-background-secondary border-b border-border text-muted">
                <tr>
                  <th className="px-3 py-2.5 font-semibold w-8"></th>
                  <th className="px-3 py-2.5 font-semibold">Reference</th>
                  <th className="px-3 py-2.5 font-semibold">Etablissement / Filiale</th>
                  <th className="px-3 py-2.5 font-semibold">Client</th>
                  <th className="px-3 py-2.5 font-semibold text-right">TTC</th>
                  <th className="px-3 py-2.5 font-semibold">Certification</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((inv) => {
                  const isExp = expandedId === inv.id;
                  return (
                    <React.Fragment key={inv.id}>
                      <tr className="hover:bg-background-secondary/60">
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExp ? null : inv.id)}
                            aria-label="Afficher les details"
                            className="p-1 text-muted hover:text-ink cursor-pointer"
                          >
                            {isExp ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-ink">
                          {inv.reference}
                          <span className="block text-[10px] font-normal text-muted">
                            {inv.is_sandbox ? "Sandbox" : "Production"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-ink">
                          {inv.branch_name || inv.issuer?.name || "Principal"}
                          {inv.operator_name && (
                            <span className="block text-[11px] text-muted">
                              Caissier : {inv.operator_name}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-ink">{inv.client?.name || "-"}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-ink">
                          {Number(inv.total_ttc || 0).toLocaleString("fr-FR")} F
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-ink">
                          {inv.mecef?.dgi_code || inv.mecef?.state}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => handleCopyQrRaw(inv.mecef?.qr_code_raw)}
                              title="Copier le contenu texte brut du QR Code ESC/POS"
                              className="min-h-[36px] border-border text-xs px-2.5"
                            >
                              <Copy className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                              QR brut
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              disabled={creatingLinkId === inv.id}
                              onClick={() => handleCreatePublicLink(inv.id, "ticket")}
                              title="Generer un lien d'aperçu public valable 7 jours"
                              className="min-h-[36px] border-border text-xs px-2.5"
                            >
                              {creatingLinkId === inv.id ? (
                                <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Link2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              Lien 7j
                            </Button>
                          </div>
                        </td>
                      </tr>
                      {isExp && (
                        <tr className="bg-background-secondary/50">
                          <td colSpan={7} className="px-6 py-3 space-y-2 text-[11px]">
                            <div className="grid grid-cols-3 gap-3">
                              <div>
                                <span className="text-muted block">NIM DGI</span>
                                <span className="font-mono font-semibold text-ink">{inv.mecef?.nim || "-"}</span>
                              </div>
                              <div>
                                <span className="text-muted block">Compteurs</span>
                                <span className="font-mono text-ink">{inv.mecef?.counters || "-"}</span>
                              </div>
                              <div>
                                <span className="text-muted block">QR brut ESC/POS</span>
                                <span className="font-mono text-ink break-all">
                                  {inv.mecef?.qr_code_raw || "-"}
                                </span>
                              </div>
                            </div>
                            {generatedLinks[inv.id] && (
                              <div className="flex items-center justify-between gap-2 rounded border border-border bg-background p-2">
                                <span className="font-mono text-ink truncate">
                                  Lien public : {generatedLinks[inv.id]}
                                </span>
                                <a
                                  href={generatedLinks[inv.id]}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-semibold text-ink underline shrink-0"
                                >
                                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                                  Ouvrir aperçu 80mm/58mm/A4
                                </a>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-muted">Page {page} / {totalPages}</span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[36px] border-border text-xs"
                >
                  Precedent
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-[36px] border-border text-xs"
                >
                  Suivant
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
