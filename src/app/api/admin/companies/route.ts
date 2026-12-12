import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { CompanyListQuerySchema } from "@/lib/admin/company-validators";
import { Prisma } from "@prisma/client";

/**
 * GET /api/admin/companies
 * Liste paginée des entreprises avec filtres avancés.
 * Permission requise : companies:read
 */
export const GET = withAdmin("companies:read", async (req: NextRequest) => {
  const url = new URL(req.url);
  const rawParams = Object.fromEntries(url.searchParams.entries());

  const parseResult = CompanyListQuerySchema.safeParse(rawParams);
  if (!parseResult.success) {
    return adminErrorResponse(
      "Paramètres de requête invalides : " + parseResult.error.errors.map((e) => e.message).join(", "),
      400
    );
  }

  const {
    q,
    plan,
    sector,
    taxRegime,
    status,
    createdFrom,
    createdTo,
    page,
    pageSize,
    sortBy,
    sortDir,
  } = parseResult.data;

  const where: Prisma.CompanyWhereInput = {
    is_sandbox_tenant: false,
  };

  // Recherche textuelle q sur name, ifu, email
  if (q && q.trim().length > 0) {
    const term = q.trim();
    where.OR = [
      { name: { contains: term, mode: "insensitive" } },
      { ifu: { contains: term, mode: "insensitive" } },
      { email: { contains: term, mode: "insensitive" } },
    ];
  }

  if (sector) {
    where.sector = sector as any;
  }

  if (taxRegime) {
    where.tax_regime = taxRegime as any;
  }

  if (status === "suspended") {
    where.is_suspended = true;
  } else if (status === "active") {
    where.is_suspended = false;
    where.subscription = { status: "active" };
  } else if (status === "trialing") {
    where.is_suspended = false;
    where.OR = [
      { subscription: { status: "trialing" } },
      { subscription: null },
    ];
  }

  if (plan) {
    const existingSub =
      where.subscription && typeof where.subscription === "object"
        ? (where.subscription as Prisma.SubscriptionWhereInput)
        : {};
    where.subscription = {
      is: {
        ...existingSub,
        plan: plan as any,
      },
    };
  }

  if (createdFrom || createdTo) {
    where.created_at = {};
    if (createdFrom) where.created_at.gte = new Date(createdFrom);
    if (createdTo) where.created_at.lte = new Date(createdTo);
  }

  const skip = (page - 1) * pageSize;
  const take = pageSize;

  const [total, items] = await Promise.all([
    prisma.company.count({ where }),
    prisma.company.findMany({
      where,
      skip,
      take,
      orderBy: { [sortBy]: sortDir },
      select: {
        id: true,
        name: true,
        ifu: true,
        email: true,
        sector: true,
        tax_regime: true,
        is_suspended: true,
        suspension_reason: true,
        created_at: true,
        last_activity_at: true,
        subscription: {
          select: {
            plan: true,
            status: true,
            trial_ends_at: true,
            current_period_end: true,
          },
        },
        _count: {
          select: {
            users: true,
          },
        },
      },
    }),
  ]);

  const formatted = items.map((c) => {
    let resolvedStatus: "suspended" | "active" | "trialing" = "active";
    if (c.is_suspended) {
      resolvedStatus = "suspended";
    } else if (c.subscription?.status === "trialing" || !c.subscription) {
      resolvedStatus = "trialing";
    }

    return {
      id: c.id,
      name: c.name,
      ifu: c.ifu,
      email: c.email,
      sector: c.sector,
      tax_regime: c.tax_regime,
      plan: c.subscription?.plan || "gratuit",
      status: resolvedStatus,
      is_suspended: c.is_suspended,
      suspension_reason: c.suspension_reason,
      created_at: c.created_at.toISOString(),
      last_activity_at: c.last_activity_at.toISOString(),
      user_count: c._count.users,
    };
  });

  return adminSuccessResponse({
    items: formatted,
    page,
    pageSize,
    total,
  });
});

/**
 * POST /api/admin/companies
 * Conforme à la fiche Jalon 2 : La création manuelle d'une entreprise reste exceptionnelle,
 * le 501 documenté est retourné tel qu'autorisé par la fiche.
 */
export const POST = withAdmin("companies:write", async () => {
  return adminErrorResponse(
    "La création directe d'une entreprise via back-office est réservée à l'onboarding locataire standard ou au Jalon 4 (501 Non Implémenté).",
    501
  );
});
