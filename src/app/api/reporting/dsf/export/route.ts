import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { errorResponse, handlePrismaError } from "@/lib/api-response";
import { generateFullDsfReport } from "@/lib/dsf";
import { renderReactPdfToBuffer } from "@/lib/services/pdf.service";
import { DsfPDF } from "@/lib/pdf-templates/DsfPDF";
import { logAction } from "@/lib/audit";

export const maxDuration = 60;

/**
 * GET /api/reporting/dsf/export?fiscal_year=2026&format=pdf|xlsx
 * Exporte la DSF SYSCOHADA (Bilan, SIG, TAFIRE) en PDF ou Excel (.xlsx).
 */
export async function GET(req: Request) {
  const permCheck = await requirePermission(req, "dsf", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const { searchParams } = new URL(req.url);
    const yearParam = searchParams.get("fiscal_year") || searchParams.get("year");
    const fiscalYear = yearParam ? parseInt(yearParam, 10) : new Date().getFullYear();
    const format = searchParams.get("format") === "xlsx" ? "xlsx" : "pdf";

    if (isNaN(fiscalYear) || fiscalYear < 2000 || fiscalYear > 2100) {
      return errorResponse("Exercice fiscal invalide", 400);
    }

    const [company, report] = await Promise.all([
      prisma.company.findUnique({
        where: { id: user.company_id },
        select: { name: true, ifu: true, rccm: true, address: true, city: true },
      }),
      generateFullDsfReport(prisma, user.company_id, fiscalYear),
    ]);

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "EXPORT",
      resource: "DSF",
      resource_id: String(fiscalYear),
      new_data: { fiscal_year: fiscalYear, format },
    });

    if (format === "xlsx") {
      const wb = new ExcelJS.Workbook();
      wb.creator = "Ceilow";
      wb.created = new Date();

      const bilanSheet = wb.addWorksheet("Bilan SYSCOHADA");
      bilanSheet.columns = [
        { header: "Rubrique", key: "label", width: 46 },
        { header: "Detail", key: "detail", width: 38 },
        { header: "Montant (F CFA)", key: "amount", width: 22 },
      ];
      bilanSheet.getRow(1).font = { bold: true };
      bilanSheet.addRow({
        label: `Entreprise : ${company?.name || "Entreprise"}`,
        detail: `IFU : ${company?.ifu || "-"} | Exercice ${fiscalYear}`,
        amount: "",
      });
      bilanSheet.addRow({ label: "ACTIF (Emplois)", detail: "", amount: "" }).font = { bold: true };
      bilanSheet.addRow({
        label: "Actif immobilise (Classe 2)",
        detail: `Brut ${Math.round(report.bilan.actif.actifImmobilise.brut)} / Amort ${Math.round(report.bilan.actif.actifImmobilise.amortissements)}`,
        amount: Math.round(report.bilan.actif.actifImmobilise.net),
      });
      bilanSheet.addRow({
        label: "Actif circulant (Classes 3 et 4)",
        detail: `Brut ${Math.round(report.bilan.actif.actifCirculant.brut)} / Depr ${Math.round(report.bilan.actif.actifCirculant.depreciations)}`,
        amount: Math.round(report.bilan.actif.actifCirculant.net),
      });
      bilanSheet.addRow({
        label: "Tresorerie-Actif (Classe 5)",
        detail: "Banques, caisses, Mobile Money",
        amount: Math.round(report.bilan.actif.tresorerieActif.montant),
      });
      bilanSheet.addRow({
        label: "TOTAL ACTIF",
        detail: "",
        amount: Math.round(report.bilan.actif.totalActif),
      }).font = { bold: true };

      bilanSheet.addRow({ label: "PASSIF (Ressources)", detail: "", amount: "" }).font = { bold: true };
      bilanSheet.addRow({
        label: "Capitaux propres (Classe 1)",
        detail: `Dont resultat net : ${Math.round(report.bilan.equilibre.resultatNetExercice)}`,
        amount: Math.round(report.bilan.passif.capitauxPropres.montant),
      });
      bilanSheet.addRow({
        label: "Dettes financieres (16, 17, 19)",
        detail: "",
        amount: Math.round(report.bilan.passif.dettesFinancieres.montant),
      });
      bilanSheet.addRow({
        label: "Passif circulant (Classe 4)",
        detail: "",
        amount: Math.round(report.bilan.passif.passifCirculant.montant),
      });
      bilanSheet.addRow({
        label: "Tresorerie-Passif (Compte 56)",
        detail: "",
        amount: Math.round(report.bilan.passif.tresoreriePassif.montant),
      });
      bilanSheet.addRow({
        label: "TOTAL PASSIF",
        detail: report.bilan.equilibre.estEquilibre
          ? "Bilan equilibre"
          : `Ecart : ${Math.round(report.bilan.equilibre.difference)}`,
        amount: Math.round(report.bilan.passif.totalPassif),
      }).font = { bold: true };
      bilanSheet.getColumn("amount").numFmt = "#,##0";

      const sigSheet = wb.addWorksheet("Compte de Resultat SIG");
      sigSheet.columns = [
        { header: "Code", key: "code", width: 16 },
        { header: "Libelle", key: "label", width: 52 },
        { header: "Montant (F CFA)", key: "montant", width: 22 },
      ];
      sigSheet.getRow(1).font = { bold: true };
      for (const row of report.compteResultat.sigDetails) {
        const added = sigSheet.addRow({
          code: row.code,
          label: row.label,
          montant: Math.round(row.montant),
        });
        if (row.isTotal || row.isSubtotal) added.font = { bold: true };
      }
      sigSheet.getColumn("montant").numFmt = "#,##0";

      const tafireSheet = wb.addWorksheet("TAFIRE");
      tafireSheet.columns = [
        { header: "Indicateur", key: "label", width: 46 },
        { header: "Montant (F CFA)", key: "montant", width: 22 },
      ];
      tafireSheet.getRow(1).font = { bold: true };
      tafireSheet.addRows([
        { label: "Capacite d'Autofinancement (CAF)", montant: Math.round(report.tafire.caf) },
        { label: "Variation du BFR", montant: Math.round(report.tafire.variationBFR) },
        { label: "Flux de tresorerie d'exploitation", montant: Math.round(report.tafire.fluxTresorerieExploitation) },
        { label: "Flux d'investissements", montant: Math.round(report.tafire.investissements) },
        { label: "Flux de financements", montant: Math.round(report.tafire.financements) },
        { label: "Variation de tresorerie nette", montant: Math.round(report.tafire.variationTresorerieNette) },
      ]);
      tafireSheet.getColumn("montant").numFmt = "#,##0";

      const xlsxArrayBuffer = await wb.xlsx.writeBuffer();
      const buffer = Buffer.from(xlsxArrayBuffer);
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="DSF-SYSCOHADA-${fiscalYear}.xlsx"`,
          "Content-Length": String(buffer.length),
          "Cache-Control": "no-store",
        },
      });
    }

    const pdfBuffer = await renderReactPdfToBuffer(
      DsfPDF({
        report,
        company: company || { name: "Entreprise" },
      })
    );

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="DSF-SYSCOHADA-${fiscalYear}.pdf"`,
        "Content-Length": String(pdfBuffer.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/reporting/dsf/export]", err);
    return handlePrismaError(err);
  }
}
