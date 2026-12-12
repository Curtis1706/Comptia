import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";
import { Prisma } from "@prisma/client";

/**
 * GET /api/admin/performance/latency
 * Mesure des percentiles de latence p50/p95/p99, série horaire et taux d'erreurs 5xx.
 * Permission requise : metrics:read
 */
export const GET = withAdmin("metrics:read", async (req: NextRequest) => {
  const url = req.nextUrl;
  const range = url.searchParams.get("range") === "7d" ? "7d" : "24h";

  const durationHours = range === "7d" ? 168 : 24;
  const sinceDate = new Date(Date.now() - durationHours * 60 * 60 * 1000);

  // 1. Calcul global des percentiles et du taux de 5xx via SQL agrégé
  const globalStats = await prisma.$queryRaw<Array<{
    total_requests: bigint | number;
    errors_5xx: bigint | number;
    p50: number | null;
    p95: number | null;
    p99: number | null;
    avg_duration: number | null;
  }>>`
    SELECT
      count(*)::int as total_requests,
      count(*) FILTER (WHERE status >= 500)::int as errors_5xx,
      PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY duration_ms)::int as p50,
      PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_ms)::int as p95,
      PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY duration_ms)::int as p99,
      avg(duration_ms)::int as avg_duration
    FROM "RequestMetric"
    WHERE created_at >= ${sinceDate}
  `;

  const stats = globalStats[0] || {
    total_requests: 0,
    errors_5xx: 0,
    p50: 0,
    p95: 0,
    p99: 0,
    avg_duration: 0,
  };

  const totalRequests = Number(stats.total_requests || 0);
  const errors5xx = Number(stats.errors_5xx || 0);
  const errorRate5xx = totalRequests > 0 ? Number(((errors5xx / totalRequests) * 100).toFixed(2)) : 0;

  // 2. Série temporelle horaire
  const hourlyStats = await prisma.$queryRaw<Array<{
    hour: Date;
    requests_count: bigint | number;
    avg_duration: number | null;
    p95: number | null;
    errors_5xx: bigint | number;
  }>>`
    SELECT
      date_trunc('hour', created_at) as hour,
      count(*)::int as requests_count,
      avg(duration_ms)::int as avg_duration,
      PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_ms)::int as p95,
      count(*) FILTER (WHERE status >= 500)::int as errors_5xx
    FROM "RequestMetric"
    WHERE created_at >= ${sinceDate}
    GROUP BY hour
    ORDER BY hour ASC
  `;

  const timeline = hourlyStats.map((h) => ({
    hour: new Date(h.hour).toISOString(),
    requestsCount: Number(h.requests_count),
    avgDurationMs: Number(h.avg_duration || 0),
    p95Ms: Number(h.p95 || 0),
    errors5xx: Number(h.errors_5xx),
  }));

  return adminSuccessResponse({
    range,
    since: sinceDate.toISOString(),
    global: {
      totalRequests,
      errors5xx,
      errorRate5xx,
      p50: Number(stats.p50 || 0),
      p95: Number(stats.p95 || 0),
      p99: Number(stats.p99 || 0),
      avgDurationMs: Number(stats.avg_duration || 0),
    },
    timeline,
  });
});
