import { Prisma } from "@prisma/client";

export interface SubscriptionFinancialItem {
  id?: string;
  plan: string;
  status: string;
  billing_frequency: string;
  amount_xof: Prisma.Decimal | number | string;
  canceled_at?: Date | null;
}

/**
 * Calcule le MRR mensualisé strict en XOF pour une souscription donnée.
 * Règle d'or Ceilow : Seules les souscriptions en statut 'active' contribuent au MRR.
 * Exclut formellement : trialing, past_due, canceled, incomplete.
 */
export function calculateSubscriptionMonthlyContribution(sub: SubscriptionFinancialItem): Prisma.Decimal {
  if (sub.status !== "active") {
    return new Prisma.Decimal(0);
  }

  const rawAmount = new Prisma.Decimal(sub.amount_xof);

  if (sub.billing_frequency === "yearly") {
    // Division exacte par 12 en Decimal
    return rawAmount.dividedBy(12).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  }

  return rawAmount.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

/**
 * Calcule le montant à risque pour une souscription en statut 'past_due'.
 */
export function calculateSubscriptionAtRiskContribution(sub: SubscriptionFinancialItem): Prisma.Decimal {
  if (sub.status !== "past_due") {
    return new Prisma.Decimal(0);
  }

  const rawAmount = new Prisma.Decimal(sub.amount_xof);

  if (sub.billing_frequency === "yearly") {
    return rawAmount.dividedBy(12).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  }

  return rawAmount.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

/**
 * Calcule le MRR global et le MRR à risque d'une liste de souscriptions.
 */
export function calculateTotalMrr(subscriptions: SubscriptionFinancialItem[]): {
  mrrXof: Prisma.Decimal;
  mrrAtRiskXof: Prisma.Decimal;
} {
  let mrr = new Prisma.Decimal(0);
  let atRisk = new Prisma.Decimal(0);

  for (const sub of subscriptions) {
    if (sub.status === "active") {
      mrr = mrr.plus(calculateSubscriptionMonthlyContribution(sub));
    } else if (sub.status === "past_due") {
      atRisk = atRisk.plus(calculateSubscriptionAtRiskContribution(sub));
    }
  }

  return {
    mrrXof: mrr.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP),
    mrrAtRiskXof: atRisk.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP),
  };
}

/**
 * Calcule l'ARPU (Average Revenue Per User) :
 * ARPU = MRR / nombre de souscriptions actives payantes (plan != 'gratuit').
 * Retourne 0 si aucun client payant.
 */
export function calculateArpu(
  mrrXof: Prisma.Decimal,
  payingActiveSubscriptionsCount: number
): Prisma.Decimal {
  if (payingActiveSubscriptionsCount <= 0) {
    return new Prisma.Decimal(0);
  }

  return mrrXof
    .dividedBy(payingActiveSubscriptionsCount)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
}

/**
 * Calcule le taux d'attrition mensuel (Monthly Churn Rate) en pourcentage :
 * Taux = (souscriptions payantes passées en canceled dans le mois / total souscriptions payantes actives début mois) * 100.
 */
export function calculateMonthlyChurnRate(
  canceledPayingCountInMonth: number,
  activePayingCountAtStartOfMonth: number
): number {
  if (activePayingCountAtStartOfMonth <= 0) {
    return 0;
  }

  const rate = (canceledPayingCountInMonth / activePayingCountAtStartOfMonth) * 100;
  return Number(rate.toFixed(2));
}
