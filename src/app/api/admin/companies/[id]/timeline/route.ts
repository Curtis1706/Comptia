import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";

export const GET = withAdmin(
  "companies:read",
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
      const { id } = await params;
      const searchParams = req.nextUrl.searchParams;
      const cursorParam = searchParams.get("cursor");
      const limit = Math.min(Math.max(Number(searchParams.get("limit") || 20), 1), 100);

      const company = await prisma.company.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          users: { select: { id: true } },
          subscription: { select: { id: true } },
        },
      });

      if (!company) {
        return NextResponse.json(
          { success: false, data: null, error: "Entreprise introuvable" },
          { status: 404 }
        );
      }

      const userIds = company.users.map((u) => u.id);
      const subscriptionId = company.subscription?.id;

      const cursorDate = cursorParam ? new Date(cursorParam) : undefined;
      const dateFilter = cursorDate ? { lt: cursorDate } : undefined;

      // 1. Notes internes
      const notes = await prisma.adminCompanyNote.findMany({
        where: {
          company_id: id,
          deleted_at: null,
          ...(dateFilter ? { created_at: dateFilter } : {}),
        },
        orderBy: { created_at: "desc" },
        take: limit,
        include: {
          admin: {
            select: { id: true, name: true, role: true },
          },
        },
      });

      // 2. AdminAuditLog ciblant l'entreprise, ses utilisateurs ou sa souscription
      const targetConditions: any[] = [
        { target_type: "Company", target_id: id },
      ];
      if (userIds.length > 0) {
        targetConditions.push({ target_type: "User", target_id: { in: userIds } });
      }
      if (subscriptionId) {
        targetConditions.push({ target_type: "Subscription", target_id: subscriptionId });
      }

      const auditLogs = await prisma.adminAuditLog.findMany({
        where: {
          OR: targetConditions,
          ...(dateFilter ? { created_at: dateFilter } : {}),
        },
        orderBy: { created_at: "desc" },
        take: limit,
        include: {
          admin: {
            select: { id: true, name: true, role: true },
          },
        },
      });

      // 3. E-mails système envoyés
      const emails = await prisma.platformEmail.findMany({
        where: {
          company_id: id,
          ...(dateFilter ? { created_at: dateFilter } : {}),
        },
        orderBy: { created_at: "desc" },
        take: limit,
        include: {
          admin: {
            select: { id: true, name: true, role: true },
          },
        },
      });

      // 4. Règlements d'abonnements
      const payments = subscriptionId
        ? await prisma.subscriptionPayment.findMany({
            where: {
              subscription_id: subscriptionId,
              ...(dateFilter ? { created_at: dateFilter } : {}),
            },
            orderBy: { created_at: "desc" },
            take: limit,
          })
        : [];

      // Mapper en entrées de chronologie unifiées
      type TimelineEntry = {
        id: string;
        type: "note" | "audit" | "email" | "payment";
        at: string;
        actor: {
          id?: string;
          name: string;
          role?: string;
        };
        summary: string;
        metadata?: any;
      };

      const timeline: TimelineEntry[] = [];

      for (const n of notes) {
        timeline.push({
          id: `note-${n.id}`,
          type: "note",
          at: n.created_at.toISOString(),
          actor: {
            id: n.admin.id,
            name: n.admin.name,
            role: n.admin.role,
          },
          summary: n.is_pinned
            ? `Note épinglée : ${n.content.slice(0, 120)}${n.content.length > 120 ? "..." : ""}`
            : `Note interne : ${n.content.slice(0, 120)}${n.content.length > 120 ? "..." : ""}`,
          metadata: {
            noteId: n.id,
            content: n.content,
            isPinned: n.is_pinned,
          },
        });
      }

      for (const a of auditLogs) {
        timeline.push({
          id: `audit-${a.id}`,
          type: "audit",
          at: a.created_at.toISOString(),
          actor: {
            id: a.admin.id,
            name: a.admin.name,
            role: a.admin.role,
          },
          summary: `Action admin [${a.action}] sur ${a.target_type}${a.reason ? ` : ${a.reason}` : ""}`,
          metadata: {
            auditId: a.id,
            action: a.action,
            targetType: a.target_type,
            targetId: a.target_id,
            reason: a.reason,
            diff: {
              before: a.previous_state,
              after: a.new_state,
            },
          },
        });
      }

      for (const e of emails) {
        timeline.push({
          id: `email-${e.id}`,
          type: "email",
          at: e.created_at.toISOString(),
          actor: {
            id: e.admin.id,
            name: e.admin.name,
            role: e.admin.role,
          },
          summary: `E-mail système envoyé : ${e.subject} (${e.template}) vers ${e.to_email}`,
          metadata: {
            emailId: e.id,
            template: e.template,
            toEmail: e.to_email,
            status: e.status,
            error: e.error,
          },
        });
      }

      for (const p of payments) {
        timeline.push({
          id: `payment-${p.id}`,
          type: "payment",
          at: p.created_at.toISOString(),
          actor: {
            name: "Système / Admin",
          },
          summary: `Paiement ${Number(p.amount_xof).toLocaleString("fr-FR")} FCFA (${p.payment_method}) - Statut : ${p.status}`,
          metadata: {
            paymentId: p.id,
            amountXof: Number(p.amount_xof),
            status: p.status,
            externalRef: p.external_ref,
            paidAt: p.paid_at,
          },
        });
      }

      // Trier de manière décroissante par date
      timeline.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

      // Tronquer au limit
      const paginated = timeline.slice(0, limit);
      const nextCursor = paginated.length === limit ? paginated[paginated.length - 1].at : null;

      return NextResponse.json({
        success: true,
        data: {
          items: paginated,
          nextCursor,
          hasMore: nextCursor !== null,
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
