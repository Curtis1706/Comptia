import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { runAdminMutation } from "@/lib/admin/audit";
import { AdminAuditAction } from "@prisma/client";
import { invalidateSystemStatusCache } from "@/lib/system-status";

const announcementSchema = z.object({
  active: z.boolean(),
  title: z.string().max(100, "Le titre ne peut pas dépasser 100 caractères").optional().nullable(),
  message: z.string().max(1000, "Le message ne peut pas dépasser 1 000 caractères").optional().nullable(),
  reason: z.string().min(10, "Le motif d'audit doit comporter au moins 10 caractères"),
});

export const POST = withAdmin(
  "system:write",
  async (req: NextRequest, { admin }: { admin: any }) => {
    try {
      if (admin.role !== "super_admin") {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "Seul un super administrateur peut publier une annonce globale",
          },
          { status: 403 }
        );
      }

      const body = await req.json();
      const parsed = announcementSchema.safeParse(body);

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

      const { active, title, message, reason } = parsed.data;

      const previousConfig = await prisma.systemConfig.upsert({
        where: { id: "singleton" },
        update: {},
        create: {
          id: "singleton",
          announcement_active: false,
        },
      });

      const updated = await runAdminMutation({
        adminId: admin.id,
        action: AdminAuditAction.GLOBAL_ANNOUNCEMENT_PUBLISH,
        targetType: "SystemConfig",
        targetId: "singleton",
        reason,
        req,
        mutation: async (tx) => {
          const res = await tx.systemConfig.update({
            where: { id: "singleton" },
            data: {
              announcement_active: active,
              announcement_title: title || null,
              announcement_message: message || null,
              updated_by_admin_id: admin.id,
            },
          });

          return {
            result: res,
            targetId: "singleton",
            previousState: {
              announcement_active: previousConfig.announcement_active,
              announcement_title: previousConfig.announcement_title,
              announcement_message: previousConfig.announcement_message,
            },
            newState: {
              announcement_active: res.announcement_active,
              announcement_title: res.announcement_title,
              announcement_message: res.announcement_message,
            },
          };
        },
      });

      invalidateSystemStatusCache();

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
