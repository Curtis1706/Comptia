"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Building2,
  GitBranch,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge, type StatusVariant } from "@/components/admin/StatusBadge";
import { formatXofAdmin, type AdminFiscalProfileRow } from "@/components/admin/api/types";

interface ApiProfilesAdminTableProps {
  profiles: AdminFiscalProfileRow[];
  onRevokeProfile: (row: AdminFiscalProfileRow) => void;
  onReactivateProfile: (row: AdminFiscalProfileRow) => void;
  onUpdated: () => void;
}

const PROFILE_STATUS_MAP: Record<string, { label: string; variant: StatusVariant }> = {
  trialing: { label: "Essai 7j", variant: "warning" },
  active: { label: "Actif", variant: "success" },
  payment_review: { label: "Preuve en verif.", variant: "warning" },
  grace: { label: "Delai grace", variant: "warning" },
  suspended: { label: "Suspendu", variant: "danger" },
  not_started: { label: "Non demarre", variant: "default" },
};

export function ApiProfilesAdminTable({
  profiles,
  onRevokeProfile,
  onReactivateProfile,
  onUpdated,
}: ApiProfilesAdminTableProps) {
  const [filter, setFilter] = useState("");
  const [editTarget, setEditTarget] = useState<AdminFiscalProfileRow | null>(null);
  const [monthlyFee, setMonthlyFee] = useState("");
  const [annualFee, setAnnualFee] = useState("");
  const [includedInvoices, setIncludedInvoices] = useState("");
  const [overageFee, setOverageFee] = useState("");
  const [billingFreq, setBillingFreq] = useState<"monthly" | "yearly">("monthly");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.branch_name || "").toLowerCase().includes(q) ||
        p.ifu.includes(q) ||
        p.owner_company.name.toLowerCase().includes(q)
    );
  }, [profiles, filter]);

  const openPricingModal = (row: AdminFiscalProfileRow) => {
    setEditTarget(row);
    setMonthlyFee(String(row.monthly_fee_xof));
    setAnnualFee(String(row.annual_fee_xof));
    setIncludedInvoices(String(row.included_monthly_invoices));
    setOverageFee(String(row.overage_unit_fee_xof));
    setBillingFreq(row.billing_frequency);
    setReason("");
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (reason.trim().length < 5) {
      toast.error("Saisissez un motif d'audit (5 caracteres min.).");
      return;
    }

    setSaving(true);
    try {
      const resp = await fetch(`/api/admin/api-billing/profiles/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "update_pricing",
          monthly_fee_xof: Number(monthlyFee),
          annual_fee_xof: Number(annualFee),
          included_monthly_invoices: Number(includedInvoices),
          overage_unit_fee_xof: Number(overageFee),
          billing_frequency: billingFreq,
          reason: reason.trim(),
        }),
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.success) {
        toast.error(json?.error || "Impossible de mettre a jour le tarif.");
        return;
      }
      toast.success("Tarif et quotas du profil mis a jour.");
      setEditTarget(null);
      onUpdated();
    } catch {
      toast.error("Erreur reseau lors de la mise a jour.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 font-sans tabular-nums">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrer par entreprise, filiale, IFU ou titulaire..."
            className="w-full min-h-[44px] pl-9 pr-3 rounded-lg border border-border bg-background text-xs text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
        <span className="text-xs text-muted">
          {filtered.length} profil(s) / filiale(s)
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-background-secondary p-8 text-center text-xs text-muted">
          Aucun etablissement ou filiale API enregistre pour cette recherche.
        </div>
      ) : (
        <>
          {/* Cartes mobiles < lg */}
          <div className="space-y-3 lg:hidden">
            {filtered.map((p) => {
              const st = p.revoked_at
                ? { label: "Revoque", variant: "danger" as StatusVariant }
                : PROFILE_STATUS_MAP[p.billing_status] || {
                    label: p.billing_status,
                    variant: "default" as StatusVariant,
                  };
              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-border bg-background-secondary p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 font-semibold text-ink">
                        {p.profile_type === "branch" ? (
                          <GitBranch className="w-3.5 h-3.5 text-muted" />
                        ) : (
                          <Building2 className="w-3.5 h-3.5 text-muted" />
                        )}
                        <span>{p.branch_name || p.name}</span>
                      </div>
                      <p className="text-[11px] text-muted mt-0.5">
                        Titulaire : {p.owner_company.name} | IFU {p.ifu}
                      </p>
                    </div>
                    <StatusBadge label={st.label} variant={st.variant} />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-ink">
                    <div>
                      <span className="block text-[11px] text-muted">Conso mois</span>
                      <span className="font-semibold">
                        {p.current_month_certified} / {p.included_monthly_invoices}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-muted">Forfait</span>
                      <span className="font-semibold">
                        {formatXofAdmin(p.monthly_fee_xof)}/m
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => openPricingModal(p)}
                      className="min-h-[44px] border-border text-ink text-xs"
                    >
                      <Pencil className="w-3.5 h-3.5 mr-1.5" />
                      Tarif &amp; Quota
                    </Button>
                    {p.revoked_at ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => onReactivateProfile(p)}
                        className="min-h-[44px] border-border text-ink text-xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                        Reactiver
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => onRevokeProfile(p)}
                        className="min-h-[44px] border-destructive/40 text-destructive-deep dark:text-error text-xs"
                      >
                        <ShieldAlert className="w-3.5 h-3.5 mr-1.5" />
                        Revoquer
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tableau desktop >= lg */}
          <div className="hidden lg:block rounded-xl border border-border bg-background overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-background-secondary border-b border-border text-muted">
                <tr>
                  <th className="py-3 px-3 font-semibold">Etablissement / Filiale</th>
                  <th className="py-3 px-3 font-semibold">Titulaire API</th>
                  <th className="py-3 px-3 font-semibold">e-MECeF</th>
                  <th className="py-3 px-3 font-semibold">Statut</th>
                  <th className="py-3 px-3 font-semibold text-right">Conso mois</th>
                  <th className="py-3 px-3 font-semibold text-right">Forfait / Surplus</th>
                  <th className="py-3 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((p) => {
                  const st = p.revoked_at
                    ? { label: "Revoque", variant: "danger" as StatusVariant }
                    : PROFILE_STATUS_MAP[p.billing_status] || {
                        label: p.billing_status,
                        variant: "default" as StatusVariant,
                      };
                  return (
                    <tr key={p.id} className="hover:bg-background-secondary/50 transition-colors">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 font-semibold text-ink">
                          {p.profile_type === "branch" ? (
                            <GitBranch className="w-3.5 h-3.5 text-muted shrink-0" />
                          ) : (
                            <Building2 className="w-3.5 h-3.5 text-muted shrink-0" />
                          )}
                          <span>{p.branch_name || p.name}</span>
                        </div>
                        <span className="block font-mono text-[11px] text-muted">
                          IFU {p.ifu} | {p.keys_count} cle(s)
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-ink font-medium">{p.owner_company.name}</p>
                        <span className="font-mono text-[11px] text-muted">
                          {p.owner_company.ifu}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-ink">
                          {p.mecef_nim ? `NIM ${p.mecef_nim}` : "Non verifie"}
                        </p>
                        <span className="text-[11px] text-muted">
                          {p.mecef_mode} ({p.mecef_token_source})
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge label={st.label} variant={st.variant} />
                        {p.revoked_reason && (
                          <span className="block text-[11px] text-destructive-deep mt-0.5 max-w-[180px] truncate">
                            {p.revoked_reason}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="font-semibold text-ink">
                          {p.current_month_certified}
                        </span>
                        <span className="block text-[11px] text-muted">
                          / {p.included_monthly_invoices} incluses
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="font-semibold text-ink">
                          {formatXofAdmin(p.monthly_fee_xof)}
                        </span>
                        <span className="block text-[11px] text-muted">
                          +{p.overage_unit_fee_xof} FCFA/fac
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => openPricingModal(p)}
                            className="min-h-[36px] border-border text-ink text-xs px-2.5"
                          >
                            <Pencil className="w-3.5 h-3.5 mr-1" />
                            Tarif
                          </Button>
                          {p.revoked_at ? (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => onReactivateProfile(p)}
                              className="min-h-[36px] border-border text-ink text-xs px-2.5"
                            >
                              <RotateCcw className="w-3.5 h-3.5 mr-1" />
                              Reactiver
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => onRevokeProfile(p)}
                              className="min-h-[36px] border-destructive/40 text-destructive-deep dark:text-error text-xs px-2.5"
                            >
                              <ShieldAlert className="w-3.5 h-3.5 mr-1" />
                              Revoquer
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Dialog open={Boolean(editTarget)} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="bg-background border-border max-w-md">
          <DialogHeader>
            <DialogTitle className="text-ink">
              Tarif &amp; Quotas : {editTarget?.branch_name || editTarget?.name}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted">
              Ajustement isole pour l&apos;IFU {editTarget?.ifu}. Enregistre dans l&apos;audit Super-Admin.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSavePricing} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-ink mb-1">
                  Forfait mensuel (FCFA)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-background text-ink"
                />
              </div>
              <div>
                <label className="block font-medium text-ink mb-1">
                  Forfait annuel (FCFA)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={annualFee}
                  onChange={(e) => setAnnualFee(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-background text-ink"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-ink mb-1">
                  Quota mensuel inclus
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={includedInvoices}
                  onChange={(e) => setIncludedInvoices(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-background text-ink"
                />
              </div>
              <div>
                <label className="block font-medium text-ink mb-1">
                  Cout surplus (FCFA/fac)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={overageFee}
                  onChange={(e) => setOverageFee(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-background text-ink"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-ink mb-1">
                Cycle de facturation
              </label>
              <select
                value={billingFreq}
                onChange={(e) => setBillingFreq(e.target.value as "monthly" | "yearly")}
                className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-background text-ink"
              >
                <option value="monthly">Mensuel</option>
                <option value="yearly">Annuel</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-ink mb-1">
                Motif d&apos;audit (min. 5 caracteres)
              </label>
              <input
                type="text"
                minLength={5}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex: Tarif negociation multi-boutiques"
                className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-background text-ink"
              />
            </div>

            <DialogFooter className="pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
                disabled={saving}
                className="min-h-[44px] border-border text-ink text-xs"
              >
                Annuler
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 text-xs font-semibold"
              >
                {saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
                Enregistrer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
