import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";

/**
 * GET /api/admin/performance/slowest
 * Top 10 des routes les plus lentes par p95 avec histogramme de distribution en 5 buckets.
 * Permission requise : metrics:read
 */
export const GET = withAdmin("metrics:read", async (req: NextRequest) => {
  const url = req.nextUrl;
  const range = url.searchParams.get("range") === "7d" ? "7d" : "24h";
  const durationHours = range === "7d" ? 168 : 24;
  const sinceDate = new Date(Date.now() - durationHours * 60 * 60 * 1000);

  // Requête SQL pour extraire le top 10 des routes par p95 avec distribution en 5 buckets
  const slowestRoutes = await prisma.$queryRaw<Array<{
    route: string;
    method: string;
    total_calls: bigint | number;
    avg_duration: number | null;
    p95: number | null;
    max_duration: number | null;
    bucket_under_100: bigint | number;
    bucket_100_300: bigint | number;
    bucket_300_1000: bigint | number;
    bucket_1000_3000: bigint | number;
    bucket_over_3000: bigint | number;
  }>>`
    SELECT
      route,
      method,
      count(*)::int as total_calls,
      avg(duration_ms)::int as avg_duration,
      PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_ms)::int as p95,
      max(duration_ms)::int as max_duration,
      count(*) FILTER (WHERE duration_ms < 100)::int as bucket_under_100,
      count(*) FILTER (WHERE duration_ms >= 100 AND duration_ms < 300)::int as bucket_100_300,
      count(*) FILTER (WHERE duration_ms >= 300 AND duration_ms < 1000)::int as bucket_300_1000,
      count(*) FILTER (WHERE duration_ms >= 1000 AND duration_ms < 3000)::int as bucket_1000_3000,
      count(*) FILTER (WHERE duration_ms >= 3000)::int as bucket_over_3000
    FROM "RequestMetric"
    WHERE created_at >= ${sinceDate}
    GROUP BY route, method
    ORDER BY p95 DESC NULLS LAST
    LIMIT 10
  `;

  // Détection des goulots d'étranglement (fort volume + p95 > 1000ms)
  const items = slowestRoutes.map((row) => {
    const totalCalls = Number(row.total_calls);
    const p95 = Number(row.p95 || 0);
    const isBottleneck = totalCalls >= 50 && p95 >= 1000;

    return {
      route: row.route,
      method: row.method,
      totalCalls,
      avgDurationMs: Number(row.avg_duration || 0),
      p95Ms: p95,
      maxDurationMs: Number(row.max_duration || 0),
      isBottleneck,
      distribution: {
        under100ms: Number(row.bucket_under_100),
        between100And300ms: Number(row.bucket_100_300),
        between300And1000ms: Number(row.bucket_300_1000),
        between1000And3000ms: Number(row.bucket_1000_3000),
        over3000ms: Number(row.bucket_over_3000),
      },
    };
  });

  return adminSuccessResponse({
    range,
    items,
  });
});
