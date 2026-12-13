import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { errorResponse, handlePrismaError } from "@/lib/api-response";
import { calculateVatForPeriod } from "@/lib/accounting";
import { renderReactPdfToBuffer } from "@/lib/services/pdf.service";
import { VatDeclarationPDF } from "@/lib/pdf-templates/VatDeclarationPDF";
import { logAction } from "@/lib/audit";

export const maxDuration = 60;

/**
 * GET /api/vat/preview/pdf?period_start=...&period_end=...&type=monthly|quarterly
 * Genere l'imprime preparatoire TVA DGI en PDF pour une periode donnee.
 */
export async function GET(req: Request) {
  const permCheck = await requirePermission(req, "vat_declarations", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const { searchParams } = new URL(req.url);
    const startStr = searchParams.get("period_start");
    const endStr = searchParams.get("period_end");
    const type = searchParams.get("type") === "quarterly" ? "quarterly" : "monthly";

    if (!startStr || !endStr) {
      return errorResponse("Periode manquante", 400);
    }

    const start = new Date(startStr);
    const end = new Date(endStr);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return errorResponse("Dates de periode invalides", 400);
    }

    const [company, vat] = await Promise.all([
      prisma.company.findUnique({
        where: { id: user.company_id },
        select: { name: true, ifu: true, rccm: true, address: true, city: true, tax_regime: true },
      }),
      calculateVatForPeriod(prisma, user.company_id, start, end),
    ]);

    const deadlineDate = new Date(end.getFullYear(), end.getMonth() + 1, 15);

    const buffer = await renderReactPdfToBuffer(
      VatDeclarationPDF({
        company: company || { name: "Entreprise" },
        declaration: {
          period_start: start,
          period_end: end,
          declaration_type: type,
          ca_ht: vat.ca_ht,
          vat_collected: vat.vat_collected,
          purchases_ht: vat.purchases_ht,
          vat_deductible: vat.vat_deductible,
          vat_due: vat.vat_due,
          penalty_amount: 0,
          deadline_date: deadlineDate,
          status: "draft",
        },
      })
    );

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "EXPORT",
      resource: "VatPreview",
      resource_id: `${startStr}_${endStr}`,
    });

    const period = start.toISOString().slice(0, 7);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="imprime-tva-${period}.pdf"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/vat/preview/pdf]", err);
    return handlePrismaError(err);
  }
}
