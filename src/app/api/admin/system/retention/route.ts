import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminPermission } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { LogLevel } from "@prisma/client";

/**
 * POST /api/admin/system/retention
 * Exécution de la politique de rétention et purge des données d'observabilité.
 * Sécurisé par Authorization: Bearer ${CRON_SECRET} ou session super_admin avec permission system:write.
 *
 * Rétention Ceilow :
 * - AppLog : 30 jours (critical : 90 jours)
 * - RequestMetric : agrégé dans RequestMetricHourly après 7 jours, puis RequestMetricHourly conservé 90 jours
 * - SlowQuery : 14 jours
 * - ErrorOccurrence : 90 jours
 * - ErrorGroup : conservés indéfiniment
 * - MecefLog : JAMAIS purgé (obligation fiscale)
 * - AdminAuditLog : JAMAIS purgé (piste d'audit légale)
 */
export async function POST(req: NextRequest) {
  // 1. Contrôle d'accès : Bearer token CRON_SECRET ou session Super-Admin
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET || "ceilow_retention_dev_secret";
  const isCronAuthorized = authHeader === `Bearer ${cronSecret}`;

  if (!isCronAuthorized) {
    try {
      await requireAdminPermission("system:write", req);
    } catch {
      return adminErrorResponse(
        "Accès non autorisé : en-tête CRON_SECRET valide ou permission system:write requise.",
        403
      );
    }
  }

  const now = new Date();
  const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const date7d = daysAgo(7);
  const date14d = daysAgo(14);
  const date30d = daysAgo(30);
  const date90d = daysAgo(90);

  // 2. Rétention AppLog
  // - Ordinaires (info, warning, error) : > 30 jours
  // - Critical : > 90 jours
  const [deletedNormalAppLogs, deletedCriticalAppLogs] = await Promise.all([
    prisma.appLog.deleteMany({
      where: {
        created_at: { lt: date30d },
        level: { not: LogLevel.critical },
      },
    }),
    prisma.appLog.deleteMany({
      where: {
        created_at: { lt: date90d },
        level: LogLevel.critical,
      },
    }),
  ]);
  const deletedAppLogs = deletedNormalAppLogs.count + deletedCriticalAppLogs.count;

  // 3. Agrégation de RequestMetric > 7 jours vers RequestMetricHourly avant purge
  // On regroupe par route et créneau horaire
  const metricsToAggregate = await prisma.$queryRaw<Array<{
    route: string;
    bucket_hour: Date;
    count: bigint | number;
    p50_ms: number | null;
    p95_ms: number | null;
    p99_ms: number | null;
    max_ms: number | null;
  }>>`
    SELECT
      route,
      date_trunc('hour', created_at) as bucket_hour,
      count(*)::int as count,
      PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY duration_ms)::int as p50_ms,
      PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_ms)::int as p95_ms,
      PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY duration_ms)::int as p99_ms,
      max(duration_ms)::int as max_ms
    FROM "RequestMetric"
    WHERE created_at < ${date7d}
    GROUP BY route, date_trunc('hour', created_at)
  `;

  let aggregatedHourlyMetrics = 0;
  for (const m of metricsToAggregate) {
    try {
      await prisma.requestMetricHourly.upsert({
        where: {
          route_bucket_hour: {
            route: m.route,
            bucket_hour: new Date(m.bucket_hour),
          },
        },
        create: {
          route: m.route,
          bucket_hour: new Date(m.bucket_hour),
          count: Number(m.count),
          p50_ms: Number(m.p50_ms || 0),
          p95_ms: Number(m.p95_ms || 0),
          p99_ms: Number(m.p99_ms || 0),
          max_ms: Number(m.max_ms || 0),
        },
        update: {
          count: Number(m.count),
          p50_ms: Number(m.p50_ms || 0),
          p95_ms: Number(m.p95_ms || 0),
          p99_ms: Number(m.p99_ms || 0),
          max_ms: Number(m.max_ms || 0),
        },
      });
      aggregatedHourlyMetrics++;
    } catch {
      // Ignorer les erreurs d'upsert ponctuelles
    }
  }

  // Purge des RequestMetric bruts > 7 jours
  const deletedRawRequestMetrics = await prisma.requestMetric.deleteMany({
    where: { created_at: { lt: date7d } },
  });

  // Purge des RequestMetricHourly > 90 jours
  const deletedHourlyMetrics = await prisma.requestMetricHourly.deleteMany({
    where: { bucket_hour: { lt: date90d } },
  });

  // 4. Rétention SlowQuery : > 14 jours
  const deletedSlowQueries = await prisma.slowQuery.deleteMany({
    where: { created_at: { lt: date14d } },
  });

  // 5. Rétention ErrorOccurrence : > 90 jours
  const deletedErrorOccurrences = await prisma.errorOccurrence.deleteMany({
    where: { created_at: { lt: date90d } },
  });

  return adminSuccessResponse({
    deletedAppLogs,
    deletedRawRequestMetrics: deletedRawRequestMetrics.count,
    aggregatedHourlyMetrics,
    deletedHourlyMetrics: deletedHourlyMetrics.count,
    deletedSlowQueries: deletedSlowQueries.count,
    deletedErrorOccurrences: deletedErrorOccurrences.count,
    mecefLogsPreserved: true,
    adminAuditLogsPreserved: true,
    executedAt: now.toISOString(),
  });
}
