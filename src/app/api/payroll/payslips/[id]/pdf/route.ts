import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { errorResponse, handlePrismaError } from "@/lib/api-response";
import { renderReactPdfToBuffer } from "@/lib/services/pdf.service";
import { PayslipPDF } from "@/lib/pdf-templates/PayslipPDF";
import { logAction } from "@/lib/audit";

export const maxDuration = 60;

/**
 * GET /api/payroll/payslips/[id]/pdf
 * Genere et renvoie le bulletin de paie individuel au format PDF (A4).
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const permCheck = await requirePermission(req, "payroll", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const payslip = await prisma.payroll.findFirst({
      where: { id, company_id: user.company_id },
      include: {
        employee: true,
        lines: true,
        company: {
          select: { name: true, address: true, city: true, ifu: true, rccm: true },
        },
      },
    });

    if (!payslip) {
      return errorResponse("Bulletin de paie introuvable", 404);
    }

    const buffer = await renderReactPdfToBuffer(
      PayslipPDF({ payslip, company: payslip.company })
    );

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "EXPORT",
      resource: "Payroll",
      resource_id: payslip.id,
      new_data: { month: payslip.month, year: payslip.year },
    });

    const empSlug = `${payslip.employee.first_name}-${payslip.employee.last_name}`
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-");
    const period = `${payslip.year}-${String(payslip.month).padStart(2, "0")}`;
    const disposition =
      new URL(req.url).searchParams.get("preview") === "1" ? "inline" : "attachment";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="bulletin-${empSlug}-${period}.pdf"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/payroll/payslips/[id]/pdf]", err);
    return handlePrismaError(err);
  }
}
