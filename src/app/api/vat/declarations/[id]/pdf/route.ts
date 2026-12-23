import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { errorResponse, handlePrismaError } from "@/lib/api-response";
import { renderReactPdfToBuffer } from "@/lib/services/pdf.service";
import { VatDeclarationPDF } from "@/lib/pdf-templates/VatDeclarationPDF";
import { logAction } from "@/lib/audit";

export const maxDuration = 60;

/**
 * GET /api/vat/declarations/[id]/pdf
 * Genere le PDF d'une declaration TVA enregistree.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const permCheck = await requirePermission(req, "vat_declarations", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const declaration = await prisma.vatDeclaration.findFirst({
      where: { id, company_id: user.company_id },
      include: {
        company: {
          select: { name: true, ifu: true, rccm: true, address: true, city: true, tax_regime: true },
        },
      },
    });

    if (!declaration) {
      return errorResponse("Declaration TVA introuvable", 404);
    }

    const buffer = await renderReactPdfToBuffer(
      VatDeclarationPDF({
        company: declaration.company,
        declaration: {
          id: declaration.id,
          period_start: declaration.period_start,
          period_end: declaration.period_end,
          declaration_type: declaration.declaration_type,
          ca_ht: Number(declaration.ca_ht),
          vat_collected: Number(declaration.vat_collected),
          purchases_ht: Number(declaration.purchases_ht),
          vat_deductible: Number(declaration.vat_deductible),
          vat_due: Number(declaration.vat_due),
          penalty_amount: Number(declaration.penalty_amount),
          deadline_date: declaration.deadline_date,
          status: declaration.status,
          submitted_at: declaration.submitted_at,
        },
      })
    );

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "EXPORT",
      resource: "VatDeclaration",
      resource_id: declaration.id,
    });

    const period = declaration.period_start.toISOString().slice(0, 7);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="declaration-tva-${period}.pdf"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/vat/declarations/[id]/pdf]", err);
    return handlePrismaError(err);
  }
}
