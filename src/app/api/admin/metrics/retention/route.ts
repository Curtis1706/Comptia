import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";

export const GET = withAdmin(
  "metrics:read",
  async (_req: NextRequest) => {
    try {
      const now = new Date();

      // 1. Récupérer toutes les entreprises non suspendues
      const companies = await prisma.company.findMany({
        where: { is_suspended: false },
        select: {
          id: true,
          created_at: true,
          last_activity_at: true,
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

      // 2. Charger les jours d'activité enregistrés dans CompanyActivityDay
      const activityDays = await prisma.companyActivityDay.findMany({
        where: { company_id: { in: companyIds } },
        select: { company_id: true, day: true },
      });

      const activityMap = new Map<string, Set<string>>();
      for (const a of activityDays) {
        if (!activityMap.has(a.company_id)) {
          activityMap.set(a.company_id, new Set());
        }
        activityMap.get(a.company_id)!.add(a.day);
      }

      // 3. Regrouper par cohorte mensuelle d'inscription
      const cohortMap = new Map<string, typeof companies>();
      for (const c of companies) {
        const cohortKey = c.created_at.toISOString().slice(0, 7); // YYYY-MM
        if (!cohortMap.has(cohortKey)) {
          cohortMap.set(cohortKey, []);
        }
        cohortMap.get(cohortKey)!.push(c);
      }

      const milestones = [
        { label: "J+7", days: 7 },
        { label: "J+30", days: 30 },
        { label: "J+90", days: 90 },
      ];

      const cohorts = Array.from(cohortMap.entries())
        .sort((a, b) => b[0].localeCompare(a[0])) // Tri décroissant (plus récentes en premier)
        .map(([cohort, compList]) => {
          const totalCompanies = compList.length;

          const retentionCells: Record<string, number | null> = {};

          for (const m of milestones) {
            // Vérifier si le jalon est échu pour au moins une partie de la cohorte
            // Fenêtre [Jn-3; Jn+3]
            let elapsedCount = 0;
            let retainedCount = 0;

            for (const c of compList) {
              const regTime = c.created_at.getTime();
              const windowStartTime = regTime + (m.days - 3) * 24 * 3600 * 1000;
              const windowEndTime = regTime + (m.days + 3) * 24 * 3600 * 1000;

              // Si la fenêtre est dans le futur, ce n'est pas encore échu
              if (now.getTime() < windowStartTime) {
                continue;
              }

              elapsedCount++;

              const startDayStr = new Date(windowStartTime).toISOString().slice(0, 10);
              const endDayStr = new Date(windowEndTime).toISOString().slice(0, 10);

              const companyDays = activityMap.get(c.id);
              let hasActivity = false;

              if (companyDays) {
                for (const d of companyDays) {
                  if (d >= startDayStr && d <= endDayStr) {
                    hasActivity = true;
                    break;
                  }
                }
              }

              // Fallback pour données historiques antérieures à CompanyActivityDay
              if (!hasActivity && c.last_activity_at) {
                const actTime = c.last_activity_at.getTime();
                if (actTime >= windowStartTime && actTime <= windowEndTime) {
                  hasActivity = true;
                }
              }

              if (hasActivity) {
                retainedCount++;
              }
            }

            // Cellule non échue strictement à null
            if (elapsedCount === 0) {
              retentionCells[m.label] = null;
            } else {
              retentionCells[m.label] = Math.round((retainedCount / elapsedCount) * 1000) / 10;
            }
          }

          return {
            cohort,
            totalCompanies,
            retention: retentionCells,
          };
        });

      return NextResponse.json({
        success: true,
        data: {
          cohorts,
          milestones: ["J+7", "J+30", "J+90"],
          definition: "Rétention mesurée par au moins un événement d'activité dans la fenêtre [Jn - 3 jours ; Jn + 3 jours] par rapport à la date d'inscription.",
          notice: "Les calculs sont alimentés par la table immuable CompanyActivityDay. Les cellules futures ou non échues sont strictement à null (matrice triangulaire).",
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
