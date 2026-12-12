import { prisma } from "@/lib/prisma";

export interface SystemStatusData {
  maintenance: {
    enabled: boolean;
    message: string | null;
    estimatedEndAt: string | null;
    scope: "full" | "read_only";
  };
  announcement: {
    active: boolean;
    title: string | null;
    message: string | null;
  };
}

let cachedStatus: SystemStatusData | null = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 15_000; // 15 secondes

/**
 * Invalide le cache en mémoire (appelé après chaque modification admin).
 */
export function invalidateSystemStatusCache() {
  cachedStatus = null;
  lastCacheTime = 0;
}

/**
 * Récupère le statut système (avec cache mémoire 15s).
 */
export async function getSystemStatus(): Promise<SystemStatusData> {
  const now = Date.now();
  if (cachedStatus && now - lastCacheTime < CACHE_TTL_MS) {
    return cachedStatus;
  }

  // Idempotence : s'assurer que le singleton existe
  let config = await prisma.systemConfig.findUnique({
    where: { id: "singleton" },
  });

  if (!config) {
    config = await prisma.systemConfig.upsert({
      where: { id: "singleton" },
      update: {},
      create: {
        id: "singleton",
        maintenance_mode: false,
        maintenance_scope: "full",
        announcement_active: false,
        default_ocr_quota: 50,
        max_invoice_per_month: 1000,
        dgi_alert_threshold: 5.0,
      },
    });
  }

  cachedStatus = {
    maintenance: {
      enabled: config.maintenance_mode,
      message: config.maintenance_message,
      estimatedEndAt: config.maintenance_estimated_end_at
        ? config.maintenance_estimated_end_at.toISOString()
        : null,
      scope: (config.maintenance_scope as "full" | "read_only") || "full",
    },
    announcement: {
      active: config.announcement_active,
      title: config.announcement_title,
      message: config.announcement_message,
    },
  };

  lastCacheTime = now;
  return cachedStatus;
}
