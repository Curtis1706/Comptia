import Redis from "ioredis";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/observability/logger";

/**
 * Rate limiter hybride multi-niveaux (fail-open) :
 * 1. Upstash Redis REST si configure (UPSTASH_REDIS_REST_URL + TOKEN).
 * 2. Redis / Valkey TCP via ioredis si configure (REDIS_URL).
 * 3. PostgreSQL partage (table RateLimitBucket) pour coherence multi-instances.
 * 4. Bascule sur la memoire locale uniquement si tous les stores partages echouent.
 * - Fournit egalement une file de concurrence bornee pour les appels DGI e-MECeF.
 */

const REDIS_INCR_EXPIRE_LUA =
  "local c = redis.call('INCR', KEYS[1]); if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end; return c";

const globalForRedis = globalThis as unknown as {
  __ceilowRedisClient?: Redis;
  __ceilowRedisUrl?: string;
};

function getRedisClient(): Redis | null {
  const redisUrl = process.env.REDIS_URL?.trim();
  if (!redisUrl) return null;

  if (
    globalForRedis.__ceilowRedisClient &&
    globalForRedis.__ceilowRedisUrl === redisUrl
  ) {
    return globalForRedis.__ceilowRedisClient;
  }

  const client = new Redis(redisUrl, {
    connectTimeout: 1500,
    commandTimeout: 1500,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    lazyConnect: true,
  });

  client.on("error", (err) => {
    logger.warn("rate_limit.redis_tcp_error", {
      reason: err instanceof Error ? err.message : String(err),
    });
  });

  globalForRedis.__ceilowRedisClient = client;
  globalForRedis.__ceilowRedisUrl = redisUrl;
  return client;
}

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
  backend: "memory" | "redis" | "postgres";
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
 * Rate limiter asynchrone distribue (Upstash Redis REST -> Redis TCP -> PostgreSQL partage -> memoire locale).
 */
export async function distributedRateLimit(
  key: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const now = Date.now();
  const windowSec = Math.max(1, Math.ceil(config.windowMs / 1000));
  const bucketIndex = Math.floor(now / config.windowMs);
  const bucketKey = `rl:${key}:${bucketIndex}`;
  const resetAt = (bucketIndex + 1) * config.windowMs;

  // 1. Upstash Redis REST
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (restUrl && restToken) {
    try {
      const response = await fetch(`${restUrl.replace(/\/+$/, "")}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${restToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", bucketKey],
          ["EXPIRE", bucketKey, windowSec, "NX"],
        ]),
        signal: AbortSignal.timeout(1500),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const results = (await response.json()) as Array<{ result?: number }>;
      const count = Number(results?.[0]?.result ?? 1);
      return {
        success: count <= config.limit,
        limit: config.limit,
        remaining: Math.max(0, config.limit - count),
        resetAt,
        backend: "redis",
      };
    } catch (err) {
      logger.warn("rate_limit.upstash_fallback", {
        key,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 2. Redis / Valkey TCP (REDIS_URL)
  const redisClient = getRedisClient();
  if (redisClient) {
    try {
      if (redisClient.status === "wait" || redisClient.status === "end") {
        await redisClient.connect();
      }
      const rawCount = await redisClient.eval(
        REDIS_INCR_EXPIRE_LUA,
        1,
        bucketKey,
        String(config.windowMs)
      );
      const count = Number(rawCount ?? 1);
      return {
        success: count <= config.limit,
        limit: config.limit,
        remaining: Math.max(0, config.limit - count),
        resetAt,
        backend: "redis",
      };
    } catch (err) {
      logger.warn("rate_limit.redis_tcp_fallback", {
        key,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 3. PostgreSQL partage (RateLimitBucket)
  try {
    const rows = await prisma.$queryRaw<Array<{ count: number | bigint }>>`
      INSERT INTO "RateLimitBucket" ("bucket_key", "count", "reset_at")
      VALUES (${bucketKey}, 1, ${new Date(resetAt)})
      ON CONFLICT ("bucket_key")
      DO UPDATE SET "count" = "RateLimitBucket"."count" + 1
      RETURNING "count"
    `;
    const count = Number(rows?.[0]?.count ?? 1);
    return {
      success: count <= config.limit,
      limit: config.limit,
      remaining: Math.max(0, config.limit - count),
      resetAt,
      backend: "postgres",
    };
  } catch (err) {
    logger.warn("rate_limit.postgres_fallback_memory", {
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
