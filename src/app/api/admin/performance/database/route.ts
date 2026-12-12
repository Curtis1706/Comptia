import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";
import { getConnectionPoolStats } from "@/lib/observability/pool-stats";

/**
 * GET /api/admin/performance/database
 * Diagnostic des performances base de données : pool PostgreSQL et requêtes lentes agrégées.
 * Permission requise : metrics:read
 */
export const GET = withAdmin("metrics:read", async () => {
  // 1. Statistiques du pool de connexions PostgreSQL
  const poolStats = await getConnectionPoolStats();

  // 2. Requêtes lentes récentes regroupées par modèle et opération (dernières 24h)
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const slowQueriesAggregated = await prisma.$queryRaw<Array<{
    model: string | null;
    operation: string | null;
    count: bigint | number;
    avg_duration: number | null;
    max_duration: number | null;
  }>>`
    SELECT
      model,
      operation,
      count(*)::int as count,
      avg(duration_ms)::int as avg_duration,
      max(duration_ms)::int as max_duration
    FROM "SlowQuery"
    WHERE created_at >= ${since24h}
    GROUP BY model, operation
    ORDER BY count DESC, max_duration DESC
    LIMIT 20
  `;

  // 3. Les 20 dernières requêtes lentes individuelles
  const recentSlowQueries = await prisma.slowQuery.findMany({
    orderBy: { created_at: "desc" },
    take: 20,
    select: {
      id: true,
      model: true,
      operation: true,
      duration_ms: true,
      route: true,
      created_at: true,
    },
  });

  return adminSuccessResponse({
    pool: poolStats,
    slowQueriesSummary: slowQueriesAggregated.map((row) => ({
      model: row.model || "inconnu",
      operation: row.operation || "inconnu",
      count: Number(row.count),
      avgDurationMs: Number(row.avg_duration || 0),
      maxDurationMs: Number(row.max_duration || 0),
    })),
    recentSlowQueries: recentSlowQueries.map((q) => ({
      id: q.id,
      model: q.model,
      operation: q.operation,
      durationMs: q.duration_ms,
      route: q.route,
      createdAt: q.created_at.toISOString(),
    })),
  });
});
