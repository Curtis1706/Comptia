import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { runAdminMutation } from "@/lib/admin/audit";
import { AdminAuditAction } from "@prisma/client";
import { invalidateSystemStatusCache } from "@/lib/system-status";

const maintenanceSchema = z.object({
  enabled: z.boolean(),
  message: z.string().max(1000).optional(),
  estimatedEndAt: z.string().datetime().optional().nullable(),
  scope: z.enum(["full", "read_only"]).optional().default("full"),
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
            error: "Seul un super administrateur peut basculer le mode maintenance",
          },
          { status: 403 }
        );
      }

      const body = await req.json();
      const parsed = maintenanceSchema.safeParse(body);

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

      const { enabled, message, estimatedEndAt, scope, reason } = parsed.data;

      const previousConfig = await prisma.systemConfig.upsert({
        where: { id: "singleton" },
        update: {},
        create: {
          id: "singleton",
          maintenance_mode: false,
          maintenance_scope: "full",
        },
      });

      const updated = await runAdminMutation({
        adminId: admin.id,
        action: AdminAuditAction.MAINTENANCE_TOGGLE,
        targetType: "SystemConfig",
        targetId: "singleton",
        reason,
        req,
        mutation: async (tx) => {
          const res = await tx.systemConfig.update({
            where: { id: "singleton" },
            data: {
              maintenance_mode: enabled,
              maintenance_message: message || null,
              maintenance_estimated_end_at: estimatedEndAt ? new Date(estimatedEndAt) : null,
              maintenance_scope: scope,
              updated_by_admin_id: admin.id,
            },
          });

          return {
            result: res,
            targetId: "singleton",
            previousState: {
              maintenance_mode: previousConfig.maintenance_mode,
              maintenance_scope: previousConfig.maintenance_scope,
              maintenance_message: previousConfig.maintenance_message,
              maintenance_estimated_end_at: previousConfig.maintenance_estimated_end_at,
            },
            newState: {
              maintenance_mode: res.maintenance_mode,
              maintenance_scope: res.maintenance_scope,
              maintenance_message: res.maintenance_message,
              maintenance_estimated_end_at: res.maintenance_estimated_end_at,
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
