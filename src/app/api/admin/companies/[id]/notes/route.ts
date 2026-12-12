import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { runAdminMutation } from "@/lib/admin/audit";
import { AdminAuditAction } from "@prisma/client";

const createNoteSchema = z.object({
  content: z.string().min(1, "Le contenu ne peut pas être vide").max(5000, "Le contenu ne peut pas dépasser 5 000 caractères"),
  isPinned: z.boolean().optional().default(false),
  reason: z.string().min(10, "Le motif d'audit doit comporter au moins 10 caractères").optional(),
});

export const GET = withAdmin(
  "notes:read",
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
      const { id } = await params;

      const company = await prisma.company.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!company) {
        return NextResponse.json(
          { success: false, data: null, error: "Entreprise introuvable" },
          { status: 404 }
        );
      }

      const notes = await prisma.adminCompanyNote.findMany({
        where: {
          company_id: id,
          deleted_at: null,
        },
        orderBy: [
          { is_pinned: "desc" },
          { created_at: "desc" },
        ],
        include: {
          admin: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
        },
      });

      return NextResponse.json({
        success: true,
        data: notes,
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
  async (req: NextRequest, { params, admin }: { params: Promise<{ id: string }>; admin: any }) => {
    try {
      const { id } = await params;
      const body = await req.json();
      const parsed = createNoteSchema.safeParse(body);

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

      const company = await prisma.company.findUnique({
        where: { id },
        select: { id: true, name: true },
      });

      if (!company) {
        return NextResponse.json(
          { success: false, data: null, error: "Entreprise introuvable" },
          { status: 404 }
        );
      }

      const reason = parsed.data.reason || `Ajout d'une note interne sur l'entreprise ${company.name}`;

      const note = await runAdminMutation({
        adminId: admin.id,
        action: AdminAuditAction.NOTE_CREATE,
        targetType: "AdminCompanyNote",
        reason,
        req,
        mutation: async (tx) => {
          const created = await tx.adminCompanyNote.create({
            data: {
              company_id: id,
              admin_id: admin.id,
              content: parsed.data.content,
              is_pinned: parsed.data.isPinned,
            },
            include: {
              admin: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  role: true,
                },
              },
            },
          });

          return {
            result: created,
            targetId: created.id,
            previousState: null,
            newState: {
              id: created.id,
              company_id: created.company_id,
              is_pinned: created.is_pinned,
              content_length: created.content.length,
            },
          };
        },
      });

      return NextResponse.json(
        {
          success: true,
          data: note,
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
