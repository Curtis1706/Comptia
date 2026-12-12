import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";

function computeMedian(numbers: number[]): number {
  if (numbers.length === 0) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? Math.round(sorted[mid] * 10) / 10
    : Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
}

export const GET = withAdmin(
  "metrics:read",
  async (_req: NextRequest) => {
    try {
      // 1. Récupérer toutes les entreprises avec leurs premières dates clés
      const companies = await prisma.company.findMany({
        where: { is_suspended: false },
        select: {
          id: true,
          created_at: true,
        },
        orderBy: { created_at: "asc" },
      });

      if (companies.length === 0) {
        return NextResponse.json({
          success: true,
          data: { cohorts: [] },
          error: null,
        });
      }

      const companyIds = companies.map((c) => c.id);

      // Première facture par entreprise
      const firstInvoices = await prisma.invoice.groupBy({
        by: ["company_id"],
        where: {
          company_id: { in: companyIds },
          OR: [
            { mecef_status: "normalized" },
            { status: { in: ["paid", "sent", "viewed"] } },
          ],
        },
        _min: { created_at: true },
      });
      const firstInvoiceMap = new Map<string, Date>();
      firstInvoices.forEach((i) => {
        if (i._min.created_at) firstInvoiceMap.set(i.company_id, i._min.created_at);
      });

      // Premier rapprochement bancaire
      const statements = await prisma.bankStatement.findMany({
        where: { company_id: { in: companyIds } },
        select: { id: true, company_id: true },
      });
      const statementCompanyMap = new Map<string, string>();
      statements.forEach((s) => statementCompanyMap.set(s.id, s.company_id));

      const firstReconciled = await prisma.bankTransaction.groupBy({
        by: ["statement_id"],
        where: {
          statement_id: { in: statements.map((s) => s.id) },
          status: "MATCHED",
        },
        _min: { created_at: true },
      });
      const firstReconciledMap = new Map<string, Date>();
      firstReconciled.forEach((r) => {
        const cId = statementCompanyMap.get(r.statement_id);
        if (cId && r._min.created_at) {
          const current = firstReconciledMap.get(cId);
          if (!current || r._min.created_at < current) {
            firstReconciledMap.set(cId, r._min.created_at);
          }
        }
      });

      // Première déclaration TVA
      const firstVats = await prisma.vatDeclaration.groupBy({
        by: ["company_id"],
        where: {
          company_id: { in: companyIds },
          status: { in: ["submitted", "accepted"] },
        },
        _min: { created_at: true },
      });
      const firstVatMap = new Map<string, Date>();
      firstVats.forEach((v) => {
        if (v._min.created_at) firstVatMap.set(v.company_id, v._min.created_at);
      });

      // Grouper par cohorte de mois d'inscription (YYYY-MM)
      type CohortData = {
        cohort: string; // YYYY-MM
        totalRegistered: number;
        step1Count: number; // Inscription
        step2Count: number; // Première facture
        step3Count: number; // Premier rapprochement
        step4Count: number; // Première TVA validée
        delaysStep1To2Days: number[];
        delaysStep2To3Days: number[];
        delaysStep3To4Days: number[];
      };

      const cohortMap = new Map<string, CohortData>();

      for (const comp of companies) {
        const cohortKey = comp.created_at.toISOString().slice(0, 7);
        if (!cohortMap.has(cohortKey)) {
          cohortMap.set(cohortKey, {
            cohort: cohortKey,
            totalRegistered: 0,
            step1Count: 0,
            step2Count: 0,
            step3Count: 0,
            step4Count: 0,
            delaysStep1To2Days: [],
            delaysStep2To3Days: [],
            delaysStep3To4Days: [],
          });
        }

        const cData = cohortMap.get(cohortKey)!;
        cData.totalRegistered++;
        cData.step1Count++;

        const invoiceDate = firstInvoiceMap.get(comp.id);
        const reconDate = firstReconciledMap.get(comp.id);
        const vatDate = firstVatMap.get(comp.id);

        if (invoiceDate) {
          cData.step2Count++;
          const diffDays = Math.max(0, (invoiceDate.getTime() - comp.created_at.getTime()) / (1000 * 3600 * 24));
          cData.delaysStep1To2Days.push(diffDays);
        }

        if (reconDate) {
          cData.step3Count++;
          if (invoiceDate) {
            const diffDays = Math.max(0, (reconDate.getTime() - invoiceDate.getTime()) / (1000 * 3600 * 24));
            cData.delaysStep2To3Days.push(diffDays);
          }
        }

        if (vatDate) {
          cData.step4Count++;
          if (reconDate) {
            const diffDays = Math.max(0, (vatDate.getTime() - reconDate.getTime()) / (1000 * 3600 * 24));
            cData.delaysStep3To4Days.push(diffDays);
          }
        }
      }

      const cohorts = Array.from(cohortMap.values())
        .sort((a, b) => b.cohort.localeCompare(a.cohort))
        .map((c) => {
          const s1 = c.step1Count;
          const s2 = c.step2Count;
          const s3 = c.step3Count;
          const s4 = c.step4Count;

          return {
            cohort: c.cohort,
            registeredCount: s1,
            steps: [
              {
                stepNumber: 1,
                name: "Inscription",
                count: s1,
                conversionFromRegistration: 100,
                conversionFromPrevious: 100,
                medianDelayDays: 0,
              },
              {
                stepNumber: 2,
                name: "Première facture certifiée",
                count: s2,
                conversionFromRegistration: s1 > 0 ? Math.round((s2 / s1) * 1000) / 10 : 0,
                conversionFromPrevious: s1 > 0 ? Math.round((s2 / s1) * 1000) / 10 : 0,
                medianDelayDays: computeMedian(c.delaysStep1To2Days),
              },
              {
                stepNumber: 3,
                name: "Premier relevé rapproché",
                count: s3,
                conversionFromRegistration: s1 > 0 ? Math.round((s3 / s1) * 1000) / 10 : 0,
                conversionFromPrevious: s2 > 0 ? Math.round((s3 / s2) * 1000) / 10 : 0,
                medianDelayDays: computeMedian(c.delaysStep2To3Days),
              },
              {
                stepNumber: 4,
                name: "Première déclaration TVA validée",
                count: s4,
                conversionFromRegistration: s1 > 0 ? Math.round((s4 / s1) * 1000) / 10 : 0,
                conversionFromPrevious: s3 > 0 ? Math.round((s4 / s3) * 1000) / 10 : 0,
                medianDelayDays: computeMedian(c.delaysStep3To4Days),
              },
            ],
          };
        });

      return NextResponse.json({
        success: true,
        data: {
          cohorts,
          definitions: {
            step1: "Création du compte entreprise locataire dans la base.",
            step2: "Au moins une facture normalisée e-MECeF ou émise par l'entreprise.",
            step3: "Au moins une ligne de relevé bancaire associée et lettrée en comptabilité.",
            step4: "Au moins une déclaration de TVA soumise ou acceptée par les services fiscaux.",
          },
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
