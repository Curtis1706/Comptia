import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { UserListQuerySchema } from "@/lib/admin/user-validators";
import { Prisma } from "@prisma/client";

/**
 * GET /api/admin/users
 * Recherche et liste paginée cross-tenants de l'ensemble des utilisateurs.
 * Permission requise : users:read
 */
export const GET = withAdmin("users:read", async (req: NextRequest) => {
  const url = new URL(req.url);
  const rawParams = Object.fromEntries(url.searchParams.entries());

  const parseResult = UserListQuerySchema.safeParse(rawParams);
  if (!parseResult.success) {
    return adminErrorResponse(
      "Paramètres invalides : " + parseResult.error.errors.map((e) => e.message).join(", "),
      400
    );
  }

  const { q, role, status, companyId, page, pageSize, sortBy, sortDir } = parseResult.data;

  const where: Prisma.UserWhereInput = {};

  if (q && q.trim().length > 0) {
    const term = q.trim();
    where.OR = [
      { name: { contains: term, mode: "insensitive" } },
      { email: { contains: term, mode: "insensitive" } },
      { company: { name: { contains: term, mode: "insensitive" } } },
    ];
  }

  if (role) {
    where.role = role as any;
  }

  if (status) {
    where.is_active = status === "active";
  }

  if (companyId) {
    where.company_id = companyId;
  }

  const skip = (page - 1) * pageSize;
  const take = pageSize;

  const [total, items] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      skip,
      take,
      orderBy: { [sortBy]: sortDir },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        is_active: true,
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
      },
    }),
  ]);

  const formatted = items.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    is_active: u.is_active,
    last_login_at: u.last_login_at ? u.last_login_at.toISOString() : null,
    created_at: u.created_at.toISOString(),
    company: u.company,
  }));

  return adminSuccessResponse({
    items: formatted,
    page,
    pageSize,
    total,
  });
});
