import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";
import { redact } from "@/lib/observability/redact";
import { AdminAuditAction, Prisma } from "@prisma/client";

/**
 * GET /api/admin/audit
 * Consultation des pistes d'audit des actions administrateur avec pagination par curseur.
 * Permission requise : audit:read
 */
export const GET = withAdmin("audit:read", async (req: NextRequest) => {
  const url = req.nextUrl;
  const adminId = url.searchParams.get("adminId") || undefined;
  const actionStr = url.searchParams.get("action") || undefined;
  const targetType = url.searchParams.get("targetType") || undefined;
  const targetId = url.searchParams.get("targetId") || undefined;
  const fromStr = url.searchParams.get("from");
  const toStr = url.searchParams.get("to");
  const cursor = url.searchParams.get("cursor");
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "50", 10)));

  const where: Prisma.AdminAuditLogWhereInput = {};

  if (adminId) {
    where.admin_id = adminId;
  }

  if (actionStr && Object.values(AdminAuditAction).includes(actionStr as AdminAuditAction)) {
    where.action = actionStr as AdminAuditAction;
  }

  if (targetType) {
    where.target_type = targetType;
  }

  if (targetId) {
    where.target_id = targetId;
  }

  if (fromStr || toStr) {
    where.created_at = {};
    if (fromStr) {
      const fromDate = new Date(fromStr);
      if (!isNaN(fromDate.getTime())) {
        where.created_at.gte = fromDate;
      }
    }
    if (toStr) {
      const toDate = new Date(toStr);
      if (!isNaN(toDate.getTime())) {
        where.created_at.lte = toDate;
      }
    }
  }

  // Si un curseur est spécifié (id du dernier élément), on récupère les éléments strictement antérieurs
  let cursorOptions: { cursor?: { id: string }; skip?: number } = {};
  if (cursor) {
    cursorOptions = {
      cursor: { id: cursor },
      skip: 1,
    };
  }

  const [total, logs] = await Promise.all([
    prisma.adminAuditLog.count({ where }),
    prisma.adminAuditLog.findMany({
      where,
      orderBy: [
        { created_at: "desc" },
        { id: "desc" },
      ],
      take: limit + 1, // Prendre un élément supplémentaire pour déterminer le nextCursor
      ...cursorOptions,
      include: {
        admin: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    }),
  ]);

  let nextCursor: string | null = null;
  let itemsToReturn = logs;

  if (logs.length > limit) {
    const nextItem = logs[limit];
    nextCursor = nextItem.id;
    itemsToReturn = logs.slice(0, limit);
  }

  const items = itemsToReturn.map((log) => ({
    id: log.id,
    adminId: log.admin_id,
    adminName: log.admin.name,
    adminEmail: log.admin.email,
    adminRole: log.admin.role,
    action: log.action,
    targetType: log.target_type,
    targetId: log.target_id,
    previousState: log.previous_state ? redact(log.previous_state) : null,
    newState: log.new_state ? redact(log.new_state) : null,
    reason: log.reason,
    ipAddress: log.ip_address,
    userAgent: log.user_agent,
    createdAt: log.created_at.toISOString(),
  }));

  return adminSuccessResponse({
    total,
    items,
    nextCursor,
  });
});
