import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";

/**
 * GET /api/admin/users/[id]
 * Profil complet d'un utilisateur, historique de connexion et sessions du mois.
 * Permission requise : users:read
 */
export const GET = withAdmin("users:read", async (_req: NextRequest, { params }) => {
  const id = params?.id;
  if (!id) return adminErrorResponse("Identifiant utilisateur manquant", 400);

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      is_active: true,
      session_version: true,
      last_login_at: true,
      created_at: true,
      company: {
        select: {
          id: true,
          name: true,
          ifu: true,
          is_suspended: true,
        },
      },
      login_events: {
        orderBy: { created_at: "desc" },
        take: 20,
        select: {
          id: true,
          ip_address: true,
          user_agent: true,
          created_at: true,
        },
      },
    },
  });

  if (!user) {
    return adminErrorResponse("Utilisateur introuvable", 404);
  }

  // Nombre de sessions du mois (30 derniers jours)
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const monthlySessionsCount = await prisma.userLoginEvent.count({
    where: {
      user_id: id,
      created_at: { gte: thirtyDaysAgo },
    },
  });

  // 20 dernières actions admin sur cet utilisateur
  const adminAuditLogs = await prisma.adminAuditLog.findMany({
    where: { target_type: "user", target_id: id },
    orderBy: { created_at: "desc" },
    take: 20,
    include: {
      admin: {
        select: { id: true, name: true, email: true, role: true },
      },
    },
  });

  return adminSuccessResponse({
    profile: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      is_active: user.is_active,
      session_version: user.session_version,
      last_login_at: user.last_login_at ? user.last_login_at.toISOString() : null,
      created_at: user.created_at.toISOString(),
      company: user.company,
    },
    stats: {
      monthly_sessions: monthlySessionsCount,
    },
    login_events: user.login_events.map((e) => ({
      id: e.id,
      ip_address: e.ip_address || "Non renseignée",
      user_agent: e.user_agent || "Non renseigné",
      created_at: e.created_at.toISOString(),
    })),
    admin_audit_logs: adminAuditLogs.map((a) => ({
      id: a.id,
      action: a.action,
      reason: a.reason,
      previous_state: a.previous_state,
      new_state: a.new_state,
      created_at: a.created_at.toISOString(),
      admin: a.admin,
    })),
  });
});
