"use client";

import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  FileText,
  FlaskConical,
  Loader2,
  Printer,
  QrCode,
  Receipt,
  Sparkles,
} from "lucide-react";
import { mutate } from "@/lib/fetcher";
import { Button } from "@/components/ui/button";

interface SandboxTestInvoiceResult {
  invoice: {
    id: string;
    reference: string;
    total_ttc: number;
    status: string;
    operator_name?: string | null;
    issuer?: {
      name?: string;
      branch_name?: string | null;
      ifu?: string | null;
    } | null;
    mecef?: {
      status?: string;
      dgi_code?: string | null;
      nim?: string | null;
      counters?: string | null;
      datetime?: string | null;
      qr_code_raw?: string | null;
      qr_code_data_url?: string | null;
      verification_url?: string | null;
    } | null;
  };
  public_link: {
    id: string;
    url: string;
    default_format: "ticket" | "ticket58" | "a4";
    expires_at: string;
  };
  preview_urls: {
    ticket: string;
    ticket58: string;
    a4: string;
  };
}

type FormatTab = "ticket" | "ticket58" | "a4";

export function SandboxVisualTester() {
  const queryClient = useQueryClient();
  const [branchName, setBranchName] = useState("Caisse Centrale Cotonou");
  const [operatorName, setOperatorName] = useState("Caissier Demo");
  const [clientName, setClientName] = useState("Client Comptoir Demo");
  const [description, setDescription] = useState("Menu Dejeuner + Boisson");
  const [unitPriceTtc, setUnitPriceTtc] = useState("5900");
  const [quantity, setQuantity] = useState("1");
  const [taxGroup, setTaxGroup] = useState<"B" | "A" | "E">("B");
  const [submitting, setSubmitting] = useState(false);
  const [formatTab, setFormatTab] = useState<FormatTab>("ticket");
  const [showJson, setShowJson] = useState(false);
  const [copiedQr, setCopiedQr] = useState(false);
  const [result, setResult] = useState<SandboxTestInvoiceResult | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(unitPriceTtc);
    const qty = Number(quantity);
    if (!Number.isFinite(price) || price <= 0) {
      toast.error("Saisissez un montant TTC positif.");
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("La quantite doit etre superieure a 0.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await mutate<SandboxTestInvoiceResult>(
        "/api/settings/api-sandbox/test-invoice",
        {
          method: "POST",
          body: JSON.stringify({
            branch_name: branchName.trim() || undefined,
            operator_name: operatorName.trim() || undefined,
            client_name: clientName.trim() || "Client Comptoir Demo",
            description: description.trim() || "Article demo API",
            unit_price_ttc: price,
            quantity: qty,
            tax_group: taxGroup,
          }),
        }
      );

      if (!res?.success || !res?.data) {
        toast.error(res?.error || "Impossible de generer le ticket de test.");
        return;
      }

      setResult(res.data);
      setFormatTab("ticket");
      toast.success(
        `Ticket Sandbox ${res.data.invoice.reference} simule avec succes.`
      );
      await queryClient.invalidateQueries({ queryKey: ["settings-api-invoices"] });
      await queryClient.invalidateQueries({ queryKey: ["settings-api-access"] });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Erreur reseau lors du test Sandbox."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyQrRaw = async () => {
    const raw = result?.invoice?.mecef?.qr_code_raw;
    if (!raw) return;
    try {
      await navigator.clipboard.writeText(raw);
      setCopiedQr(true);
      toast.success("Chaine QR brute copiee pour imprimante ESC/POS.");
      setTimeout(() => setCopiedQr(false), 2000);
    } catch {
      toast.error("Impossible de copier la chaine QR.");
    }
  };

  const handlePrintActiveFormat = () => {
    if (!result) return;
    const url = result.preview_urls[formatTab];
    const win = window.open(url, "_blank", "noopener,noreferrer");
    if (!win) {
      toast.error("Autorisez l'ouverture des fenetres pour imprimer le PDF.");
      return;
    }
    toast.success("Apercu d'impression ouvert dans un nouvel onglet.");
  };

  return (
    <div className="rounded-xl border border-border bg-background p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-ink" />
            <h3 className="text-sm font-semibold text-ink">
              Testeur visuel Sandbox (zero code, sans jeton DGI)
            </h3>
          </div>
          <p className="text-xs text-muted">
            Simulez en 1 clic une facture normalisee de caisse POS, inspectez le code MECeF simule,
            copiez la chaine QR brute ESC/POS et visualisez les formats Ticket 80 mm, 58 mm et A4.
          </p>
        </div>
        <span className="inline-flex items-center self-start sm:self-center rounded-md border border-border bg-background-secondary px-2.5 py-1 text-xs font-medium text-ink">
          Mode Simulation isole
        </span>
      </div>

      <form onSubmit={handleGenerate} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="sandbox-branch"
              className="block text-xs font-medium text-ink mb-1"
            >
              Boutique / Filiale affichee
            </label>
            <input
              id="sandbox-branch"
              type="text"
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              placeholder="Caisse Centrale Cotonou"
              className="w-full min-h-[44px] rounded-lg border border-border bg-background px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div>
            <label
              htmlFor="sandbox-operator"
              className="block text-xs font-medium text-ink mb-1"
            >
              Nom du caissier / operateur
            </label>
            <input
              id="sandbox-operator"
              type="text"
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              placeholder="Caissier Demo"
              className="w-full min-h-[44px] rounded-lg border border-border bg-background px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div>
            <label
              htmlFor="sandbox-client"
              className="block text-xs font-medium text-ink mb-1"
            >
              Nom du client
            </label>
            <input
              id="sandbox-client"
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Client Comptoir Demo"
              className="w-full min-h-[44px] rounded-lg border border-border bg-background px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div>
            <label
              htmlFor="sandbox-desc"
              className="block text-xs font-medium text-ink mb-1"
            >
              Article / Prestation
            </label>
            <input
              id="sandbox-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Menu Dejeuner + Boisson"
              className="w-full min-h-[44px] rounded-lg border border-border bg-background px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="sandbox-price"
                className="block text-xs font-medium text-ink mb-1"
              >
                Prix TTC (FCFA)
              </label>
              <input
                id="sandbox-price"
                type="number"
                min={1}
                step="1"
                value={unitPriceTtc}
                onChange={(e) => setUnitPriceTtc(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-border bg-background px-3 py-2 text-sm text-ink tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div>
              <label
                htmlFor="sandbox-qty"
                className="block text-xs font-medium text-ink mb-1"
              >
                Quantite
              </label>
              <input
                id="sandbox-qty"
                type="number"
                min={1}
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-border bg-background px-3 py-2 text-sm text-ink tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sandbox-tax"
              className="block text-xs font-medium text-ink mb-1"
            >
              Groupe fiscal DGI
            </label>
            <select
              id="sandbox-tax"
              value={taxGroup}
              onChange={(e) => setTaxGroup(e.target.value as "B" | "A" | "E")}
              className="w-full min-h-[44px] rounded-lg border border-border bg-background px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="B">B - TVA 18% (Standard)</option>
              <option value="A">A - Exonere (0%)</option>
              <option value="E">E - TPS (Regime synthetique)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs text-muted">
            Aucune ecriture comptable reelle creee, aucun impact sur votre chiffre d'affaires DGI.
          </p>
          <Button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] bg-primary text-ink hover:bg-primary/90 font-semibold"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Simulation en cours...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 mr-2" />
                Simuler un ticket de caisse
              </>
            )}
          </Button>
        </div>
      </form>

      {result && (
        <div className="rounded-xl border border-border bg-background-secondary p-4 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Colonne gauche : details e-MECeF simules + QR brut + actions */}
            <div className="lg:col-span-5 space-y-3">
              <div className="rounded-lg border border-border bg-background p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">
                    {result.invoice.reference}
                  </span>
                  <span className="rounded-md bg-success/15 px-2 py-0.5 text-xs font-medium text-success-deep">
                    Simule e-MECeF
                  </span>
                </div>
                <div className="text-lg font-bold text-ink tabular-nums">
                  {Number(result.invoice.total_ttc || 0).toLocaleString("fr-FR")} FCFA
                </div>
                <dl className="grid grid-cols-1 gap-1.5 text-xs pt-1 border-t border-border">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Point de vente</dt>
                    <dd className="text-ink font-medium text-right">
                      {result.invoice.issuer?.branch_name || result.invoice.issuer?.name || "-"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Caissier</dt>
                    <dd className="text-ink font-medium text-right">
                      {result.invoice.operator_name || "-"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Code MECeF/DGI</dt>
                    <dd className="text-ink font-mono text-right break-all">
                      {result.invoice.mecef?.dgi_code || "-"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">NIM / Compteurs</dt>
                    <dd className="text-ink font-mono text-right">
                      {result.invoice.mecef?.nim || "-"} / {result.invoice.mecef?.counters || "-"}
                    </dd>
                  </div>
                </dl>
              </div>

              {result.invoice.mecef?.qr_code_raw && (
                <div className="rounded-lg border border-border bg-background p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-ink" />
                      <span className="text-xs font-semibold text-ink">
                        Chaine QR brute (ESC/POS)
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCopyQrRaw}
                      className="min-h-[36px] text-xs"
                    >
                      {copiedQr ? (
                        <>
                          <Check className="w-3.5 h-3.5 mr-1 text-success-deep" />
                          Copie
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 mr-1" />
                          Copier QR brut
                        </>
                      )}
                    </Button>
                  </div>
                  <p className="rounded bg-background-secondary p-2 font-mono text-[11px] text-ink break-all">
                    {result.invoice.mecef.qr_code_raw}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <a
                  href={result.public_link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-ink hover:bg-background-secondary transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                  Ouvrir page client publique
                </a>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowJson((prev) => !prev)}
                  className="min-h-[44px] text-xs"
                >
                  <Code2 className="w-3.5 h-3.5 mr-1.5" />
                  {showJson ? "Masquer JSON" : "Voir reponse JSON"}
                </Button>
              </div>

              {showJson && (
                <pre className="max-h-56 overflow-auto rounded-lg border border-border bg-background p-3 font-mono text-[11px] text-ink">
                  {JSON.stringify(result.invoice, null, 2)}
                </pre>
              )}
            </div>

            {/* Colonne droite : apercu interactif PDF multi-formats */}
            <div className="lg:col-span-7 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex flex-wrap rounded-lg border border-border bg-background p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setFormatTab("ticket")}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                      formatTab === "ticket"
                        ? "bg-primary/20 text-ink font-semibold"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    Ticket 80 mm
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormatTab("ticket58")}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                      formatTab === "ticket58"
                        ? "bg-primary/20 text-ink font-semibold"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    Ticket 58 mm
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormatTab("a4")}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                      formatTab === "a4"
                        ? "bg-primary/20 text-ink font-semibold"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Format A4
                  </button>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePrintActiveFormat}
                  className="min-h-[44px] text-xs"
                >
                  <Printer className="w-3.5 h-3.5 mr-1.5" />
                  Imprimer
                </Button>
              </div>

              <div className="rounded-lg border border-border bg-background overflow-hidden">
                <iframe
                  key={`${result.invoice.id}-${formatTab}`}
                  src={result.preview_urls[formatTab]}
                  title={`Apercu PDF ${formatTab} de ${result.invoice.reference}`}
                  className="w-full h-[380px] sm:h-[440px]"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
