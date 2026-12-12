import { prisma } from "@/lib/prisma";

export interface ConnectionPoolStats {
  activeConnections: number;
  maxConnections: number;
  usagePercent: number;
  status: "ok" | "warning" | "critical";
}

/**
 * Récupère les métriques d'utilisation du pool de connexions PostgreSQL
 * via pg_stat_activity et SHOW max_connections.
 */
export async function getConnectionPoolStats(): Promise<ConnectionPoolStats> {
  try {
    const [activityResult, maxResult] = await Promise.all([
      prisma.$queryRaw<Array<{ count: bigint | number }>>`
        SELECT count(*)::int as count 
        FROM pg_stat_activity 
        WHERE datname = current_database()
      `,
      prisma.$queryRaw<Array<{ max_connections: string }>>`
        SHOW max_connections
      `,
    ]);

    const activeConnections = Number(activityResult?.[0]?.count ?? 1);
    const maxConnections = parseInt(maxResult?.[0]?.max_connections ?? "100", 10) || 100;

    const usagePercent = Math.min(100, Math.round((activeConnections / maxConnections) * 100));

    let status: "ok" | "warning" | "critical" = "ok";
    if (usagePercent > 90) {
      status = "critical";
    } else if (usagePercent > 70) {
      status = "warning";
    }

    return {
      activeConnections,
      maxConnections,
      usagePercent,
      status,
    };
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[getConnectionPoolStats] Impossible de lire les métriques de pool :", err);
    }

    // Valeur sûre de secours en cas d'erreur
    return {
      activeConnections: 1,
      maxConnections: 100,
      usagePercent: 1,
      status: "ok",
    };
  }
}
