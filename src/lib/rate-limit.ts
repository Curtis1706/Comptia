import { logger } from "@/lib/observability/logger";

/**
 * Rate limiter hybride :
 * - Utilise Upstash Redis REST si configure (UPSTASH_REDIS_REST_URL + TOKEN).
 * - Bascule automatiquement (fail-open) sur le stockage memoire local si Redis est absent ou injoignable.
 * - Fournit egalement une file de concurrence bornee pour les appels DGI e-MECeF.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();
const dgiActiveByCompany = new Map<string, number>();

const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (entry.resetAt < now) store.delete(key);
  }
}, 5 * 60 * 1000);
if (typeof cleanupInterval.unref === "function") {
  cleanupInterval.unref();
}

export interface RateLimitConfig {
  /** Requetes maximales par fenetre */
  limit: number;
  /** Duree de la fenetre en millisecondes */
  windowMs: number;
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  backend: "memory" | "redis";
}

export function rateLimit(key: string, config: RateLimitConfig): RateLimitResult {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || entry.resetAt < now) {
    const newEntry: RateLimitEntry = {
      count: 1,
      resetAt: now + config.windowMs,
    };
    store.set(key, newEntry);
    return {
      success: true,
      limit: config.limit,
      remaining: Math.max(0, config.limit - 1),
      resetAt: newEntry.resetAt,
      backend: "memory",
    };
  }

  entry.count++;

  if (entry.count > config.limit) {
    return {
      success: false,
      limit: config.limit,
      remaining: 0,
      resetAt: entry.resetAt,
      backend: "memory",
    };
  }

  return {
    success: true,
    limit: config.limit,
    remaining: Math.max(0, config.limit - entry.count),
    resetAt: entry.resetAt,
    backend: "memory",
  };
}

/**
 * Rate limiter asynchrone distribue (Upstash Redis REST avec bascule memoire fail-open).
 */
export async function distributedRateLimit(
  key: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!restUrl || !restToken) {
    return rateLimit(key, config);
  }

  const now = Date.now();
  const windowSec = Math.max(1, Math.ceil(config.windowMs / 1000));
  const redisKey = `rl:${key}:${Math.floor(now / config.windowMs)}`;
  const resetAt = (Math.floor(now / config.windowMs) + 1) * config.windowMs;

  try {
    const response = await fetch(`${restUrl.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["EXPIRE", redisKey, windowSec, "NX"],
      ]),
      signal: AbortSignal.timeout(1500),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const results = (await response.json()) as Array<{ result?: number }>;
    const count = Number(results?.[0]?.result ?? 1);
    const allowed = count <= config.limit;
    return {
      success: allowed,
      limit: config.limit,
      remaining: Math.max(0, config.limit - count),
      resetAt,
      backend: "redis",
    };
  } catch (err) {
    logger.warn("rate_limit.redis_fallback_memory", {
      key,
      reason: err instanceof Error ? err.message : String(err),
    });
    return rateLimit(key, config);
  }
}

export function buildRateLimitHeaders(res: RateLimitResult): Record<string, string> {
  const resetEpochSec = Math.ceil(res.resetAt / 1000);
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(res.limit),
    "X-RateLimit-Remaining": String(res.remaining),
    "X-RateLimit-Reset": String(resetEpochSec),
  };
  if (!res.success) {
    const retryAfterSec = Math.max(1, Math.ceil((res.resetAt - Date.now()) / 1000));
    headers["Retry-After"] = String(retryAfterSec);
  }
  return headers;
}

/**
 * File de concurrence bornee DGI par entreprise (max 10 appels simultanes par defaut).
 */
export async function withDgiConcurrencySlot<T>(
  companyId: string,
  fn: () => Promise<T>,
  maxConcurrent = 10
): Promise<T> {
  const startedWait = Date.now();
  while ((dgiActiveByCompany.get(companyId) ?? 0) >= maxConcurrent) {
    if (Date.now() - startedWait > 5000) {
      const err: any = new Error("Trop de requetes e-MECeF simultanees pour cette entreprise");
      err.code = "MECEF_CONCURRENCY_LIMIT";
      throw err;
    }
    await new Promise((r) => setTimeout(r, 50));
  }

  dgiActiveByCompany.set(companyId, (dgiActiveByCompany.get(companyId) ?? 0) + 1);
  try {
    return await fn();
  } finally {
    const current = dgiActiveByCompany.get(companyId) ?? 1;
    if (current <= 1) {
      dgiActiveByCompany.delete(companyId);
    } else {
      dgiActiveByCompany.set(companyId, current - 1);
    }
  }
}

// ─── Preset configs ───────────────────────────────────────────────────────────

export const RATE_LIMITS = {
  auth: { limit: 5, windowMs: 15 * 60 * 1000 },
  api: { limit: 100, windowMs: 60 * 1000 },
  upload: { limit: 20, windowMs: 60 * 60 * 1000 },
  v1Test: { limit: 120, windowMs: 60 * 1000 },
  v1Live: { limit: 240, windowMs: 60 * 1000 },
  v1SandboxDailyInvoices: { limit: 500, windowMs: 24 * 60 * 60 * 1000 },
} as const;

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}
