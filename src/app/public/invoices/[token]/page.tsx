import type { Metadata } from "next";
import Link from "next/link";
import { ApiPublicLinkService } from "@/lib/services/api-public-link.service";
import { PublicInvoiceViewer } from "@/components/features/api/PublicInvoiceViewer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Document certifie | Ceilow",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PublicInvoicePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const resolved = await ApiPublicLinkService.resolveValidLink(token);

  if (resolved.status !== "ok") {
    const isExpired = resolved.status === "expired";
    return (
      <main className="min-h-screen bg-background-secondary text-ink flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full rounded-xl border border-border bg-background p-6 space-y-3 text-center">
          <h1 className="text-lg font-bold text-ink">
            {isExpired ? "Lien temporaire expire" : "Document introuvable"}
          </h1>
          <p className="text-sm text-muted">
            {isExpired
              ? "Ce lien de consultation de facture a expire ou a ete revoque par l'etablissement emetteur."
              : "Ce lien ne correspond a aucun document valide."}
          </p>
          <p className="text-xs text-muted">
            Demandez un nouveau lien ou une copie PDF directement a l'etablissement vendeur.
          </p>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border px-4 py-2 text-xs font-medium text-ink hover:bg-background-secondary transition-colors"
            >
              Retour a l'accueil Ceilow
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const serializedIssueDate =
    resolved.invoice.issue_date instanceof Date
      ? resolved.invoice.issue_date.toISOString()
      : String(resolved.invoice.issue_date || "");
  const rawDt = resolved.invoice.mecef?.datetime;
  const serializedMecefDt =
    rawDt instanceof Date ? rawDt.toISOString() : rawDt ? String(rawDt) : null;

  return (
    <PublicInvoiceViewer
      data={{
        token: resolved.token,
        defaultFormat: resolved.defaultFormat,
        expiresAt: resolved.expiresAt,
        invoice: {
          ...resolved.invoice,
          issue_date: serializedIssueDate,
          mecef: resolved.invoice.mecef
            ? {
                ...resolved.invoice.mecef,
                datetime: serializedMecefDt,
              }
            : null,
        },
      }}
    />
  );
}
