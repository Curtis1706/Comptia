import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

// Prevent multiple Prisma instances in dev due to hot-reload
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const connectionString =
  process.env.DATABASE_URL ||
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL;

function resolvePoolSsl(url?: string): pg.PoolConfig["ssl"] {
  if (!url) return undefined;
  const sslEnv = process.env.DATABASE_SSL?.trim().toLowerCase();
  if (sslEnv === "false" || sslEnv === "disable" || /sslmode=disable/i.test(url)) {
    return false;
  }
  if (
    sslEnv === "true" ||
    sslEnv === "require" ||
    /sslmode=(require|verify-ca|verify-full|no-verify)/i.test(url)
  ) {
    return { rejectUnauthorized: false };
  }
  return undefined;
}

const pool = new pg.Pool({
  connectionString,
  ssl: resolvePoolSsl(connectionString),
  max: Number(process.env.DATABASE_POOL_MAX || (process.env.VERCEL ? 5 : 10)),
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000,
});
const adapter = new PrismaPg(pool);

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    transactionOptions: {
      maxWait: 10_000,
      timeout: 15_000,
    },
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
