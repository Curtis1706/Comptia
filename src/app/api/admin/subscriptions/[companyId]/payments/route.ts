import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { AdminAuditAction, PaymentMethod, SubscriptionStatus, Prisma } from "@prisma/client";
import * as z from "zod";

const RecordPaymentSchema = z.object({
  amountXof: z.number().positive("Le montant doit être strictement supérieur à 0."),
  paymentMethod: z.nativeEnum(PaymentMethod, {
    errorMap: () => ({ message: "Méthode de paiement invalide." }),
  }),
  externalRef: z.string().min(3, "La référence externe doit comporter au moins 3 caractères."),
  paidAt: z.string().optional(),
  reason: z.string().min(10, "Le motif d'audit doit comporter au moins 10 caractères."),
});

/**
 * POST /api/admin/subscriptions/[companyId]/payments
 * Enregistrement manuel d'un paiement d'abonnement (virement, cash, MoMo vérifié).
 * Restaure le statut 'active' si 'past_due', prolonge la période et audite l'opération.
 * Anti-doublon strict sur externalRef (409 Conflict).
 * Permission requise : subscriptions:write
 */
export const POST = withAdmin(
  "subscriptions:write",
  async (req: NextRequest, { admin, params }) => {
    const { companyId } = params;
    const body = await req.json();

    const parsed = RecordPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(parsed.error.errors[0]?.message || "Données invalides.", 400);
    }

    const { amountXof, paymentMethod, externalRef, paidAt, reason } = parsed.data;

    // 1. Recherche de la souscription liée à l'entreprise
    const subscription = await prisma.subscription.findUnique({
      where: { company_id: companyId },
      include: {
        company: { select: { id: true, name: true, ifu: true } },
      },
    });

    if (!subscription) {
      return adminErrorResponse("Aucun abonnement trouvé pour cette entreprise.", 404);
    }

    // 2. Vérification anti-doublon sur externalRef
    const existingPayment = await prisma.subscriptionPayment.findUnique({
      where: { external_ref: externalRef.trim() },
    });

    if (existingPayment) {
      return adminErrorResponse(
        `La référence de paiement "${externalRef}" a déjà été enregistrée (ID: ${existingPayment.id}).`,
        409
      );
    }

    const paymentDate = paidAt ? new Date(paidAt) : new Date();
    const decimalAmount = new Prisma.Decimal(amountXof);

    // 3. Calcul de la prolongation de la période
    // Si la période actuelle est déjà expirée, on repart de maintenant, sinon de la fin de période actuelle
    const baseDate =
      new Date(subscription.current_period_end).getTime() > Date.now()
        ? new Date(subscription.current_period_end)
        : new Date();

    const newPeriodEnd = new Date(baseDate);
    if (subscription.billing_frequency === "yearly") {
      newPeriodEnd.setFullYear(newPeriodEnd.getFullYear() + 1);
    } else {
      newPeriodEnd.setMonth(newPeriodEnd.getMonth() + 1);
    }

    // 4. Transaction atomique
    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";
    const userAgent = req.headers.get("user-agent") || "Inconnu";

    const result = await prisma.$transaction(async (tx) => {
      // a) Création du paiement
      const payment = await tx.subscriptionPayment.create({
        data: {
          subscription_id: subscription.id,
          amount_xof: decimalAmount,
          payment_method: paymentMethod,
          status: "successful",
          external_ref: externalRef.trim(),
          paid_at: paymentDate,
        },
      });

      // b) Mise à jour de la souscription (active aussi une periode en essai 'trialing')
      const wasPastDueOrTrial =
        subscription.status === SubscriptionStatus.past_due ||
        subscription.status === SubscriptionStatus.trialing;
      const updatedSub = await tx.subscription.update({
        where: { id: subscription.id },
        data: {
          status: wasPastDueOrTrial ? SubscriptionStatus.active : subscription.status,
          first_overdue_date: null,
          current_period_end: newPeriodEnd,
          trial_reminder_j3_sent_at: null,
          trial_reminder_j1_sent_at: null,
          trial_expired_notified_at: null,
          renewal_reminder_sent_at: null,
        },
      });

      // c) Audit de l'enregistrement manuel
      await tx.adminAuditLog.create({
        data: {
          admin_id: admin.id,
          action: AdminAuditAction.SUBSCRIPTION_PAYMENT_RECORD,
          target_type: "Subscription",
          target_id: subscription.id,
          reason,
          ip_address: ipAddress,
          user_agent: userAgent,
          previous_state: {
            status: subscription.status,
            current_period_end: subscription.current_period_end.toISOString(),
            first_overdue_date: subscription.first_overdue_date?.toISOString() || null,
          },
          new_state: {
            payment_id: payment.id,
            amount_xof: amountXof,
            payment_method: paymentMethod,
            external_ref: externalRef.trim(),
            status: updatedSub.status,
            current_period_end: updatedSub.current_period_end.toISOString(),
            first_overdue_date: null,
          },
        },
      });

      return { payment, subscription: updatedSub };
    });

    return adminSuccessResponse({
      payment: {
        id: result.payment.id,
        amountXof: Number(result.payment.amount_xof),
        paymentMethod: result.payment.payment_method,
        externalRef: result.payment.external_ref,
        paidAt: result.payment.paid_at?.toISOString() || null,
      },
      subscription: {
        id: result.subscription.id,
        status: result.subscription.status,
        currentPeriodEnd: result.subscription.current_period_end.toISOString(),
      },
      message: "Paiement enregistré avec succès. Abonnement mis à jour.",
    });
  }
);
