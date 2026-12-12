import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { sendSystemEmail } from "@/lib/email";
import { EMAIL_TEMPLATES } from "@/lib/admin/email-templates";
import { AdminAuditAction, SubscriptionStatus } from "@prisma/client";

/**
 * POST /api/admin/subscriptions/[companyId]/remind
 * Envoi d'une relance amiable de paiement pour un abonnement impayé.
 * Règle stricte anti-spam : maximum 1 relance tous les 3 jours (409 sinon).
 * Destinataire dérivé exclusivement de la base (owner / admin).
 * Permission requise : subscriptions:write
 */
export const POST = withAdmin(
  "subscriptions:write",
  async (req: NextRequest, admin, { params }: { params: Promise<{ companyId: string }> }) => {
    const { companyId } = await params;

    // 1. Recherche de la souscription et de l'entreprise
    const subscription = await prisma.subscription.findUnique({
      where: { company_id: companyId },
      include: {
        company: {
          include: {
            users: {
              where: { is_active: true },
              orderBy: [{ role: "asc" }, { created_at: "asc" }], // owner en premier
              take: 1,
            },
          },
        },
      },
    });

    if (!subscription) {
      return adminErrorResponse("Abonnement introuvable pour cette entreprise.", 404);
    }

    if (subscription.status !== SubscriptionStatus.past_due) {
      return adminErrorResponse("Cette entreprise n'a aucun impayé d'abonnement en cours.", 400);
    }

    const recipientUser = subscription.company.users[0];
    if (!recipientUser?.email) {
      return adminErrorResponse(
        "Aucun utilisateur actif avec adresse e-mail valide n'a été trouvé pour cette entreprise.",
        400
      );
    }

    // 2. Contrôle de fréquence : 1 relance maximum tous les 3 jours (72 heures)
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const recentReminder = await prisma.platformEmail.findFirst({
      where: {
        company_id: companyId,
        template: "relance_paiement",
        created_at: { gte: threeDaysAgo },
      },
      orderBy: { created_at: "desc" },
    });

    if (recentReminder) {
      const elapsedHours = Math.round(
        (Date.now() - new Date(recentReminder.created_at).getTime()) / (1000 * 60 * 60)
      );
      return adminErrorResponse(
        `Une relance a déjà été envoyée à cette entreprise il y a ${elapsedHours} heure(s). La politique Ceilow limite les relances à 1 tous les 3 jours.`,
        409
      );
    }

    // 3. Préparation des variables du modèle
    const templateDef = EMAIL_TEMPLATES["relance_paiement"];
    const now = new Date();
    const overdueMs = subscription.first_overdue_date
      ? now.getTime() - new Date(subscription.first_overdue_date).getTime()
      : 0;
    const daysOverdue = Math.max(0, Math.floor(overdueMs / (1000 * 60 * 60 * 24)));

    const variables = {
      companyName: subscription.company.name,
      contactName: recipientUser.name || "Client",
      amountXof: Number(subscription.amount_xof),
      dueDate: subscription.current_period_end.toLocaleDateString("fr-FR"),
      daysOverdue,
    };

    const subject = templateDef.renderSubject(variables);
    const text = templateDef.renderText(variables);
    const html = templateDef.renderHtml(variables);

    // 4. Envoi effectif de l'e-mail
    const emailResult = await sendSystemEmail({
      to: recipientUser.email,
      subject,
      text,
      html,
    });

    // 5. Journalisation dans PlatformEmail
    const recordedEmail = await prisma.platformEmail.create({
      data: {
        company_id: companyId,
        user_id: recipientUser.id,
        template: "relance_paiement",
        subject,
        to_email: recipientUser.email,
        sent_by_admin_id: admin.id,
        status: emailResult.success ? "sent" : "failed",
        error: emailResult.error || null,
      },
    });

    // 6. Audit de l'envoi
    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";
    const userAgent = req.headers.get("user-agent") || "Inconnu";

    await prisma.adminAuditLog.create({
      data: {
        admin_id: admin.id,
        action: AdminAuditAction.PLATFORM_EMAIL_SENT,
        target_type: "PlatformEmail",
        target_id: recordedEmail.id,
        reason: `Envoi de relance amiable d'impayé (${daysOverdue} jours de retard, montant: ${variables.amountXof} XOF)`,
        ip_address: ipAddress,
        user_agent: userAgent,
        new_state: {
          email_id: recordedEmail.id,
          recipient: recipientUser.email,
          template: "relance_paiement",
          status: recordedEmail.status,
        },
      },
    });

    return adminSuccessResponse({
      emailId: recordedEmail.id,
      recipient: recipientUser.email,
      sentAt: recordedEmail.created_at.toISOString(),
      status: recordedEmail.status,
      message: "Relance amiable transmise avec succès au destinataire officiel de l'entreprise.",
    });
  }
);
