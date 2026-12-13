import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";
import { PaymentMethod, Prisma } from "@prisma/client";

/**
 * GET /api/admin/subscriptions/payments
 * Journal et totaux des paiements d'abonnements.
 * Permission requise : subscriptions:read
 */
export const GET = withAdmin("subscriptions:read", async (req: NextRequest) => {
  const url = req.nextUrl;
  const paymentMethod = url.searchParams.get("paymentMethod") as PaymentMethod | null;
  const status = url.searchParams.get("status") || undefined;
  const fromStr = url.searchParams.get("from");
  const toStr = url.searchParams.get("to");
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(url.searchParams.get("pageSize") || "20", 10)));

  const where: Prisma.SubscriptionPaymentWhereInput = {};

  if (paymentMethod && Object.values(PaymentMethod).includes(paymentMethod)) {
    where.payment_method = paymentMethod;
  }

  if (status) {
    where.status = status;
  }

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

  // 1. Totaux par statut sur la période sélectionnée
  const statusAggregates = await prisma.subscriptionPayment.groupBy({
    by: ["status"],
    where,
    _sum: { amount_xof: true },
    _count: { id: true },
  });

  const totalsByStatus = {
    successful: { count: 0, amountXof: 0 },
    pending: { count: 0, amountXof: 0 },
    failed: { count: 0, amountXof: 0 },
  };

  for (const agg of statusAggregates) {
    const st = agg.status.toLowerCase();
    const count = agg._count.id;
    const amount = agg._sum.amount_xof ? Number(agg._sum.amount_xof) : 0;

    if (st === "successful" || st === "paid" || st === "succeeded") {
      totalsByStatus.successful.count += count;
      totalsByStatus.successful.amountXof += amount;
    } else if (st === "pending") {
      totalsByStatus.pending.count += count;
      totalsByStatus.pending.amountXof += amount;
    } else {
      totalsByStatus.failed.count += count;
      totalsByStatus.failed.amountXof += amount;
    }
  }

  // 2. Liste paginée des paiements
  const [total, payments] = await Promise.all([
    prisma.subscriptionPayment.count({ where }),
    prisma.subscriptionPayment.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        subscription: {
          select: {
            id: true,
            plan: true,
            billing_frequency: true,
            company: {
              select: {
                id: true,
                name: true,
                ifu: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const items = payments.map((p) => ({
    id: p.id,
    subscriptionId: p.subscription_id,
    companyId: p.subscription.company.id,
    companyName: p.subscription.company.name,
    companyIfu: p.subscription.company.ifu,
    plan: p.subscription.plan,
    targetPlan: p.target_plan,
    targetFrequency: p.target_frequency,
    amountXof: Number(p.amount_xof),
    paymentMethod: p.payment_method,
    status: p.status,
    externalRef: p.external_ref,
    hasProof: Boolean(p.proof_storage_key),
    proofMimeType: p.proof_mime_type,
    rejectionReason: p.rejection_reason,
    notes: p.notes,
    reviewedAt: p.reviewed_at?.toISOString() || null,
    paidAt: p.paid_at?.toISOString() || null,
    createdAt: p.created_at.toISOString(),
  }));

  return adminSuccessResponse({
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
    pendingCount: totalsByStatus.pending.count,
    totalsByStatus,
    items,
  });
});
