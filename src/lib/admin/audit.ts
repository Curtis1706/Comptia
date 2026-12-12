import { Prisma, AdminAuditAction } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/rate-limit";

const SENSITIVE_KEY_PATTERNS = [
  /password/i,
  /token/i,
  /secret/i,
  /two_factor/i,
  /recovery_code/i,
  /auth_key/i,
];

/**
 * Recursively masks sensitive fields in an object before audit logging.
 */
export function maskSensitiveData(data: unknown): unknown {
  if (data === null || data === undefined) return data;
  if (typeof data !== "object") return data;

  if (Array.isArray(data)) {
    return data.map((item) => maskSensitiveData(item));
  }

  const masked: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const isSensitive = SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
    if (isSensitive) {
      masked[key] = "********";
    } else if (typeof value === "object" && value !== null) {
      masked[key] = maskSensitiveData(value);
    } else {
      masked[key] = value;
    }
  }

  return masked;
}

export interface WriteAdminAuditParams {
  adminId: string;
  action: AdminAuditAction;
  targetType: string;
  targetId: string;
  previousState?: unknown;
  newState?: unknown;
  reason?: string;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Writes an immutable audit log entry within a provided transaction client.
 */
export async function writeAdminAudit(
  tx: Prisma.TransactionClient,
  params: WriteAdminAuditParams
) {
  const maskedPrev = params.previousState ? maskSensitiveData(params.previousState) : undefined;
  const maskedNew = params.newState ? maskSensitiveData(params.newState) : undefined;

  return tx.adminAuditLog.create({
    data: {
      admin_id: params.adminId,
      action: params.action,
      target_type: params.targetType,
      target_id: params.targetId,
      previous_state: (maskedPrev as Prisma.InputJsonValue) ?? undefined,
      new_state: (maskedNew as Prisma.InputJsonValue) ?? undefined,
      reason: params.reason,
      ip_address: params.ip,
      user_agent: params.userAgent,
    },
  });
}

/**
 * Atomic mutation helper: runs a mutation within a Prisma transaction,
 * requires an audit log entry, and commits both atomically.
 */
export interface RunAdminMutationPositionalOptions {
  previous_state?: unknown;
  new_state?: unknown;
  previousState?: unknown;
  newState?: unknown;
  reason?: string;
  req?: Request;
  ip?: string | null;
  userAgent?: string | null;
}

export interface RunAdminMutationObjectParams<T> {
  adminId: string;
  action: AdminAuditAction;
  targetType: string;
  targetId?: string;
  reason?: string;
  req?: Request;
  ip?: string | null;
  userAgent?: string | null;
  mutation: (tx: Prisma.TransactionClient) => Promise<{
    result: T;
    targetId?: string;
    previousState?: unknown;
    newState?: unknown;
  }>;
}

/**
 * Executes an admin mutation inside a transaction and guarantees an atomic
 * audit log entry in the same transaction.
 * Supports:
 * 1. (ctx, fn)
 * 2. ({ adminId, action, targetType, ..., mutation })
 * 3. (adminId, action, targetType, targetId, fn, options)
 */
export async function runAdminMutation<T>(
  ctx: {
    adminId: string;
    ip?: string | null;
    userAgent?: string | null;
  },
  fn: (
    tx: Prisma.TransactionClient
  ) => Promise<{
    result: T;
    audit: Omit<WriteAdminAuditParams, "adminId" | "ip" | "userAgent">;
  }>
): Promise<T>;
export async function runAdminMutation<T>(
  params: RunAdminMutationObjectParams<T>
): Promise<T>;
export async function runAdminMutation<T>(
  adminId: string,
  action: AdminAuditAction,
  targetType: string,
  targetId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: RunAdminMutationPositionalOptions
): Promise<T>;
export async function runAdminMutation<T>(
  arg1:
    | {
        adminId: string;
        ip?: string | null;
        userAgent?: string | null;
      }
    | RunAdminMutationObjectParams<T>
    | string,
  arg2?:
    | ((tx: Prisma.TransactionClient) => Promise<{
        result: T;
        audit: Omit<WriteAdminAuditParams, "adminId" | "ip" | "userAgent">;
      }>)
    | AdminAuditAction,
  arg3?: string,
  arg4?: string,
  arg5?: (tx: Prisma.TransactionClient) => Promise<T>,
  arg6?: RunAdminMutationPositionalOptions
): Promise<T> {
  // Overload 3: positional 6 arguments
  if (typeof arg1 === "string") {
    const adminId = arg1;
    const action = arg2 as AdminAuditAction;
    const targetType = arg3 as string;
    const targetId = arg4 as string;
    const fn = arg5 as (tx: Prisma.TransactionClient) => Promise<T>;
    const options = arg6 ?? {};
    const ip = options.ip ?? (options.req ? getClientIp(options.req) : null);
    const userAgent =
      options.userAgent ?? options.req?.headers.get("user-agent") ?? null;

    return prisma.$transaction(async (tx) => {
      const result = await fn(tx);
      await writeAdminAudit(tx, {
        adminId,
        action,
        targetType,
        targetId,
        previousState: options.previous_state ?? options.previousState,
        newState: options.new_state ?? options.newState,
        reason: options.reason,
        ip,
        userAgent,
      });
      return result;
    });
  }

  // Overload 2: object parameter with mutation callback
  if ("mutation" in arg1) {
    const params = arg1;
    const ip = params.ip ?? (params.req ? getClientIp(params.req) : null);
    const userAgent =
      params.userAgent ?? params.req?.headers.get("user-agent") ?? null;

    return prisma.$transaction(async (tx) => {
      const outcome = await params.mutation(tx);
      await writeAdminAudit(tx, {
        adminId: params.adminId,
        action: params.action,
        targetType: params.targetType,
        targetId: outcome.targetId ?? params.targetId ?? "unknown",
        previousState: outcome.previousState,
        newState: outcome.newState,
        reason: params.reason,
        ip,
        userAgent,
      });
      return outcome.result;
    });
  }

  // Overload 1: (ctx, fn)
  const ctx = arg1;
  const fn = arg2 as (tx: Prisma.TransactionClient) => Promise<{
    result: T;
    audit: Omit<WriteAdminAuditParams, "adminId" | "ip" | "userAgent">;
  }>;

  return prisma.$transaction(async (tx) => {
    const { result, audit } = await fn(tx);
    await writeAdminAudit(tx, {
      ...audit,
      adminId: ctx.adminId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    return result;
  });
}

/**
 * Prisma Client Extension ensuring AdminAuditLog is strictly append-only in code.
 */
export const immutableAdminAuditClient = prisma.$extends({
  query: {
    adminAuditLog: {
      async update() {
        throw new Error("AdminAuditLog est immuable : les modifications sont interdites.");
      },
      async updateMany() {
        throw new Error("AdminAuditLog est immuable : les modifications sont interdites.");
      },
      async delete() {
        throw new Error("AdminAuditLog est immuable : les suppressions sont interdites.");
      },
      async deleteMany() {
        throw new Error("AdminAuditLog est immuable : les suppressions sont interdites.");
      },
      async upsert() {
        throw new Error("AdminAuditLog est immuable : upsert est interdit.");
      },
    },
  },
});
