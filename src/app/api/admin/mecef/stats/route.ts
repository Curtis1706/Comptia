import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { MecefStatsQuerySchema } from "@/lib/admin/mecef-validators";
import { getMecefConfig } from "@/lib/mecef";

/**
 * GET /api/admin/mecef/stats
 * Statistiques globales e-MECeF, distribution horaire, taux de rejet et connectivité DGI.
 * Permission requise : mecef:read
 */
export const GET = withAdmin("mecef:read", async (req: NextRequest) => {
  const url = new URL(req.url);
  const rawRange = url.searchParams.get("range") || "24h";

  const parseResult = MecefStatsQuerySchema.safeParse({ range: rawRange });
  if (!parseResult.success) {
    return adminErrorResponse("Paramètre range invalide (24h ou 7d)", 400);
  }

  const { range } = parseResult.data;
  const now = new Date();
  const rangeDurationMs = range === "7d" ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const startTime = new Date(now.getTime() - rangeDurationMs);

  // 1. Compteurs de flux sur les factures émises sur la période (hors locataires sandbox)
  const [normalizedCount, awaitingCount, failedCount, totalInvoicesPeriod] = await Promise.all([
    prisma.invoice.count({
      where: {
        created_at: { gte: startTime },
        mecef_status: "normalized",
        company: { is_sandbox_tenant: false },
      },
    }),
    prisma.invoice.count({
      where: {
        created_at: { gte: startTime },
        mecef_status: "awaiting_manual_normalization",
        company: { is_sandbox_tenant: false },
      },
    }),
    prisma.invoice.count({
      where: {
        created_at: { gte: startTime },
        mecef_status: "verification_failed",
        company: { is_sandbox_tenant: false },
      },
    }),
    prisma.invoice.count({
      where: {
        created_at: { gte: startTime },
        company: { is_sandbox_tenant: false },
      },
    }),
  ]);

  // 2. Taux de rejet DGI calculé sur les MecefLog
  const mecefLogsPeriod = await prisma.mecefLog.findMany({
    where: {
      created_at: { gte: startTime },
      company: { is_sandbox_tenant: false },
    },
    select: {
      id: true,
      company_id: true,
      http_status: true,
      created_at: true,
    },
  });

  const totalLogs = mecefLogsPeriod.length;
  const failedLogs = mecefLogsPeriod.filter((l) => l.http_status !== 200).length;
  const globalRejectRate =
    totalLogs > 0 ? Number(((failedLogs / totalLogs) * 100).toFixed(2)) : null;

  // 3. Distribution horaire (24 buckets)
  const bucketsCount = range === "7d" ? 7 : 24;
  const bucketDurationMs = rangeDurationMs / bucketsCount;
  const hourlyBuckets = Array.from({ length: bucketsCount }, (_, i) => {
    const bucketStart = new Date(startTime.getTime() + i * bucketDurationMs);
    const bucketEnd = new Date(startTime.getTime() + (i + 1) * bucketDurationMs);
    const label =
      range === "7d"
        ? bucketStart.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" })
        : `${bucketStart.getHours()}h`;

    const count = mecefLogsPeriod.filter(
      (l) => l.created_at >= bucketStart && l.created_at < bucketEnd
    ).length;

    const failed = mecefLogsPeriod.filter(
      (l) => l.created_at >= bucketStart && l.created_at < bucketEnd && l.http_status !== 200
    ).length;

    return {
      hour: label,
      total: count,
      failed,
    };
  });

  // 4. Top 10 entreprises par taux de rejet (seuil minimal >= 5 appels pour éviter le bruit)
  const companyLogsMap = new Map<string, { total: number; failed: number }>();
  for (const l of mecefLogsPeriod) {
    const current = companyLogsMap.get(l.company_id) || { total: 0, failed: 0 };
    current.total += 1;
    if (l.http_status !== 200) current.failed += 1;
    companyLogsMap.set(l.company_id, current);
  }

  const qualifiedCompanyIds = Array.from(companyLogsMap.entries())
    .filter(([_, stats]) => stats.total >= 5)
    .map(([cid, stats]) => ({
      companyId: cid,
      total: stats.total,
      failed: stats.failed,
      rejectRate: Number(((stats.failed / stats.total) * 100).toFixed(2)),
    }))
    .sort((a, b) => b.rejectRate - a.rejectRate)
    .slice(0, 10);

  const qualifiedCompanyDetails = await prisma.company.findMany({
    where: { id: { in: qualifiedCompanyIds.map((c) => c.companyId) } },
    select: { id: true, name: true, ifu: true },
  });

  const topRejectCompanies = qualifiedCompanyIds.map((q) => {
    const comp = qualifiedCompanyDetails.find((c) => c.id === q.companyId);
    return {
      company_id: q.companyId,
      name: comp?.name || "Entreprise",
      ifu: comp?.ifu || "—",
      total_calls: q.total,
      failed_calls: q.failed,
      reject_rate: q.rejectRate,
    };
  });

  // 5. Statut de connectivité DGI par entreprise
  const companiesWithMecef = await prisma.company.findMany({
    where: { is_suspended: false },
    take: 50,
    orderBy: { last_activity_at: "desc" },
    select: {
      id: true,
      name: true,
      ifu: true,
      mecef_nim_configured: true,
      last_activity_at: true,
    },
  });

  const mecefConfig = getMecefConfig();
  const tokenActive = Boolean(mecefConfig.token || mecefConfig.mode === "simulation");

  const connectivity = companiesWithMecef.map((c) => {
    const rawNim = c.mecef_nim_configured;
    const maskedNim = rawNim
      ? rawNim.length > 4
        ? `****${rawNim.slice(-4)}`
        : "****"
      : null;

    return {
      id: c.id,
      name: c.name,
      ifu: c.ifu,
      nim_masked: maskedNim,
      mode: mecefConfig.mode,
      token_valid: tokenActive,
      configured: Boolean(c.mecef_nim_configured),
      last_activity_at: c.last_activity_at.toISOString(),
    };
  });

  return adminSuccessResponse({
    range,
    flows: {
      normalized: normalizedCount,
      awaiting_manual_normalization: awaitingCount,
      verification_failed: failedCount,
      total_period: totalInvoicesPeriod,
    },
    global_reject_rate: globalRejectRate,
    hourly_distribution: hourlyBuckets,
    top_reject_companies: topRejectCompanies,
    connectivity,
  });
});
