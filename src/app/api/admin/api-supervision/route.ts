import { NextRequest } from "next/server";
import { z } from "zod";
import { AdminAuditAction, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminErrorResponse, adminSuccessResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { generatePrefixedToken, hashApiKey } from "@/lib/crypto";
import { API_V1_PRESETS, API_V1_SCOPES } from "@/lib/validators/api-v1";
import { WebhookOutboxService } from "@/lib/services/webhook-outbox.service";

const CreatePartnerSchema = z.object({
  action: z.literal("create_partner"),
  name: z.string().trim().min(2, "Nom partenaire requis (min 2 car.)").max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Le slug ne doit contenir que minuscules, chiffres et tirets"),
  ownerEmail: z.string().trim().email("Adresse email proprietaire invalide"),
  redirectUris: z
    .array(z.string().trim().url("URL de redirection invalide"))
    .min(1, "Au moins une redirect_uri HTTPS requise"),
  defaultScopes: z.array(z.enum(API_V1_SCOPES)).min(1).optional(),
  isVerified: z.boolean().default(false),
  reason: z.string().trim().min(10, "Motif d'audit obligatoire (min. 10 caracteres)"),
});

const TogglePartnerSchema = z.object({
  action: z.literal("toggle_partner"),
  partnerAppId: z.string().min(1),
  field: z.enum(["is_active", "is_verified"]),
  value: z.boolean(),
  reason: z.string().trim().min(10, "Motif d'audit obligatoire (min. 10 caracteres)"),
});

const RevokeKeySchema = z.object({
  action: z.literal("revoke_key"),
  apiKeyId: z.string().min(1),
  reason: z.string().trim().min(10, "Motif d'audit obligatoire (min. 10 caracteres)"),
});

const RetryWebhookSchema = z.object({
  action: z.literal("retry_webhook"),
  deliveryId: z.string().min(1),
  reason: z.string().trim().min(10, "Motif d'audit obligatoire (min. 10 caracteres)"),
});

const AdminApiActionSchema = z.discriminatedUnion("action", [
  CreatePartnerSchema,
  TogglePartnerSchema,
  RevokeKeySchema,
  RetryWebhookSchema,
]);

/**
 * GET /api/admin/api-supervision
 * Supervision globale de l'API v1 : logs d'appels, clés clients, PartnerApps OAuth2 et Webhooks.
 */
export const GET = withAdmin("system:read", async (req: NextRequest) => {
  const url = req.nextUrl;
  const environment = url.searchParams.get("environment");
  const statusGroup = url.searchParams.get("statusGroup");
  const q = url.searchParams.get("q")?.trim() || "";

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const logWhere: Prisma.ApiCallLogWhereInput = {};
  if (environment === "test" || environment === "live") {
    logWhere.environment = environment;
  }
  if (statusGroup === "2xx") {
    logWhere.status_code = { gte: 200, lt: 300 };
  } else if (statusGroup === "4xx") {
    logWhere.status_code = { gte: 400, lt: 500 };
  } else if (statusGroup === "5xx") {
    logWhere.status_code = { gte: 500 };
  }
  if (q) {
    logWhere.OR = [
      { route: { contains: q, mode: "insensitive" } },
      { request_id: { contains: q, mode: "insensitive" } },
      { error_code: { contains: q, mode: "insensitive" } },
      { company: { name: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [
    calls24h,
    errors24h,
    latencyAgg24h,
    testCalls24h,
    liveCalls24h,
    activeTestKeys,
    activeLiveKeys,
    partnerApps,
    apiKeys,
    callLogs,
    webhookDeliveries,
    failingWebhooksCount,
  ] = await Promise.all([
    prisma.apiCallLog.count({ where: { created_at: { gte: since24h } } }),
    prisma.apiCallLog.count({
      where: { created_at: { gte: since24h }, status_code: { gte: 400 } },
    }),
    prisma.apiCallLog.aggregate({
      where: { created_at: { gte: since24h } },
      _avg: { duration_ms: true },
    }),
    prisma.apiCallLog.count({
      where: { created_at: { gte: since24h }, environment: "test" },
    }),
    prisma.apiCallLog.count({
      where: { created_at: { gte: since24h }, environment: "live" },
    }),
    prisma.apiKey.count({ where: { revoked_at: null, environment: "test" } }),
    prisma.apiKey.count({ where: { revoked_at: null, environment: "live" } }),
    prisma.partnerApp.findMany({
      orderBy: { created_at: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        owner_email: true,
        client_id: true,
        redirect_uris: true,
        default_scopes: true,
        is_active: true,
        is_verified: true,
        created_at: true,
        _count: {
          select: { links: true, access_tokens: true },
        },
      },
    }),
    prisma.apiKey.findMany({
      orderBy: { created_at: "desc" },
      take: 50,
      select: {
        id: true,
        name: true,
        prefix: true,
        environment: true,
        preset: true,
        scopes: true,
        ip_allowlist: true,
        rate_limit_rpm: true,
        last_used_at: true,
        expires_at: true,
        revoked_at: true,
        created_at: true,
        company: {
          select: {
            id: true,
            name: true,
            ifu: true,
            api_access_subscription: {
              select: {
                access_status: true,
                billing_status: true,
                billing_mode: true,
                sandbox_daily_limit: true,
                included_monthly_invoices: true,
              },
            },
          },
        },
      },
    }),
    prisma.apiCallLog.findMany({
      where: logWhere,
      orderBy: { created_at: "desc" },
      take: 60,
      select: {
        id: true,
        environment: true,
        method: true,
        route: true,
        status_code: true,
        duration_ms: true,
        ip_address: true,
        request_id: true,
        error_code: true,
        created_at: true,
        company: {
          select: {
            id: true,
            name: true,
            ifu: true,
            api_access_subscription: {
              select: {
                access_status: true,
                billing_status: true,
                billing_mode: true,
                sandbox_daily_limit: true,
                included_monthly_invoices: true,
              },
            },
          },
        },
      },
    }),
    prisma.webhookDelivery.findMany({
      orderBy: { created_at: "desc" },
      take: 40,
      select: {
        id: true,
        event: true,
        status: true,
        http_status: true,
        attempts: true,
        last_error: true,
        next_retry_at: true,
        delivered_at: true,
        created_at: true,
        company: { select: { id: true, name: true } },
        endpoint: { select: { url: true, environment: true } },
      },
    }),
    prisma.webhookDelivery.count({
      where: { status: { in: ["pending", "failed", "dead_letter"] } },
    }),
  ]);

  const errorRate24h =
    calls24h > 0 ? Number(((errors24h / calls24h) * 100).toFixed(1)) : 0;

  return adminSuccessResponse({
    kpis: {
      calls24h,
      testCalls24h,
      liveCalls24h,
      errors24h,
      errorRate24h,
      avgLatencyMs24h: Math.round(latencyAgg24h._avg.duration_ms || 0),
      activeTestKeys,
      activeLiveKeys,
      partnerAppsTotal: partnerApps.length,
      partnerAppsVerified: partnerApps.filter((p) => p.is_verified && p.is_active).length,
      failingWebhooksCount,
    },
    partnerApps,
    apiKeys,
    callLogs,
    webhookDeliveries,
  });
});

/**
 * POST /api/admin/api-supervision
 * Actions d'administration API & Partenaires auditées dans AdminAuditLog.
 */
export const POST = withAdmin("system:write", async (req: NextRequest, { admin }) => {
  const body = await req.json().catch(() => null);
  const parsed = AdminApiActionSchema.safeParse(body);

  if (!parsed.success) {
    return adminErrorResponse(
      parsed.error.issues[0]?.message || "Paramètres d'action API invalides.",
      400
    );
  }

  const input = parsed.data;

  if (input.action === "create_partner") {
    const existing = await prisma.partnerApp.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    });
    if (existing) {
      return adminErrorResponse(
        `Une application partenaire avec le slug '${input.slug}' existe déjà.`,
        409
      );
    }

    const clientId = generatePrefixedToken("clw_app_", 12);
    const rawSecret = generatePrefixedToken("clw_psec_", 24);
    const secretHash = hashApiKey(rawSecret);
    const scopes = input.defaultScopes || [...API_V1_PRESETS.pos];

    const created = await runAdminMutation({
      adminId: admin.id,
      action: AdminAuditAction.SYSTEM_CONFIG_UPDATE,
      targetType: "PartnerApp",
      reason: input.reason,
      req,
      mutation: async (tx) => {
        const app = await tx.partnerApp.create({
          data: {
            name: input.name,
            slug: input.slug,
            owner_email: input.ownerEmail.toLowerCase(),
            client_id: clientId,
            client_secret_hash: secretHash,
            redirect_uris: input.redirectUris,
            default_scopes: scopes,
            is_active: true,
            is_verified: input.isVerified,
          },
          select: {
            id: true,
            name: true,
            slug: true,
            owner_email: true,
            client_id: true,
            redirect_uris: true,
            default_scopes: true,
            is_active: true,
            is_verified: true,
            created_at: true,
          },
        });

        return {
          result: app,
          targetId: app.id,
          previousState: null,
          newState: {
            name: app.name,
            slug: app.slug,
            client_id: app.client_id,
            is_verified: app.is_verified,
          },
        };
      },
    });

    return adminSuccessResponse(
      { app: created, client_secret: rawSecret },
      "Application partenaire créée. Copiez le client_secret maintenant : il ne sera plus affiché.",
      201
    );
  }

  if (input.action === "toggle_partner") {
    const existing = await prisma.partnerApp.findUnique({
      where: { id: input.partnerAppId },
      select: { id: true, name: true, is_active: true, is_verified: true },
    });
    if (!existing) {
      return adminErrorResponse("Application partenaire introuvable.", 404);
    }

    const updated = await runAdminMutation({
      adminId: admin.id,
      action: AdminAuditAction.SYSTEM_CONFIG_UPDATE,
      targetType: "PartnerApp",
      targetId: existing.id,
      reason: input.reason,
      req,
      mutation: async (tx) => {
        const res = await tx.partnerApp.update({
          where: { id: existing.id },
          data: { [input.field]: input.value },
          select: {
            id: true,
            name: true,
            is_active: true,
            is_verified: true,
          },
        });
        return {
          result: res,
          targetId: existing.id,
          previousState: { [input.field]: existing[input.field] },
          newState: { [input.field]: input.value },
        };
      },
    });

    return adminSuccessResponse(updated, `Application partenaire ${existing.name} mise à jour.`);
  }

  if (input.action === "revoke_key") {
    const existing = await prisma.apiKey.findUnique({
      where: { id: input.apiKeyId },
      select: { id: true, name: true, prefix: true, revoked_at: true, company_id: true },
    });
    if (!existing) {
      return adminErrorResponse("Clé API introuvable.", 404);
    }
    if (existing.revoked_at) {
      return adminErrorResponse("Cette clé API est déjà révoquée.", 409);
    }

    const revoked = await runAdminMutation({
      adminId: admin.id,
      action: AdminAuditAction.SYSTEM_CONFIG_UPDATE,
      targetType: "ApiKey",
      targetId: existing.id,
      reason: input.reason,
      req,
      mutation: async (tx) => {
        const res = await tx.apiKey.update({
          where: { id: existing.id },
          data: { revoked_at: new Date() },
          select: { id: true, prefix: true, revoked_at: true },
        });
        return {
          result: res,
          targetId: existing.id,
          previousState: { revoked_at: null, prefix: existing.prefix },
          newState: { revoked_at: res.revoked_at, company_id: existing.company_id },
        };
      },
    });

    return adminSuccessResponse(revoked, `Clé ${existing.prefix}... révoquée immédiatement.`);
  }

  // retry_webhook
  const delivery = await prisma.webhookDelivery.findUnique({
    where: { id: input.deliveryId },
    select: { id: true, event: true, status: true, attempts: true },
  });
  if (!delivery) {
    return adminErrorResponse("Livraison webhook introuvable.", 404);
  }

  await runAdminMutation({
    adminId: admin.id,
    action: AdminAuditAction.SYSTEM_CONFIG_UPDATE,
    targetType: "WebhookDelivery",
    targetId: delivery.id,
    reason: input.reason,
    req,
    mutation: async (tx) => {
      const res = await tx.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: "pending",
          next_retry_at: new Date(),
        },
      });
      return {
        result: res,
        targetId: delivery.id,
        previousState: { status: delivery.status, attempts: delivery.attempts },
        newState: { status: "pending" },
      };
    },
  });

  const dispatchResult = await WebhookOutboxService.processPendingDeliveries(10);
  return adminSuccessResponse(dispatchResult, "Relance de livraison webhook exécutée.");
});
