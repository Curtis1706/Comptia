import { NextRequest } from "next/server";
import { after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminErrorResponse, adminSuccessResponse } from "@/lib/admin/api-response";
import { AdminAuditAction, SubscriptionStatus } from "@prisma/client";
import { sendSaasPaymentDecisionEmail } from "@/lib/email";
import { getPlanLabel } from "@/constants/subscription-plans";

const ReviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().optional(),
});

/**
 * POST /api/admin/subscriptions/payments/[id]/review
 * Valide ou refuse un justificatif Mobile Money soumis par un client (Q5 Option A).
 */
export const POST = withAdmin(
  "subscriptions:write",
  async (req: NextRequest, { admin, params }) => {
    const id = params?.id;
    if (!id) return adminErrorResponse("Identifiant paiement manquant", 400);

    const body = await req.json().catch(() => null);
    const parsed = ReviewSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse("Parametres de decision invalides.", 400);
    }

    const { decision, reason } = parsed.data;
    if (decision === "reject" && (!reason || reason.trim().length < 5)) {
      return adminErrorResponse(
        "Un motif d'au moins 5 caracteres est obligatoire pour refuser un justificatif.",
        400
      );
    }

    const payment = await prisma.subscriptionPayment.findUnique({
      where: { id },
      include: {
        subscription: {
          include: {
            company: {
              select: {
                id: true,
                name: true,
                email: true,
                users: {
                  where: { is_active: true, role: { in: ["owner", "admin"] } },
                  orderBy: { created_at: "asc" },
                  take: 1,
                  select: { email: true },
                },
              },
            },
          },
        },
      },
    });

    if (!payment) {
      return adminErrorResponse("Justificatif de paiement introuvable.", 404);
    }
    if (payment.status !== "pending") {
      return adminErrorResponse("Ce justificatif a deja ete traite.", 409);
    }

    const now = new Date();
    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";
    const userAgent = req.headers.get("user-agent") || "Inconnu";

    const sub = payment.subscription;
    const targetPlan = payment.target_plan ?? sub.plan;
    const targetFreq = payment.target_frequency ?? sub.billing_frequency;

    const ownerEmail =
      sub.company.users[0]?.email || sub.company.email || null;
    const planLabel = getPlanLabel(targetPlan);
    const amountXof = Math.round(Number(payment.amount_xof));

    if (decision === "approve") {
      // Si la periode actuelle est deja active (hors gratuit et hors trial) et future, on prolonge depuis current_period_end, sinon depuis maintenant
      const extendFromCurrent =
        sub.plan !== "gratuit" &&
        sub.status === SubscriptionStatus.active &&
        sub.current_period_end.getTime() > now.getTime();
      const baseDate = extendFromCurrent ? new Date(sub.current_period_end) : new Date(now);
      const newPeriodEnd = new Date(baseDate);
      if (targetFreq === "yearly") {
        newPeriodEnd.setFullYear(newPeriodEnd.getFullYear() + 1);
      } else {
        newPeriodEnd.setMonth(newPeriodEnd.getMonth() + 1);
      }

      const result = await prisma.$transaction(async (tx) => {
        const updatedPayment = await tx.subscriptionPayment.update({
          where: { id: payment.id },
          data: {
            status: "successful",
            paid_at: now,
            reviewed_by_admin_id: admin.id,
            reviewed_at: now,
            rejection_reason: null,
          },
        });

        const updatedSub = await tx.subscription.update({
          where: { id: sub.id },
          data: {
            plan: targetPlan,
            status: SubscriptionStatus.active,
            billing_frequency: targetFreq,
            amount_xof: payment.amount_xof,
            current_period_start: extendFromCurrent ? sub.current_period_start : now,
            current_period_end: newPeriodEnd,
            first_overdue_date: null,
            trial_reminder_j3_sent_at: null,
            trial_reminder_j1_sent_at: null,
            trial_expired_notified_at: null,
            renewal_reminder_sent_at: null,
          },
        });

        await tx.adminAuditLog.create({
          data: {
            admin_id: admin.id,
            action: AdminAuditAction.SUBSCRIPTION_PAYMENT_APPROVE,
            target_type: "SubscriptionPayment",
            target_id: payment.id,
            reason: reason || `Validation paiement ${payment.external_ref || payment.id}`,
            ip_address: ipAddress,
            user_agent: userAgent,
            previous_state: {
              payment_status: payment.status,
              plan: sub.plan,
              status: sub.status,
              current_period_end: sub.current_period_end.toISOString(),
            },
            new_state: {
              payment_status: "successful",
              plan: updatedSub.plan,
              status: updatedSub.status,
              billing_frequency: updatedSub.billing_frequency,
              current_period_end: updatedSub.current_period_end.toISOString(),
            },
          },
        });

        return { updatedPayment, updatedSub };
      });

      if (ownerEmail) {
        const sendTask = async () => {
          await sendSaasPaymentDecisionEmail({
            to: ownerEmail,
            companyName: sub.company.name,
            decision: "approved",
            planLabel,
            amountXof,
            periodEnd: result.updatedSub.current_period_end,
          });
        };
        try {
          after(sendTask);
        } catch {
          void sendTask();
        }
      }

      return adminSuccessResponse(
        {
          id: result.updatedPayment.id,
          status: result.updatedPayment.status,
          subscription: {
            plan: result.updatedSub.plan,
            status: result.updatedSub.status,
            currentPeriodEnd: result.updatedSub.current_period_end.toISOString(),
          },
        },
        `Paiement valide. L'entreprise ${sub.company.name} est active sur ${planLabel}.`
      );
    }

    // Decision === "reject"
    const rejectReason = reason!.trim();
    const rejected = await prisma.$transaction(async (tx) => {
      const updatedPayment = await tx.subscriptionPayment.update({
        where: { id: payment.id },
        data: {
          status: "rejected",
          rejection_reason: rejectReason,
          reviewed_by_admin_id: admin.id,
          reviewed_at: now,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          admin_id: admin.id,
          action: AdminAuditAction.SUBSCRIPTION_PAYMENT_REJECT,
          target_type: "SubscriptionPayment",
          target_id: payment.id,
          reason: rejectReason,
          ip_address: ipAddress,
          user_agent: userAgent,
          previous_state: { payment_status: payment.status },
          new_state: { payment_status: "rejected", rejection_reason: rejectReason },
        },
      });

      return updatedPayment;
    });

    if (ownerEmail) {
      const sendTask = async () => {
        await sendSaasPaymentDecisionEmail({
          to: ownerEmail,
          companyName: sub.company.name,
          decision: "rejected",
          planLabel,
          amountXof,
          reason: rejectReason,
        });
      };
      try {
        after(sendTask);
      } catch {
        void sendTask();
      }
    }

    return adminSuccessResponse(
      {
        id: rejected.id,
        status: rejected.status,
        rejection_reason: rejected.rejection_reason,
      },
      "Justificatif refuse et client notifie par e-mail."
    );
  }
);
