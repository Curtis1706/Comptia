import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";
import { ErrorGroupStatus, Prisma } from "@prisma/client";

/**
 * GET /api/admin/errors
 * Liste des groupes d'erreurs regroupées par empreinte normalisée.
 * Permission requise : logs:read
 */
export const GET = withAdmin("logs:read", async (req: NextRequest) => {
  const url = req.nextUrl;
  const statusStr = url.searchParams.get("status") || undefined;
  const q = url.searchParams.get("q")?.trim() || undefined;
  const sortBy = url.searchParams.get("sortBy") === "occurrences" ? "occurrences" : "last_seen_at";
  const sortDir = url.searchParams.get("sortDir") === "asc" ? "asc" : "desc";
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(url.searchParams.get("pageSize") || "20", 10)));

  const where: Prisma.ErrorGroupWhereInput = {};

  if (statusStr && Object.values(ErrorGroupStatus).includes(statusStr as ErrorGroupStatus)) {
    where.status = statusStr as ErrorGroupStatus;
  }

  if (q) {
    where.title = {
      contains: q,
      mode: "insensitive",
    };
  }

  const [total, groups] = await Promise.all([
    prisma.errorGroup.count({ where }),
    prisma.errorGroup.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        occurrences_list: {
          select: { company_id: true },
        },
      },
    }),
  ]);

  const items = groups.map((g) => {
    // Calcul distinct des entreprises touchées
    const companyIds = new Set(
      g.occurrences_list
        .map((occ) => occ.company_id)
        .filter((cid): cid is string => cid !== null && cid !== undefined)
    );

    return {
      id: g.id,
      fingerprint: g.fingerprint,
      title: g.title,
      status: g.status,
      occurrences: g.occurrences,
      firstSeenAt: g.first_seen_at.toISOString(),
      lastSeenAt: g.last_seen_at.toISOString(),
      resolvedAt: g.resolved_at?.toISOString() || null,
      resolvedByAdminId: g.resolved_by_admin_id,
      companiesCount: companyIds.size,
    };
  });

  return adminSuccessResponse({
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
    items,
  });
});
