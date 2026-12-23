import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";
import { SubscriptionPlan, SubscriptionStatus, BillingFrequency, Prisma } from "@prisma/client";

/**
 * GET /api/admin/subscriptions
 * Liste paginée des abonnements locataires avec filtres multicritères.
 * Permission requise : subscriptions:read
 */
export const GET = withAdmin("subscriptions:read", async (req: NextRequest) => {
  const url = req.nextUrl;
  const plan = url.searchParams.get("plan") as SubscriptionPlan | null;
  const status = url.searchParams.get("status") as SubscriptionStatus | null;
  const frequency = url.searchParams.get("frequency") as BillingFrequency | null;
  const trialEndsBeforeStr = url.searchParams.get("trialEndsBefore");
  const isOverdue = url.searchParams.get("overdue") === "true";
  const q = url.searchParams.get("q")?.trim() || undefined;
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(url.searchParams.get("pageSize") || "20", 10)));

  const where: Prisma.SubscriptionWhereInput = {};

  if (plan && Object.values(SubscriptionPlan).includes(plan)) {
    where.plan = plan;
  }

  if (status && Object.values(SubscriptionStatus).includes(status)) {
    where.status = status;
  }

  if (frequency && Object.values(BillingFrequency).includes(frequency)) {
    where.billing_frequency = frequency;
  }

  if (trialEndsBeforeStr) {
    const trialBefore = new Date(trialEndsBeforeStr);
    if (!isNaN(trialBefore.getTime())) {
      where.trial_ends_at = { lte: trialBefore };
    }
  }

  if (isOverdue) {
    where.OR = [
      { status: SubscriptionStatus.past_due },
      { first_overdue_date: { not: null } },
    ];
  }

  if (q) {
    where.company = {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { ifu: { contains: q, mode: "insensitive" } },
      ],
    };
  }

  const [total, subscriptions] = await Promise.all([
    prisma.subscription.count({ where }),
    prisma.subscription.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        company: {
          select: {
            id: true,
            name: true,
            ifu: true,
            is_suspended: true,
            created_at: true,
          },
        },
      },
    }),
  ]);

  const now = Date.now();

  const items = subscriptions.map((sub) => {
    let trialDaysRemaining: number | null = null;
    if (sub.trial_ends_at) {
      const remainingMs = new Date(sub.trial_ends_at).getTime() - now;
      trialDaysRemaining = Math.max(0, Math.ceil(remainingMs / (1000 * 60 * 60 * 24)));
    }

    let overdueDays: number | null = null;
    if (sub.first_overdue_date) {
      const overdueMs = now - new Date(sub.first_overdue_date).getTime();
      overdueDays = Math.max(0, Math.floor(overdueMs / (1000 * 60 * 60 * 24)));
    }

    return {
      id: sub.id,
      companyId: sub.company_id,
      companyName: sub.company.name,
      companyIfu: sub.company.ifu,
      companySuspended: sub.company.is_suspended,
      plan: sub.plan,
      status: sub.status,
      billingFrequency: sub.billing_frequency,
      amountXof: Number(sub.amount_xof),
      isCustomPrice: sub.is_custom_price,
      currentPeriodStart: sub.current_period_start.toISOString(),
      currentPeriodEnd: sub.current_period_end.toISOString(),
      trialEndsAt: sub.trial_ends_at?.toISOString() || null,
      trialDaysRemaining,
      firstOverdueDate: sub.first_overdue_date?.toISOString() || null,
      overdueDays,
      canceledAt: sub.canceled_at?.toISOString() || null,
      customMaxInvoicesPerMonth: sub.custom_max_invoices_per_month,
      customMaxUsers: sub.custom_max_users,
      customMaxEmployees: sub.custom_max_employees,
      customMaxOcrPerMonth: sub.custom_max_ocr_per_month,
      createdAt: sub.created_at.toISOString(),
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
