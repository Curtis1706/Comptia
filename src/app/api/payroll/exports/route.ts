import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { errorResponse, handlePrismaError } from "@/lib/api-response";
import { logAction } from "@/lib/audit";

/**
 * GET /api/payroll/exports?month=12&year=2026&type=cnss|ipts&format=xlsx|csv
 * Exporte l'etat declaratif CNSS ou IPTS/VPS de la periode depuis les bulletins reels.
 */
export async function GET(req: Request) {
  const permCheck = await requirePermission(req, "payroll", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const { searchParams } = new URL(req.url);
    const month = parseInt(searchParams.get("month") || String(new Date().getMonth() + 1), 10);
    const year = parseInt(searchParams.get("year") || String(new Date().getFullYear()), 10);
    const type = searchParams.get("type") === "ipts" ? "ipts" : "cnss";
    const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";

    if (isNaN(month) || month < 1 || month > 12 || isNaN(year) || year < 2000 || year > 2100) {
      return errorResponse("Periode (mois/annee) invalide", 400);
    }

    const [company, payrolls] = await Promise.all([
      prisma.company.findUnique({
        where: { id: user.company_id },
        select: { name: true, ifu: true, rccm: true },
      }),
      prisma.payroll.findMany({
        where: { company_id: user.company_id, month, year },
        include: { employee: true, lines: true },
        orderBy: { employee: { last_name: "asc" } },
      }),
    ]);

    if (payrolls.length === 0) {
      return errorResponse("Aucun bulletin genere sur cette periode", 404);
    }

    const rows = payrolls.map((p) => {
      const gross = Math.round(Number(p.gross_salary));
      const net = Math.round(Number(p.net_salary));
      const cnssEmp = Math.round(
        Number(p.lines.find((l) => l.type === "deduction" && l.label?.includes("CNSS"))?.amount || 0)
      );
      const cnssPat = Math.round(
        Number(
          p.lines.find((l) => l.type === "employer_contribution" && l.label?.includes("CNSS"))
            ?.amount || 0
        )
      );
      const ipts = Math.round(
        Number(p.lines.find((l) => l.type === "deduction" && l.label?.includes("IPTS"))?.amount || 0)
      );
      const vps = Math.round(
        Number(
          p.lines.find((l) => l.type === "employer_contribution" && l.label?.includes("VPS"))
            ?.amount || 0
        )
      );

      return {
        cnssNumber: p.employee.social_security_number || "-",
        fullName: `${p.employee.last_name} ${p.employee.first_name}`,
        position: p.employee.position,
        contract: p.employee.contract_type,
        gross,
        cnssEmp,
        cnssPat,
        cnssTotal: cnssEmp + cnssPat,
        ipts,
        vps,
        fiscalTotal: ipts + vps,
        net,
      };
    });

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "EXPORT",
      resource: type === "cnss" ? "PayrollCNSS" : "PayrollIPTS",
      resource_id: `${year}-${String(month).padStart(2, "0")}`,
      new_data: { month, year, type, format, count: rows.length },
    });

    const periodSlug = `${year}-${String(month).padStart(2, "0")}`;
    const periodLabel = new Date(year, month - 1).toLocaleDateString("fr-FR", {
      month: "long",
      year: "numeric",
    });

    if (format === "csv") {
      const headers =
        type === "cnss"
          ? ["N° CNSS", "Nom et prenoms", "Poste", "Contrat", "Salaire brut", "CNSS salariale (3,6 %)", "CNSS patronale (15,4 %)", "Total CNSS"]
          : ["Nom et prenoms", "Poste", "Salaire brut", "IPTS retenu", "VPS patronal (4 %)", "Total fiscal (IPTS + VPS)", "Salaire net"];

      const lines = rows.map((r) =>
        type === "cnss"
          ? [r.cnssNumber, r.fullName, r.position, r.contract, r.gross, r.cnssEmp, r.cnssPat, r.cnssTotal]
          : [r.fullName, r.position, r.gross, r.ipts, r.vps, r.fiscalTotal, r.net]
      );

      const csv =
        "\uFEFF" +
        [headers, ...lines]
          .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";"))
          .join("\n");

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="declaration-${type}-${periodSlug}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = "Ceilow";
    const sheet = wb.addWorksheet(type === "cnss" ? "Declaration CNSS" : "Etat IPTS VPS");

    if (type === "cnss") {
      sheet.columns = [
        { header: "N° CNSS", key: "cnssNumber", width: 18 },
        { header: "Nom et prenoms", key: "fullName", width: 28 },
        { header: "Poste", key: "position", width: 22 },
        { header: "Contrat", key: "contract", width: 12 },
        { header: "Salaire brut", key: "gross", width: 16 },
        { header: "CNSS salariale", key: "cnssEmp", width: 18 },
        { header: "CNSS patronale", key: "cnssPat", width: 18 },
        { header: "Total CNSS", key: "cnssTotal", width: 18 },
      ];
      sheet.getRow(1).font = { bold: true };
      rows.forEach((r) => sheet.addRow(r));
      const totalRow = sheet.addRow({
        cnssNumber: "TOTAUX",
        fullName: `${company?.name || "Entreprise"} (${periodLabel})`,
        position: company?.ifu ? `IFU ${company.ifu}` : "",
        contract: "",
        gross: rows.reduce((s, r) => s + r.gross, 0),
        cnssEmp: rows.reduce((s, r) => s + r.cnssEmp, 0),
        cnssPat: rows.reduce((s, r) => s + r.cnssPat, 0),
        cnssTotal: rows.reduce((s, r) => s + r.cnssTotal, 0),
      });
      totalRow.font = { bold: true };
      ["gross", "cnssEmp", "cnssPat", "cnssTotal"].forEach((k) => {
        sheet.getColumn(k).numFmt = "#,##0";
      });
    } else {
      sheet.columns = [
        { header: "Nom et prenoms", key: "fullName", width: 28 },
        { header: "Poste", key: "position", width: 22 },
        { header: "Salaire brut", key: "gross", width: 16 },
        { header: "IPTS retenu", key: "ipts", width: 16 },
        { header: "VPS patronal (4 %)", key: "vps", width: 18 },
        { header: "Total fiscal (IPTS + VPS)", key: "fiscalTotal", width: 22 },
        { header: "Salaire net", key: "net", width: 16 },
      ];
      sheet.getRow(1).font = { bold: true };
      rows.forEach((r) => sheet.addRow(r));
      const totalRow = sheet.addRow({
        fullName: `TOTAUX - ${company?.name || "Entreprise"} (${periodLabel})`,
        position: company?.ifu ? `IFU ${company.ifu}` : "",
        gross: rows.reduce((s, r) => s + r.gross, 0),
        ipts: rows.reduce((s, r) => s + r.ipts, 0),
        vps: rows.reduce((s, r) => s + r.vps, 0),
        fiscalTotal: rows.reduce((s, r) => s + r.fiscalTotal, 0),
        net: rows.reduce((s, r) => s + r.net, 0),
      });
      totalRow.font = { bold: true };
      ["gross", "ipts", "vps", "fiscalTotal", "net"].forEach((k) => {
        sheet.getColumn(k).numFmt = "#,##0";
      });
    }

    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="declaration-${type}-${periodSlug}.xlsx"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/payroll/exports]", err);
    return handlePrismaError(err);
  }
}
