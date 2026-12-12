import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";

export const GET = withAdmin(
  "metrics:read",
  async (req: NextRequest) => {
    try {
      const { searchParams } = new URL(req.url);
      const rangeDays = Math.max(1, Math.min(365, parseInt(searchParams.get("range") || "30", 10)));
      const sinceDate = new Date(Date.now() - rangeDays * 24 * 3600 * 1000);

      // Entreprises actives = activité dans les rangeDays derniers jours, non suspendues
      const activeCompanies = await prisma.company.findMany({
        where: {
          last_activity_at: { gte: sinceDate },
          is_suspended: false,
        },
        select: { id: true },
      });

      const totalActive = activeCompanies.length;
      const activeIds = activeCompanies.map((c) => c.id);

      if (totalActive === 0) {
        return NextResponse.json({
          success: true,
          data: {
            rangeDays,
            totalActiveCompanies: 0,
            pillars: [],
          },
          error: null,
        });
      }

      // 1. Facturation DGI : ≥ 1 facture créée ou normalisée sur la période
      const invoicingCompanies = await prisma.invoice.groupBy({
        by: ["company_id"],
        where: {
          company_id: { in: activeIds },
          created_at: { gte: sinceDate },
          OR: [
            { mecef_status: "normalized" },
            { status: { in: ["paid", "sent", "viewed"] } },
          ],
        },
      });

      // 2. Comptabilité SYSCOHADA : ≥ 1 écriture postée ou validée sur la période
      const accountingCompanies = await prisma.journalEntry.groupBy({
        by: ["company_id"],
        where: {
          company_id: { in: activeIds },
          created_at: { gte: sinceDate },
          status: { in: ["posted", "validated"] },
        },
      });

      // 3. Déclaration TVA : ≥ 1 déclaration créée sur la période
      const vatCompanies = await prisma.vatDeclaration.groupBy({
        by: ["company_id"],
        where: {
          company_id: { in: activeIds },
          created_at: { gte: sinceDate },
        },
      });

      // 4. Rapprochement bancaire : ≥ 1 transaction rapprochée sur la période
      const statementIds = await prisma.bankStatement.findMany({
        where: {
          company_id: { in: activeIds },
        },
        select: { id: true, company_id: true },
      });
      const statementMap = new Map<string, string>();
      statementIds.forEach((s) => statementMap.set(s.id, s.company_id));

      const reconciledTx = await prisma.bankTransaction.findMany({
        where: {
          statement_id: { in: statementIds.map((s) => s.id) },
          created_at: { gte: sinceDate },
          status: "MATCHED",
        },
        select: { statement_id: true },
      });
      const reconciledCompaniesSet = new Set<string>();
      reconciledTx.forEach((tx) => {
        const cId = statementMap.get(tx.statement_id);
        if (cId) reconciledCompaniesSet.add(cId);
      });

      // 5. Paie CNSS : ≥ 1 bulletin de paie généré sur la période
      const payrollCompanies = await prisma.payroll.groupBy({
        by: ["company_id"],
        where: {
          company_id: { in: activeIds },
          created_at: { gte: sinceDate },
        },
      });

      // 6 Piliers avec définitions strictes
      const pillars = [
        {
          id: "invoicing",
          name: "Facturation DGI (e-MECeF)",
          definition: "Au moins 1 facture normalisée DGI ou transmise sur les 30 derniers jours.",
          activeCount: invoicingCompanies.length,
          ratePercent: Math.round((invoicingCompanies.length / totalActive) * 1000) / 10,
          isMeasurable: true,
        },
        {
          id: "accounting",
          name: "Comptabilité SYSCOHADA",
          definition: "Au moins 1 écriture de journal postée ou validée sur la période.",
          activeCount: accountingCompanies.length,
          ratePercent: Math.round((accountingCompanies.length / totalActive) * 1000) / 10,
          isMeasurable: true,
        },
        {
          id: "vat",
          name: "Déclarations TVA",
          definition: "Au moins 1 déclaration mensuelle ou trimestrielle de TVA générée.",
          activeCount: vatCompanies.length,
          ratePercent: Math.round((vatCompanies.length / totalActive) * 1000) / 10,
          isMeasurable: true,
        },
        {
          id: "reconciliation",
          name: "Rapprochement bancaire / MoMo",
          definition: "Au moins 1 ligne de relevé bancaire ou relevé Mobile Money lettrée et rapprochée.",
          activeCount: reconciledCompaniesSet.size,
          ratePercent: Math.round((reconciledCompaniesSet.size / totalActive) * 1000) / 10,
          isMeasurable: true,
        },
        {
          id: "payroll",
          name: "Paie & Cotisations CNSS",
          definition: "Au moins 1 bulletin de salaire calculé et généré sur la période.",
          activeCount: payrollCompanies.length,
          ratePercent: Math.round((payrollCompanies.length / totalActive) * 1000) / 10,
          isMeasurable: true,
        },
        {
          id: "dsf",
          name: "Liasse Fiscale DSF",
          definition: "Génération de la liasse des états financiers annuels SYSCOHADA.",
          activeCount: 0,
          ratePercent: 0,
          isMeasurable: false,
          notice: "Module liasse en cours de modélisation dans le schéma de données locataire.",
        },
      ];

      return NextResponse.json({
        success: true,
        data: {
          rangeDays,
          totalActiveCompanies: totalActive,
          pillars,
        },
        error: null,
      });
    } catch (err: any) {
      return NextResponse.json(
        { success: false, data: null, error: err.message || "Erreur interne" },
        { status: 500 }
      );
    }
  }
);
