import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";
import {
  calculateTotalMrr,
  calculateArpu,
  calculateMonthlyChurnRate,
} from "@/lib/admin/financial-math";
import { SubscriptionStatus, SubscriptionPlan } from "@prisma/client";

/**
 * GET /api/admin/subscriptions/summary
 * Synthèse financière des abonnements : MRR, MRR à risque, ARPU, Churn, répartition et alertes impayés/essais.
 * Permission requise : subscriptions:read
 */
export const GET = withAdmin("subscriptions:read", async () => {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  // 1. Récupération de l'ensemble des souscriptions pour calculs financiers exacts
  const allSubscriptions = await prisma.subscription.findMany({
    select: {
      id: true,
      plan: true,
      status: true,
      billing_frequency: true,
      amount_xof: true,
      canceled_at: true,
    },
  });

  // 2. Calculs du MRR et MRR à risque
  const { mrrXof, mrrAtRiskXof } = calculateTotalMrr(allSubscriptions);

  // 3. Calcul de l'ARPU (Clients actifs payants uniquement, plan != 'gratuit')
  const payingActiveCount = allSubscriptions.filter(
    (s) => s.status === SubscriptionStatus.active && s.plan !== SubscriptionPlan.gratuit
  ).length;

  const arpuXof = calculateArpu(mrrXof, payingActiveCount);

  // 4. Calcul du Churn mensuel
  const canceledPayingThisMonthCount = allSubscriptions.filter(
    (s) =>
      s.status === SubscriptionStatus.canceled &&
      s.plan !== SubscriptionPlan.gratuit &&
      s.canceled_at &&
      new Date(s.canceled_at) >= startOfMonth
  ).length;

  // Base de calcul début de mois : payants actuellement actifs + payants annulés ce mois
  const activeAtStartOfMonthEstimate = payingActiveCount + canceledPayingThisMonthCount;
  const churnRateMonthly = calculateMonthlyChurnRate(
    canceledPayingThisMonthCount,
    activeAtStartOfMonthEstimate
  );

  // 5. Répartitions par plan et par statut
  const breakdownByPlan: Record<string, number> = {
    gratuit: 0,
    pro: 0,
    entreprise: 0,
    cabinet: 0,
  };

  const breakdownByStatus: Record<string, number> = {
    trialing: 0,
    active: 0,
    past_due: 0,
    canceled: 0,
    incomplete: 0,
  };

  for (const s of allSubscriptions) {
    if (breakdownByPlan[s.plan] !== undefined) breakdownByPlan[s.plan]++;
    if (breakdownByStatus[s.status] !== undefined) breakdownByStatus[s.status]++;
  }

  // 6. Liste des essais expirant sous 7 jours
  const expiringTrials = await prisma.subscription.findMany({
    where: {
      status: SubscriptionStatus.trialing,
      trial_ends_at: {
        gte: now,
        lte: sevenDaysFromNow,
      },
    },
    orderBy: { trial_ends_at: "asc" },
    take: 20,
    include: {
      company: {
        select: { id: true, name: true, ifu: true },
      },
    },
  });

  // 7. Liste des impayés (past_due)
  const overdueSubscriptions = await prisma.subscription.findMany({
    where: {
      status: SubscriptionStatus.past_due,
    },
    orderBy: { first_overdue_date: "asc" },
    take: 20,
    include: {
      company: {
        select: { id: true, name: true, ifu: true },
      },
    },
  });

  const formattedExpiringTrials = expiringTrials.map((s) => {
    const diffMs = s.trial_ends_at ? new Date(s.trial_ends_at).getTime() - now.getTime() : 0;
    const daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    return {
      id: s.id,
      companyId: s.company_id,
      companyName: s.company.name,
      companyIfu: s.company.ifu,
      plan: s.plan,
      trialEndsAt: s.trial_ends_at?.toISOString() || null,
      daysRemaining,
    };
  });

  const formattedOverdue = overdueSubscriptions.map((s) => {
    const overdueMs = s.first_overdue_date
      ? now.getTime() - new Date(s.first_overdue_date).getTime()
      : 0;
    const daysOverdue = Math.max(0, Math.floor(overdueMs / (1000 * 60 * 60 * 24)));
    return {
      id: s.id,
      companyId: s.company_id,
      companyName: s.company.name,
      companyIfu: s.company.ifu,
      plan: s.plan,
      amountXof: Number(s.amount_xof),
      billingFrequency: s.billing_frequency,
      firstOverdueDate: s.first_overdue_date?.toISOString() || null,
      daysOverdue,
    };
  });

  return adminSuccessResponse({
    metrics: {
      mrrXof: Number(mrrXof),
      mrrAtRiskXof: Number(mrrAtRiskXof),
      arpuXof: Number(arpuXof),
      churnRateMonthly,
      payingActiveCount,
      totalSubscriptions: allSubscriptions.length,
    },
    breakdownByPlan,
    breakdownByStatus,
    expiringTrials: formattedExpiringTrials,
    overdueSubscriptions: formattedOverdue,
  });
});
