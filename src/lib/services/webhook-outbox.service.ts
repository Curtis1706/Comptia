import crypto from "node:crypto";
import { after } from "next/server";
import type { ApiEnvironment, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret, generatePrefixedToken } from "@/lib/crypto";
import { deliverSignedWebhook, validateWebhookUrl } from "@/lib/webhook-security";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { logger } from "@/lib/observability/logger";
import type { WebhookEventType } from "@/lib/validators/api-v1";

/** Delais avant tentative suivante apres les echecs 1 a 5 (en secondes) ; 6e echec -> dead_letter */
export const WEBHOOK_RETRY_DELAYS_SEC = [60, 300, 1800, 7200, 43200] as const;

export function computeNextWebhookRetry(attemptsAfterFailure: number, now = new Date()): {
  status: "pending" | "dead_letter";
  nextRetryAt: Date | null;
} {
  if (attemptsAfterFailure >= 6) {
    return { status: "dead_letter", nextRetryAt: null };
  }
  const delaySec = WEBHOOK_RETRY_DELAYS_SEC[Math.max(0, attemptsAfterFailure - 1)] ?? 43200;
  return {
    status: "pending",
    nextRetryAt: new Date(now.getTime() + delaySec * 1000),
  };
}

/**
 * Insere les evenements Outbox Webhook dans la transaction metier courante.
 */
export async function enqueueWebhookEvent(
  tx: Prisma.TransactionClient | typeof prisma,
  params: {
    companyId: string;
    environment: ApiEnvironment;
    event: WebhookEventType;
    data: Record<string, unknown>;
  }
): Promise<number> {
  const endpoints = await tx.webhookEndpoint.findMany({
    where: {
      company_id: params.companyId,
      environment: params.environment,
      is_active: true,
      events: { has: params.event },
    },
    select: { id: true },
  });

  if (endpoints.length === 0) return 0;

  const createdAt = new Date();
  await tx.webhookDelivery.createMany({
    data: endpoints.map((ep) => {
      const deliveryId = `whdel_${crypto.randomUUID().replace(/-/g, "")}`;
      return {
        id: deliveryId,
        endpoint_id: ep.id,
        company_id: params.companyId,
        event: params.event,
        status: "pending" as const,
        attempts: 0,
        next_retry_at: createdAt,
        payload: {
          id: deliveryId,
          event: params.event,
          environment: params.environment,
          company_id: params.companyId,
          created_at: createdAt.toISOString(),
          data: params.data,
        } as Prisma.InputJsonValue,
      };
    }),
  });

  return endpoints.length;
}

/**
 * Programme l'envoi immediat non bloquant des webhooks Outbox via Next.js after()
 * juste apres le commit d'une transaction metier. En cas d'appel hors contexte
 * requete Next.js (ex: script CLI), laisse silencieusement le worker cron reprendre.
 */
export function scheduleImmediateWebhookDispatch(limit = 10): void {
  try {
    after(async () => {
      try {
        await WebhookOutboxService.processPendingDeliveries(limit);
      } catch (err) {
        logger.warn("webhook.immediate_dispatch_failed", {
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    });
  } catch {
    // Hors scope requete Next.js (ex: test CLI) : le worker cron assurera la livraison.
  }
}

export function triggerWebhookDispatchAfterCommit(enqueuedCount: number, limit = 10): void {
  if (enqueuedCount > 0) {
    scheduleImmediateWebhookDispatch(limit);
  }
}

export class WebhookOutboxService {
  static async createEndpoint(params: {
    companyId: string;
    environment: ApiEnvironment;
    url: string;
    events: string[];
    description?: string;
  }) {
    try {
      await validateWebhookUrl(params.url);
    } catch (err) {
      throw new ApiV1DomainError(
        err instanceof Error ? err.message : "URL webhook refusee par la politique SSRF",
        "SSRF_BLOCKED",
        422
      );
    }

    const rawSecret = generatePrefixedToken("whsec_", 24);
    const encrypted = encryptSecret(rawSecret, params.companyId, "webhook");

    const endpoint = await prisma.webhookEndpoint.create({
      data: {
        company_id: params.companyId,
        environment: params.environment,
        url: params.url,
        secret_encrypted: encrypted,
        events: params.events,
        description: params.description ?? null,
        is_active: true,
      },
      select: {
        id: true,
        environment: true,
        url: true,
        events: true,
        is_active: true,
        description: true,
        created_at: true,
      },
    });

    return {
      endpoint,
      secret: rawSecret,
    };
  }

  static async listEndpoints(companyId: string, environment?: ApiEnvironment) {
    return prisma.webhookEndpoint.findMany({
      where: {
        company_id: companyId,
        ...(environment ? { environment } : {}),
      },
      orderBy: { created_at: "desc" },
      select: {
        id: true,
        environment: true,
        url: true,
        events: true,
        is_active: true,
        description: true,
        created_at: true,
        updated_at: true,
        _count: { select: { deliveries: true } },
      },
    });
  }

  static async deleteEndpoint(companyId: string, endpointId: string) {
    const existing = await prisma.webhookEndpoint.findFirst({
      where: { id: endpointId, company_id: companyId },
    });
    if (!existing) {
      throw new ApiV1DomainError("Endpoint webhook introuvable", "RESOURCE_NOT_FOUND", 404);
    }
    await prisma.webhookEndpoint.delete({ where: { id: existing.id } });
    return existing;
  }

  static async listDeliveries(params: {
    companyId: string;
    endpointId: string;
    cursor?: string;
    limit?: number;
  }) {
    const endpoint = await prisma.webhookEndpoint.findFirst({
      where: { id: params.endpointId, company_id: params.companyId },
    });
    if (!endpoint) {
      throw new ApiV1DomainError("Endpoint webhook introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const limit = Math.min(100, Math.max(1, params.limit ?? 50));
    const items = await prisma.webhookDelivery.findMany({
      where: { endpoint_id: endpoint.id, company_id: params.companyId },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
    });

    const hasMore = items.length > limit;
    const sliced = hasMore ? items.slice(0, limit) : items;
    const nextCursor = hasMore ? sliced[sliced.length - 1]?.id ?? null : null;

    return {
      items: sliced,
      meta: {
        next_cursor: nextCursor,
        has_more: hasMore,
        limit,
      },
    };
  }

  static async sendTestPing(companyId: string, endpointId: string) {
    const endpoint = await prisma.webhookEndpoint.findFirst({
      where: { id: endpointId, company_id: companyId },
    });
    if (!endpoint) {
      throw new ApiV1DomainError("Endpoint webhook introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const deliveryId = `whdel_${crypto.randomUUID().replace(/-/g, "")}`;
    const payload = {
      id: deliveryId,
      event: "webhook.ping",
      environment: endpoint.environment,
      company_id: companyId,
      created_at: new Date().toISOString(),
      data: {
        message: "Test de connectivite webhook Ceilow v1",
        endpoint_id: endpoint.id,
      },
    };

    const delivery = await prisma.webhookDelivery.create({
      data: {
        id: deliveryId,
        endpoint_id: endpoint.id,
        company_id: companyId,
        event: "webhook.ping",
        status: "pending",
        attempts: 0,
        next_retry_at: new Date(),
        payload: payload as Prisma.InputJsonValue,
      },
    });

    return this.deliverSingle(delivery.id);
  }

  static async retryDelivery(companyId: string, deliveryId: string) {
    const delivery = await prisma.webhookDelivery.findFirst({
      where: { id: deliveryId, company_id: companyId },
    });
    if (!delivery) {
      throw new ApiV1DomainError("Livraison webhook introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: "pending",
        attempts: 0,
        next_retry_at: new Date(),
      },
    });

    return this.deliverSingle(delivery.id);
  }

  static async deliverSingle(deliveryId: string) {
    const delivery = await prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { endpoint: true },
    });
    if (!delivery || !delivery.endpoint) return null;

    let rawSecret: string;
    try {
      rawSecret = decryptSecret(
        delivery.endpoint.secret_encrypted,
        delivery.endpoint.company_id,
        "webhook"
      );
    } catch (err) {
      const next = computeNextWebhookRetry(delivery.attempts + 1);
      return prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          attempts: delivery.attempts + 1,
          status: next.status,
          next_retry_at: next.nextRetryAt,
          last_error: err instanceof Error ? err.message : "Dechiffrement secret impossible",
        },
      });
    }

    const res = await deliverSignedWebhook({
      url: delivery.endpoint.url,
      secret: rawSecret,
      event: delivery.event,
      deliveryId: delivery.id,
      environment: delivery.endpoint.environment,
      payloadJson: JSON.stringify(delivery.payload),
    });

    if (res.ok) {
      return prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          attempts: delivery.attempts + 1,
          status: "delivered",
          http_status: res.status,
          response_body: res.responseBody.slice(0, 2000),
          delivered_at: new Date(),
          next_retry_at: null,
          last_error: null,
        },
      });
    }

    const newAttempts = delivery.attempts + 1;
    const next = computeNextWebhookRetry(newAttempts);
    return prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        attempts: newAttempts,
        status: next.status,
        http_status: res.status,
        response_body: res.responseBody.slice(0, 2000),
        next_retry_at: next.nextRetryAt,
        last_error: res.error || "Echec de livraison",
      },
    });
  }

  static async processPendingDeliveries(batchSize = 25): Promise<{
    processed: number;
    delivered: number;
    dead_lettered: number;
  }> {
    const now = new Date();
    const pending = await prisma.webhookDelivery.findMany({
      where: {
        status: "pending",
        OR: [{ next_retry_at: null }, { next_retry_at: { lte: now } }],
        endpoint: { is_active: true },
      },
      orderBy: { created_at: "asc" },
      take: batchSize,
      select: { id: true },
    });

    let delivered = 0;
    let deadLettered = 0;

    for (const item of pending) {
      try {
        const res = await this.deliverSingle(item.id);
        if (res?.status === "delivered") delivered++;
        else if (res?.status === "dead_letter") deadLettered++;
      } catch (err) {
        logger.error("webhook.process_item_failed", {
          delivery_id: item.id,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return {
      processed: pending.length,
      delivered,
      dead_lettered: deadLettered,
    };
  }
}
