import { NextRequest, NextResponse } from "next/server";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";
import { ApiBillingService } from "@/lib/services/api-billing.service";
import { prisma } from "@/lib/prisma";

function escapeCsvCell(value: unknown): string {
  const s = String(value ?? "");
  if (s.includes(";") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * GET /api/admin/api-billing
 * Cockpit Super-Admin : demandes, clients API, preuves de paiement, releves mensuels (Option A / B) et export CSV.
 */
export const GET = withAdmin("system:read", async (req: NextRequest) => {
  const url = req.nextUrl;
  const tab = url.searchParams.get("tab") || "all";

  if (tab === "summary") {
    const [pendingRequests, pendingPayments] = await Promise.all([
      prisma.apiAccessRequest.count({ where: { status: "pending" } }),
      prisma.apiPaymentProof.count({ where: { status: "pending" } }),
    ]);
    return adminSuccessResponse({
      pending_requests: pendingRequests,
      pending_payments: pendingPayments,
      total_attention: pendingRequests + pendingPayments,
    });
  }

  const data = await ApiBillingService.getCockpitData({
    month: url.searchParams.get("month"),
    q: url.searchParams.get("q"),
    status: url.searchParams.get("status"),
  });

  if (url.searchParams.get("format") === "csv") {
    const rows: string[] = [
      [
        "Mois",
        "Mode",
        "Entite",
        "IFU / Partenaire",
        "Statut",
        "Factures certifiees",
        "Quota inclus",
        "Depassement",
        "Forfait (FCFA)",
        "Frais depassement (FCFA)",
        "Total du (FCFA)",
      ].join(";"),
    ];

    for (const p of data.statements.partner_consolidated) {
      rows.push(
        [
          data.billing_month,
          "Option A - Partenaire",
          p.partner_name,
          `${p.establishments_count} etablissement(s)`,
          "Consolidation",
          p.certified_invoices,
          "-",
          p.overage_invoices,
          p.base_fee_xof,
          p.overage_fee_xof,
          p.total_due_xof,
        ]
          .map(escapeCsvCell)
          .join(";")
      );
      for (const child of p.children) {
        rows.push(
          [
            data.billing_month,
            "Option A - Etablissement",
            child.company.name,
            child.company.ifu,
            child.billing_status,
            child.usage.certified_invoices,
            child.usage.included_quota,
            child.usage.overage_invoices,
            child.usage.base_fee_xof,
            child.usage.overage_fee_xof,
            child.usage.total_due_xof,
          ]
            .map(escapeCsvCell)
            .join(";")
        );
      }
    }

    for (const d of data.statements.direct_establishments) {
      rows.push(
        [
          data.billing_month,
          "Option B - Direct",
          d.name,
          d.ifu,
          d.billing_status,
          d.certified_invoices,
          d.included_quota,
          d.overage_invoices,
          d.base_fee_xof,
          d.overage_fee_xof,
          d.total_due_xof,
        ]
          .map(escapeCsvCell)
          .join(";")
      );
    }

    return new NextResponse("\uFEFF" + rows.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ceilow-api-releve-${data.billing_month}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  return adminSuccessResponse(data);
});
