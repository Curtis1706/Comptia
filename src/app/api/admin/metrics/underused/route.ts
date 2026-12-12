import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";

export const GET = withAdmin(
  "metrics:read",
  async (_req: NextRequest) => {
    try {
      const sinceDate = new Date(Date.now() - 30 * 24 * 3600 * 1000);

      // 1. Récupérer toutes les entreprises actives avec leur secteur
      const companies = await prisma.company.findMany({
        where: {
          last_activity_at: { gte: sinceDate },
          is_suspended: false,
        },
        select: {
          id: true,
          sector: true,
        },
      });

      const totalActive = companies.length;
      if (totalActive === 0) {
        return NextResponse.json({
          success: true,
          data: { sectors: [], platformAverages: {} },
          error: null,
        });
      }

      const activeIds = companies.map((c) => c.id);

      // Usage par entreprise pour chaque pilier
      const [invoicingGroups, accountingGroups, vatGroups, statements, payrollGroups] =
        await Promise.all([
          prisma.invoice.groupBy({
            by: ["company_id"],
            where: {
              company_id: { in: activeIds },
              created_at: { gte: sinceDate },
              OR: [
                { mecef_status: "normalized" },
                { status: { in: ["paid", "sent", "viewed"] } },
              ],
            },
          }),
          prisma.journalEntry.groupBy({
            by: ["company_id"],
            where: {
              company_id: { in: activeIds },
              created_at: { gte: sinceDate },
              status: { in: ["posted", "validated"] },
            },
          }),
          prisma.vatDeclaration.groupBy({
            by: ["company_id"],
            where: {
              company_id: { in: activeIds },
              created_at: { gte: sinceDate },
            },
          }),
          prisma.bankStatement.findMany({
            where: { company_id: { in: activeIds } },
            select: { id: true, company_id: true },
          }),
          prisma.payroll.groupBy({
            by: ["company_id"],
            where: {
              company_id: { in: activeIds },
              created_at: { gte: sinceDate },
            },
          }),
        ]);

      // Rapprochement bancaire
      const statementMap = new Map<string, string>();
      statements.forEach((s) => statementMap.set(s.id, s.company_id));

      const reconciledTx = await prisma.bankTransaction.findMany({
        where: {
          statement_id: { in: statements.map((s) => s.id) },
          created_at: { gte: sinceDate },
          status: "MATCHED",
        },
        select: { statement_id: true },
      });
      const reconciledSet = new Set<string>();
      reconciledTx.forEach((tx) => {
        const cId = statementMap.get(tx.statement_id);
        if (cId) reconciledSet.add(cId);
      });

      const invoicingSet = new Set(invoicingGroups.map((g) => g.company_id));
      const accountingSet = new Set(accountingGroups.map((g) => g.company_id));
      const vatSet = new Set(vatGroups.map((g) => g.company_id));
      const payrollSet = new Set(payrollGroups.map((g) => g.company_id));

      // Moyennes plateforme
      const platformAverages = {
        invoicing: Math.round((invoicingSet.size / totalActive) * 1000) / 10,
        accounting: Math.round((accountingSet.size / totalActive) * 1000) / 10,
        vat: Math.round((vatSet.size / totalActive) * 1000) / 10,
        reconciliation: Math.round((reconciledSet.size / totalActive) * 1000) / 10,
        payroll: Math.round((payrollSet.size / totalActive) * 1000) / 10,
      };

      // Grouper par secteur
      const sectorCompaniesMap = new Map<string, typeof companies>();
      for (const c of companies) {
        const sec = c.sector || "autre";
        if (!sectorCompaniesMap.has(sec)) {
          sectorCompaniesMap.set(sec, []);
        }
        sectorCompaniesMap.get(sec)!.push(c);
      }

      const sectorLabels: Record<string, string> = {
        btp: "BTP & Construction",
        commerce: "Commerce & Distribution",
        services: "Services & Conseil",
        transport: "Transport & Logistique",
        hotellerie: "Hôtellerie & Restauration",
        sante: "Santé & Pharmacie",
        education: "Éducation & Formation",
        agriculture: "Agriculture & Agroalimentaire",
        artisanat: "Artisanat & Métiers",
        tech: "Technologie & Digital",
        autre: "Autres secteurs",
      };

      const sectors = Array.from(sectorCompaniesMap.entries())
        .map(([sectorKey, sCompanies]) => {
          const count = sCompanies.length;
          const sIds = sCompanies.map((c) => c.id);

          const invCount = sIds.filter((id) => invoicingSet.has(id)).length;
          const accCount = sIds.filter((id) => accountingSet.has(id)).length;
          const vatCount = sIds.filter((id) => vatSet.has(id)).length;
          const recCount = sIds.filter((id) => reconciledSet.has(id)).length;
          const payCount = sIds.filter((id) => payrollSet.has(id)).length;

          const invRate = Math.round((invCount / count) * 1000) / 10;
          const accRate = Math.round((accCount / count) * 1000) / 10;
          const vatRate = Math.round((vatCount / count) * 1000) / 10;
          const recRate = Math.round((recCount / count) * 1000) / 10;
          const payRate = Math.round((payCount / count) * 1000) / 10;

          return {
            sectorKey,
            sectorLabel: sectorLabels[sectorKey] || sectorKey,
            companyCount: count,
            pillars: {
              invoicing: {
                rate: invRate,
                gap: Math.round((invRate - platformAverages.invoicing) * 10) / 10,
                isUnderused: invRate - platformAverages.invoicing <= -20.0,
              },
              accounting: {
                rate: accRate,
                gap: Math.round((accRate - platformAverages.accounting) * 10) / 10,
                isUnderused: accRate - platformAverages.accounting <= -20.0,
              },
              vat: {
                rate: vatRate,
                gap: Math.round((vatRate - platformAverages.vat) * 10) / 10,
                isUnderused: vatRate - platformAverages.vat <= -20.0,
              },
              reconciliation: {
                rate: recRate,
                gap: Math.round((recRate - platformAverages.reconciliation) * 10) / 10,
                isUnderused: recRate - platformAverages.reconciliation <= -20.0,
              },
              payroll: {
                rate: payRate,
                gap: Math.round((payRate - platformAverages.payroll) * 10) / 10,
                isUnderused: payRate - platformAverages.payroll <= -20.0,
              },
            },
          };
        })
        .sort((a, b) => b.companyCount - a.companyCount);

      return NextResponse.json({
        success: true,
        data: {
          sectors,
          platformAverages,
          underusedThresholdGap: -20.0,
          notice: "Un pilier est signalé sous-utilisé (isUnderused: true) dès lors que son taux d'adoption sectoriel accuse un retard de plus de 20 points par rapport à la moyenne globale.",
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
