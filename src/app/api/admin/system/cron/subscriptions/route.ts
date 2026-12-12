import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminPermission } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { SubscriptionStatus, SubscriptionPlan, AdminAuditAction } from "@prisma/client";

const DEFAULT_GRACE_DAYS = 14;

/**
 * POST /api/admin/system/cron/subscriptions
 * Tâche planifiée quotidienne de régularisation des abonnements :
 * - Détecte les échéances dépassées et bascule en past_due (avec first_overdue_date).
 * - Applique le délai de grâce (GRACE_DAYS=14j) : annulation/rétrogradation sans suspension automatique brute.
 * Protégée par Bearer ${CRON_SECRET} ou permission system:write.
 */
export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET || "ceilow_retention_dev_secret";
  const isCronAuthorized = authHeader === `Bearer ${cronSecret}`;

  if (!isCronAuthorized) {
    try {
      await requireAdminPermission("system:write", req);
    } catch {
      return adminErrorResponse(
        "Accès refusé : en-tête CRON_SECRET valide ou permission system:write requise.",
        403
      );
    }
  }

  const now = new Date();
  const graceDays = parseInt(process.env.SUBSCRIPTION_GRACE_DAYS || "", 10) || DEFAULT_GRACE_DAYS;
  const graceThresholdDate = new Date(now.getTime() - graceDays * 24 * 60 * 60 * 1000);

  // 1. Souscriptions actives dont l'échéance est dépassée -> passage en past_due
  const expiredActiveSubs = await prisma.subscription.findMany({
    where: {
      status: SubscriptionStatus.active,
      current_period_end: { lt: now },
      plan: { not: SubscriptionPlan.gratuit },
    },
    select: { id: true, company_id: true, first_overdue_date: true },
  });

  let transitionedToPastDueCount = 0;
  for (const sub of expiredActiveSubs) {
    await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status: SubscriptionStatus.past_due,
        first_overdue_date: sub.first_overdue_date || now,
      },
    });
    transitionedToPastDueCount++;
  }

  // 2. Souscriptions past_due dépassant le délai de grâce -> annulation / rétrogradation
  const overduePastGraceSubs = await prisma.subscription.findMany({
    where: {
      status: SubscriptionStatus.past_due,
      first_overdue_date: { lt: graceThresholdDate },
    },
    select: { id: true, company_id: true, plan: true },
  });

  let canceledAfterGraceCount = 0;
  for (const sub of overduePastGraceSubs) {
    await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status: SubscriptionStatus.canceled,
        canceled_at: now,
      },
    });
    canceledAfterGraceCount++;
  }

  return adminSuccessResponse({
    transitionedToPastDueCount,
    canceledAfterGraceCount,
    graceDaysApplied: graceDays,
    executedAt: now.toISOString(),
  });
}
