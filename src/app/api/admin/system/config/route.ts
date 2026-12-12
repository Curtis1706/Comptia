import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { runAdminMutation } from "@/lib/admin/audit";
import { AdminAuditAction, Prisma } from "@prisma/client";
import { PLAN_LIMITS } from "@/lib/plans";
import { invalidateSystemStatusCache } from "@/lib/system-status";

const updateConfigSchema = z.object({
  default_ocr_quota: z.number().int().min(0, "Le quota OCR doit être entre 0 et 10 000").max(10000, "Le quota OCR doit être entre 0 et 10 000").optional(),
  max_invoice_per_month: z.number().int().min(1, "Le plafond de factures doit être entre 1 et 1 000 000").max(1000000, "Le plafond de factures doit être entre 1 et 1 000 000").optional(),
  dgi_alert_threshold: z.number().min(0.1, "Le seuil d'alerte DGI doit être entre 0.1% et 100%").max(100, "Le seuil d'alerte DGI doit être entre 0.1% et 100%").optional(),
  reason: z.string().min(10, "Le motif d'audit doit comporter au moins 10 caractères"),
});

export const GET = withAdmin(
  "system:read",
  async (_req: NextRequest) => {
    try {
      let config = await prisma.systemConfig.findUnique({
        where: { id: "singleton" },
      });

      if (!config) {
        config = await prisma.systemConfig.create({
          data: {
            id: "singleton",
            default_ocr_quota: 50,
            max_invoice_per_month: 1000,
            dgi_alert_threshold: new Prisma.Decimal(5.0),
          },
        });
      }

      return NextResponse.json({
        success: true,
        data: {
          config: {
            ...config,
            dgi_alert_threshold: Number(config.dgi_alert_threshold),
          },
          planLimits: PLAN_LIMITS,
          precedenceRule: "Ordre de priorité : Surcharge spécifique entreprise > Plan d'abonnement (PLAN_LIMITS) > Paramètres système par défaut (SystemConfig)",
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

export const PATCH = withAdmin(
  "system:write",
  async (req: NextRequest, { admin }: { admin: any }) => {
    try {
      if (admin.role !== "super_admin") {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "Seul un super administrateur peut modifier la configuration globale du système",
          },
          { status: 403 }
        );
      }

      const body = await req.json();
      const parsed = updateConfigSchema.safeParse(body);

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

      const { default_ocr_quota, max_invoice_per_month, dgi_alert_threshold, reason } = parsed.data;

      const previousConfig = await prisma.systemConfig.upsert({
        where: { id: "singleton" },
        update: {},
        create: {
          id: "singleton",
          default_ocr_quota: 50,
          max_invoice_per_month: 1000,
          dgi_alert_threshold: new Prisma.Decimal(5.0),
        },
      });

      const updated = await runAdminMutation({
        adminId: admin.id,
        action: AdminAuditAction.SYSTEM_CONFIG_UPDATE,
        targetType: "SystemConfig",
        targetId: "singleton",
        reason,
        req,
        mutation: async (tx) => {
          const res = await tx.systemConfig.update({
            where: { id: "singleton" },
            data: {
              ...(default_ocr_quota !== undefined ? { default_ocr_quota } : {}),
              ...(max_invoice_per_month !== undefined ? { max_invoice_per_month } : {}),
              ...(dgi_alert_threshold !== undefined
                ? { dgi_alert_threshold: new Prisma.Decimal(dgi_alert_threshold) }
                : {}),
              updated_by_admin_id: admin.id,
            },
          });

          return {
            result: res,
            targetId: "singleton",
            previousState: {
              default_ocr_quota: previousConfig.default_ocr_quota,
              max_invoice_per_month: previousConfig.max_invoice_per_month,
              dgi_alert_threshold: Number(previousConfig.dgi_alert_threshold),
            },
            newState: {
              default_ocr_quota: res.default_ocr_quota,
              max_invoice_per_month: res.max_invoice_per_month,
              dgi_alert_threshold: Number(res.dgi_alert_threshold),
            },
          };
        },
      });

      invalidateSystemStatusCache();

      return NextResponse.json({
        success: true,
        data: {
          ...updated,
          dgi_alert_threshold: Number(updated.dgi_alert_threshold),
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
