import { Prisma, AdminAuditAction } from "@prisma/client";
import { prisma } from "@/lib/prisma";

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
): Promise<T> {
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
