import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { AdminAuditAction, ErrorGroupStatus } from "@prisma/client";

/**
 * GET /api/admin/errors/[id]
 * Détail d'un groupe d'erreurs : stack trace, répartition entreprises, série temporelle, 20 dernières occurrences.
 * Permission requise : logs:read
 */
export const GET = withAdmin(
  "logs:read",
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    const group = await prisma.errorGroup.findUnique({
      where: { id },
      include: {
        occurrences_list: {
          orderBy: { created_at: "desc" },
          take: 20,
        },
      },
    });

    if (!group) {
      return adminErrorResponse("Groupe d'erreur introuvable.", 404);
    }

    // Répartition des entreprises touchées
    const occurrencesByCompany = await prisma.errorOccurrence.groupBy({
      by: ["company_id"],
      where: { group_id: id, company_id: { not: null } },
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: 10,
    });

    // Récupérer les noms des entreprises pour l'affichage
    const companyIds = occurrencesByCompany
      .map((item) => item.company_id)
      .filter((cid): cid is string => cid !== null);

    const companies = await prisma.company.findMany({
      where: { id: { in: companyIds } },
      select: { id: true, name: true, ifu: true },
    });
    const companyMap = new Map(companies.map((c) => [c.id, c]));

    const impactedCompanies = occurrencesByCompany.map((item) => ({
      companyId: item.company_id,
      companyName: item.company_id ? companyMap.get(item.company_id)?.name || "Entreprise inconnue" : null,
      companyIfu: item.company_id ? companyMap.get(item.company_id)?.ifu || null : null,
      occurrencesCount: item._count.id,
    }));

    // Série temporelle des dernières 24 heures (par heure)
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const hourlyOccurrences = await prisma.$queryRaw<Array<{ hour: Date; count: bigint | number }>>`
      SELECT date_trunc('hour', created_at) as hour, count(*)::int as count
      FROM "ErrorOccurrence"
      WHERE group_id = ${id} AND created_at >= ${since24h}
      GROUP BY hour
      ORDER BY hour ASC
    `;

    const timeline = hourlyOccurrences.map((h) => ({
      hour: new Date(h.hour).toISOString(),
      count: Number(h.count),
    }));

    return adminSuccessResponse({
      id: group.id,
      fingerprint: group.fingerprint,
      title: group.title,
      sampleStack: group.sample_stack,
      status: group.status,
      occurrences: group.occurrences,
      firstSeenAt: group.first_seen_at.toISOString(),
      lastSeenAt: group.last_seen_at.toISOString(),
      resolvedAt: group.resolved_at?.toISOString() || null,
      resolvedByAdminId: group.resolved_by_admin_id,
      impactedCompanies,
      timeline24h: timeline,
      recentOccurrences: group.occurrences_list.map((occ) => ({
        id: occ.id,
        companyId: occ.company_id,
        userId: occ.user_id,
        route: occ.route,
        createdAt: occ.created_at.toISOString(),
      })),
    });
  }
);

/**
 * PATCH /api/admin/errors/[id]
 * Modification du statut d'un groupe d'erreurs (Nouveau -> En cours -> Résolu / Ignoré).
 * Permission requise : logs:write (super_admin ou support)
 * Audité via AdminAuditAction.ERROR_GROUP_STATUS_CHANGE
 */
export const PATCH = withAdmin(
  "logs:write",
  async (req: NextRequest, admin, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const body = await req.json();

    const newStatus = body.status as ErrorGroupStatus;
    const note = body.note || "";

    if (!newStatus || !Object.values(ErrorGroupStatus).includes(newStatus)) {
      return adminErrorResponse(
        `Statut invalide. Valeurs acceptées : ${Object.values(ErrorGroupStatus).join(", ")}.`,
        400
      );
    }

    const existingGroup = await prisma.errorGroup.findUnique({
      where: { id },
    });

    if (!existingGroup) {
      return adminErrorResponse("Groupe d'erreur introuvable.", 404);
    }

    const previousStatus = existingGroup.status;
    const isResolving = newStatus === ErrorGroupStatus.resolu;

    const updated = await prisma.$transaction(async (tx) => {
      const groupUpdate = await tx.errorGroup.update({
        where: { id },
        data: {
          status: newStatus,
          resolved_at: isResolving ? new Date() : null,
          resolved_by_admin_id: isResolving ? admin.id : null,
        },
      });

      // Audit de l'action
      const ipAddress =
        req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
        req.headers.get("x-real-ip") ||
        "127.0.0.1";
      const userAgent = req.headers.get("user-agent") || "Inconnu";

      await tx.adminAuditLog.create({
        data: {
          admin_id: admin.id,
          action: AdminAuditAction.ERROR_GROUP_STATUS_CHANGE,
          target_type: "ErrorGroup",
          target_id: id,
          previous_state: { status: previousStatus },
          new_state: { status: newStatus, note: note || undefined },
          reason: note ? `Transition de statut vers ${newStatus}: ${note}` : `Changement de statut vers ${newStatus}`,
          ip_address: ipAddress,
          user_agent: userAgent,
        },
      });

      return groupUpdate;
    });

    return adminSuccessResponse({
      id: updated.id,
      status: updated.status,
      resolvedAt: updated.resolved_at?.toISOString() || null,
      resolvedByAdminId: updated.resolved_by_admin_id,
    });
  }
);
