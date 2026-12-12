import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminErrorResponse } from "@/lib/admin/api-response";
import { AdminAuditAction, Prisma } from "@prisma/client";

/**
 * GET /api/admin/audit/export
 * Export CSV sécurisé de la piste d'audit admin (limité à 10 000 lignes).
 * Réservé exclusivement à super_admin et auditor.
 * L'export lui-même est consigné dans la piste d'audit (AUDIT_EXPORT).
 */
export const GET = withAdmin("audit:read", async (req: NextRequest, { admin }) => {
  if (admin.role !== "super_admin" && admin.role !== "auditor") {
    return adminErrorResponse(
      "Accès refusé : l'export de l'audit est strictement réservé aux rôles Super-Admin et Auditeur.",
      403
    );
  }

  const url = req.nextUrl;
  const adminId = url.searchParams.get("adminId") || undefined;
  const actionStr = url.searchParams.get("action") || undefined;
  const targetType = url.searchParams.get("targetType") || undefined;
  const fromStr = url.searchParams.get("from");
  const toStr = url.searchParams.get("to");

  const where: Prisma.AdminAuditLogWhereInput = {};

  if (adminId) where.admin_id = adminId;
  if (actionStr && Object.values(AdminAuditAction).includes(actionStr as AdminAuditAction)) {
    where.action = actionStr as AdminAuditAction;
  }
  if (targetType) where.target_type = targetType;

  if (fromStr || toStr) {
    where.created_at = {};
    if (fromStr) {
      const fromDate = new Date(fromStr);
      if (!isNaN(fromDate.getTime())) where.created_at.gte = fromDate;
    }
    if (toStr) {
      const toDate = new Date(toStr);
      if (!isNaN(toDate.getTime())) where.created_at.lte = toDate;
    }
  }

  const MAX_EXPORT_ROWS = 10000;
  const logs = await prisma.adminAuditLog.findMany({
    where,
    orderBy: { created_at: "desc" },
    take: MAX_EXPORT_ROWS,
    include: {
      admin: {
        select: {
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });

  // Enregistrement de l'action d'export dans la piste d'audit
  const ipAddress =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "127.0.0.1";
  const userAgent = req.headers.get("user-agent") || "Inconnu";

  try {
    await prisma.adminAuditLog.create({
      data: {
        admin_id: admin.id,
        action: AdminAuditAction.AUDIT_EXPORT,
        target_type: "AdminAuditLog",
        target_id: "export_csv",
        reason: `Export CSV de ${logs.length} entrées de piste d'audit`,
        ip_address: ipAddress,
        user_agent: userAgent,
        new_state: {
          exported_rows: logs.length,
          filters: { adminId, actionStr, targetType, fromStr, toStr },
        },
      },
    });
  } catch {
    // Non bloquant
  }

  // Échappement CSV
  const escapeCsv = (val: any): string => {
    if (val === null || val === undefined) return '""';
    const str = typeof val === "object" ? JSON.stringify(val) : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const headers = [
    "Date & Heure (UTC)",
    "Admin ID",
    "Admin Nom",
    "Admin Email",
    "Admin Rôle",
    "Action",
    "Type Cible",
    "ID Cible",
    "Motif",
    "Adresse IP",
    "User Agent",
    "État Précédent",
    "Nouvel État",
  ];

  const rows = logs.map((log) => [
    log.created_at.toISOString(),
    log.admin_id,
    log.admin.name,
    log.admin.email,
    log.admin.role,
    log.action,
    log.target_type,
    log.target_id,
    log.reason || "",
    log.ip_address || "",
    log.user_agent || "",
    log.previous_state ? JSON.stringify(log.previous_state) : "",
    log.new_state ? JSON.stringify(log.new_state) : "",
  ]);

  const csvContent =
    "\uFEFF" + // UTF-8 BOM
    headers.join(";") +
    "\n" +
    rows.map((row) => row.map(escapeCsv).join(";")).join("\n");

  const filename = `admin_audit_${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
});
