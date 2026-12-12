import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { runAdminMutation } from "@/lib/admin/audit";
import { AdminAuditAction } from "@prisma/client";

const updateNoteSchema = z.object({
  content: z.string().min(1, "Le contenu ne peut pas être vide").max(5000, "Le contenu ne peut pas dépasser 5 000 caractères").optional(),
  isPinned: z.boolean().optional(),
  reason: z.string().min(10, "Le motif d'audit doit comporter au moins 10 caractères").optional(),
});

const deleteNoteSchema = z.object({
  reason: z.string().min(10, "Le motif de suppression doit comporter au moins 10 caractères"),
});

export const PATCH = withAdmin(
  "notes:write",
  async (req: NextRequest, { params, admin }: { params: Promise<{ noteId: string }>; admin: any }) => {
    try {
      const { noteId } = await params;
      const body = await req.json();
      const parsed = updateNoteSchema.safeParse(body);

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

      if (parsed.data.content === undefined && parsed.data.isPinned === undefined) {
        return NextResponse.json(
          { success: false, data: null, error: "Aucune modification spécifiée" },
          { status: 400 }
        );
      }

      const existingNote = await prisma.adminCompanyNote.findUnique({
        where: { id: noteId },
      });

      if (!existingNote || existingNote.deleted_at !== null) {
        return NextResponse.json(
          { success: false, data: null, error: "Note introuvable ou supprimée" },
          { status: 404 }
        );
      }

      // Seul l'auteur ou un super_admin peut modifier la note
      const isAuthor = existingNote.admin_id === admin.id;
      const isSuperAdmin = admin.role === "super_admin";
      if (!isAuthor && !isSuperAdmin) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "Seul l'auteur de la note ou un super administrateur peut la modifier",
          },
          { status: 403 }
        );
      }

      const reason = parsed.data.reason || `Modification de la note interne (${existingNote.id})`;

      const updated = await runAdminMutation({
        adminId: admin.id,
        action: AdminAuditAction.NOTE_UPDATE,
        targetType: "AdminCompanyNote",
        reason,
        req,
        mutation: async (tx) => {
          const res = await tx.adminCompanyNote.update({
            where: { id: noteId },
            data: {
              ...(parsed.data.content !== undefined ? { content: parsed.data.content } : {}),
              ...(parsed.data.isPinned !== undefined ? { is_pinned: parsed.data.isPinned } : {}),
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
            result: res,
            targetId: res.id,
            previousState: {
              content_length: existingNote.content.length,
              is_pinned: existingNote.is_pinned,
            },
            newState: {
              content_length: res.content.length,
              is_pinned: res.is_pinned,
            },
          };
        },
      });

      return NextResponse.json({
        success: true,
        data: updated,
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

export const DELETE = withAdmin(
  "notes:write",
  async (req: NextRequest, { params, admin }: { params: Promise<{ noteId: string }>; admin: any }) => {
    try {
      const { noteId } = await params;

      // Seul super_admin peut supprimer une note
      if (admin.role !== "super_admin") {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "Seul un super administrateur peut supprimer une note interne",
          },
          { status: 403 }
        );
      }

      let reason = "Suppression de la note interne";
      try {
        const body = await req.json();
        const parsed = deleteNoteSchema.safeParse(body);
        if (parsed.success) {
          reason = parsed.data.reason;
        } else if (parsed.error.issues[0]?.message) {
          return NextResponse.json(
            { success: false, data: null, error: parsed.error.issues[0].message },
            { status: 400 }
          );
        }
      } catch {
        // En cas de DELETE sans body ou avec query param reason
        const urlReason = req.nextUrl.searchParams.get("reason");
        if (urlReason && urlReason.length >= 10) {
          reason = urlReason;
        } else {
          return NextResponse.json(
            { success: false, data: null, error: "Un motif de suppression d'au moins 10 caractères est requis" },
            { status: 400 }
          );
        }
      }

      const existingNote = await prisma.adminCompanyNote.findUnique({
        where: { id: noteId },
      });

      if (!existingNote || existingNote.deleted_at !== null) {
        return NextResponse.json(
          { success: false, data: null, error: "Note introuvable ou déjà supprimée" },
          { status: 404 }
        );
      }

      await runAdminMutation({
        adminId: admin.id,
        action: AdminAuditAction.NOTE_DELETE,
        targetType: "AdminCompanyNote",
        reason,
        req,
        mutation: async (tx) => {
          const res = await tx.adminCompanyNote.update({
            where: { id: noteId },
            data: {
              deleted_at: new Date(),
            },
          });

          return {
            result: res,
            targetId: res.id,
            previousState: {
              deleted_at: null,
              content_length: existingNote.content.length,
            },
            newState: {
              deleted_at: res.deleted_at,
            },
          };
        },
      });

      return NextResponse.json({
        success: true,
        data: { id: noteId, deleted: true },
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
