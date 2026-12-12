import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { runAdminMutation } from "@/lib/admin/audit";
import { AdminAuditAction } from "@prisma/client";
import { EMAIL_TEMPLATES } from "@/lib/admin/email-templates";
import { sendSystemEmail } from "@/lib/email";

const sendEmailSchema = z.object({
  companyId: z.string().min(1, "L'identifiant entreprise est requis"),
  userId: z.string().optional(),
  template: z.string().min(1, "Le modèle d'e-mail est requis"),
  variables: z.record(z.string(), z.any()),
  reason: z.string().min(10, "Le motif d'audit doit comporter au moins 10 caractères"),
});

export const GET = withAdmin(
  "notes:read",
  async (req: NextRequest) => {
    try {
      const { searchParams } = new URL(req.url);
      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
      const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get("pageSize") || "20", 10)));
      const companyId = searchParams.get("companyId") || undefined;
      const status = searchParams.get("status") || undefined;

      const where: any = {
        ...(companyId ? { company_id: companyId } : {}),
        ...(status ? { status } : {}),
      };

      const [total, emails] = await Promise.all([
        prisma.platformEmail.count({ where }),
        prisma.platformEmail.findMany({
          where,
          orderBy: { created_at: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          include: {
            company: {
              select: { id: true, name: true, ifu: true },
            },
            admin: {
              select: { id: true, name: true, email: true },
            },
          },
        }),
      ]);

      return NextResponse.json({
        success: true,
        data: {
          items: emails,
          pagination: {
            total,
            page,
            pageSize,
            totalPages: Math.ceil(total / pageSize),
          },
        },
        error: null,
      });
    } catch (err: any) {
      return NextResponse.json(
        { success: false, data: null, error: err.message || "Erreur interne" },
        { status: 500 }
      );
    }
  }
);

export const POST = withAdmin(
  "notes:write",
  async (req: NextRequest, { admin }: { admin: any }) => {
    try {
      const isPreview = req.nextUrl.searchParams.get("preview") === "true";
      const body = await req.json();
      const parsed = sendEmailSchema.safeParse(body);

      if (!parsed.success) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: parsed.error.issues[0]?.message || "Données invalides",
          },
          { status: 400 }
        );
      }

      const { companyId, userId, template: templateId, variables, reason } = parsed.data;

      const templateDef = EMAIL_TEMPLATES[templateId];
      if (!templateDef) {
        return NextResponse.json(
          { success: false, data: null, error: `Modèle d'e-mail inconnu : ${templateId}` },
          { status: 400 }
        );
      }

      // Valider les variables via le schéma Zod du modèle
      const validatedVars = templateDef.schema.safeParse(variables);
      if (!validatedVars.success) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: `Variables invalides pour le modèle ${templateDef.name} : ${validatedVars.error.issues[0]?.message}`,
          },
          { status: 400 }
        );
      }

      // 1. Trouver l'entreprise et dériver le destinataire STRICTEMENT depuis la base de données
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        include: {
          users: {
            take: 5,
            orderBy: { created_at: "asc" },
            select: { id: true, name: true, email: true, role: true },
          },
        },
      });

      if (!company) {
        return NextResponse.json(
          { success: false, data: null, error: "Entreprise introuvable" },
          { status: 404 }
        );
      }

      let targetUser = userId
        ? company.users.find((u) => u.id === userId)
        : company.users[0];

      let targetEmail = targetUser?.email || company.email;
      let targetUserId = targetUser?.id || null;

      if (!targetEmail) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "Aucune adresse e-mail vérifiée n'est enregistrée pour cette entreprise",
          },
          { status: 400 }
        );
      }

      // Rendu de l'e-mail
      const subject = templateDef.renderSubject(validatedVars.data);
      const text = templateDef.renderText(validatedVars.data);
      const html = templateDef.renderHtml(validatedVars.data);

      // Si mode prévisualisation : renvoyer immédiatement sans envoi ni audit
      if (isPreview) {
        return NextResponse.json({
          success: true,
          data: {
            preview: true,
            to: targetEmail,
            recipientName: targetUser?.name || company.name,
            subject,
            text,
            html,
          },
          error: null,
        });
      }

      // Vérification du quota journalier (max 5 e-mails / entreprise / jour)
      const oneDayAgo = new Date(Date.now() - 24 * 3600 * 1000);
      const recentEmailsCount = await prisma.platformEmail.count({
        where: {
          company_id: companyId,
          created_at: { gte: oneDayAgo },
        },
      });

      if (recentEmailsCount >= 5) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "Limite quotidienne de 5 e-mails système par entreprise atteinte. Réessayez dans 24 heures.",
          },
          { status: 429 }
        );
      }

      // Envoi réel
      const sendResult = await sendSystemEmail({
        to: targetEmail,
        subject,
        text,
        html,
      });

      // Journalisation et audit
      const emailRecord = await runAdminMutation({
        adminId: admin.id,
        action: AdminAuditAction.PLATFORM_EMAIL_SENT,
        targetType: "PlatformEmail",
        reason,
        req,
        mutation: async (tx) => {
          const created = await tx.platformEmail.create({
            data: {
              company_id: companyId,
              user_id: targetUserId,
              template: templateId,
              subject,
              to_email: targetEmail,
              sent_by_admin_id: admin.id,
              status: sendResult.success ? "sent" : "failed",
              error: sendResult.error || null,
            },
          });

          return {
            result: created,
            targetId: created.id,
            previousState: null,
            newState: {
              company_id: companyId,
              template: templateId,
              to: targetEmail,
              status: created.status,
              error: created.error,
            },
          };
        },
      });

      return NextResponse.json(
        {
          success: true,
          data: emailRecord,
          error: null,
        },
        { status: 201 }
      );
    } catch (err: any) {
      return NextResponse.json(
        { success: false, data: null, error: err.message || "Erreur interne" },
        { status: 500 }
      );
    }
  }
);
