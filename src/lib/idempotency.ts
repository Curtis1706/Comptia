import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sha256Hex } from "@/lib/crypto";
import { apiV1Error } from "@/lib/api-v1-response";
import { logger } from "@/lib/observability/logger";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

function canonicalStringify(value: unknown): string {
  if (value === null || value === undefined || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalStringify(v)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`)
    .join(",")}}`;
}

export interface IdempotencyHandlerResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

/**
 * Verrou atomique d'idempotence adosse a IdempotencyRecord (TTL 24h).
 * - Si Idempotency-Key absent -> 400 IDEMPOTENCY_KEY_REQUIRED
 * - Si requete concurrente encore en traitement -> 409 IDEMPOTENCY_IN_PROGRESS + Retry-After: 2
 * - Si charge utile differente pour la meme cle -> 409 IDEMPOTENCY_CONFLICT
 * - Si deja traitee -> rejeu exact avec X-Idempotency-Replayed: true
 */
export async function runWithIdempotency(params: {
  req: Request;
  companyId: string;
  actorKey: string;
  method: string;
  path: string;
  rawBody: unknown;
  requestId: string;
  handler: () => Promise<IdempotencyHandlerResult>;
}): Promise<{ response: NextResponse; status: number; errorCode?: string }> {
  const idempotencyKey = params.req.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey) {
    return {
      status: 400,
      errorCode: "IDEMPOTENCY_KEY_REQUIRED",
      response: apiV1Error({
        error: "L'en-tete Idempotency-Key est obligatoire sur cette operation mutatrice",
        error_code: "IDEMPOTENCY_KEY_REQUIRED",
        status: 400,
        request_id: params.requestId,
      }),
    };
  }

  if (idempotencyKey.length > 128) {
    return {
      status: 400,
      errorCode: "VALIDATION_ERROR",
      response: apiV1Error({
        error: "L'en-tete Idempotency-Key ne doit pas depasser 128 caracteres",
        error_code: "VALIDATION_ERROR",
        status: 400,
        request_id: params.requestId,
      }),
    };
  }

  const requestHash = sha256Hex(canonicalStringify(params.rawBody ?? null));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + IDEMPOTENCY_TTL_MS);

  const uniqueWhere = {
    company_id_actor_key_idempotency_key_method_path: {
      company_id: params.companyId,
      actor_key: params.actorKey,
      idempotency_key: idempotencyKey,
      method: params.method.toUpperCase(),
      path: params.path,
    },
  };

  let acquired = false;
  try {
    await prisma.idempotencyRecord.create({
      data: {
        company_id: params.companyId,
        actor_key: params.actorKey,
        idempotency_key: idempotencyKey,
        method: params.method.toUpperCase(),
        path: params.path,
        request_hash: requestHash,
        status: "processing",
        expires_at: expiresAt,
      },
    });
    acquired = true;
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) {
      throw err;
    }
  }

  if (!acquired) {
    const existing = await prisma.idempotencyRecord.findUnique({ where: uniqueWhere });
    if (existing) {
      if (existing.expires_at < now || existing.status === "failed") {
        // Expiration ou echec precedent : reacquisition atomique conditionnelle
        const reclaimed = await prisma.idempotencyRecord.updateMany({
          where: {
            id: existing.id,
            OR: [{ expires_at: { lt: now } }, { status: "failed" }],
          },
          data: {
            request_hash: requestHash,
            status: "processing",
            status_code: null,
            response_body: Prisma.DbNull,
            expires_at: expiresAt,
          },
        });
        if (reclaimed.count === 0) {
          return {
            status: 409,
            errorCode: "IDEMPOTENCY_IN_PROGRESS",
            response: apiV1Error({
              error: "Une requete identique est deja en cours de traitement. Reessayez dans 2 secondes.",
              error_code: "IDEMPOTENCY_IN_PROGRESS",
              status: 409,
              request_id: params.requestId,
              headers: { "Retry-After": "2" },
            }),
          };
        }
      } else {
        if (existing.request_hash !== requestHash) {
          return {
            status: 409,
            errorCode: "IDEMPOTENCY_CONFLICT",
            response: apiV1Error({
              error: "Cette Idempotency-Key a deja ete utilisee avec un contenu different.",
              error_code: "IDEMPOTENCY_CONFLICT",
              status: 409,
              request_id: params.requestId,
            }),
          };
        }

        if (existing.status === "processing") {
          return {
            status: 409,
            errorCode: "IDEMPOTENCY_IN_PROGRESS",
            response: apiV1Error({
              error: "Une requete identique est deja en cours de traitement. Reessayez dans 2 secondes.",
              error_code: "IDEMPOTENCY_IN_PROGRESS",
              status: 409,
              request_id: params.requestId,
              headers: { "Retry-After": "2" },
            }),
          };
        }

        const replayStatus = existing.status_code || 200;
        const headers = new Headers();
        headers.set("X-Request-Id", params.requestId);
        headers.set("X-Idempotency-Replayed", "true");
        return {
          status: replayStatus,
          response: NextResponse.json(existing.response_body ?? { success: true, data: null, error: null }, {
            status: replayStatus,
            headers,
          }),
        };
      }
    }
  }

  try {
    const result = await params.handler();
    await prisma.idempotencyRecord.update({
      where: uniqueWhere,
      data: {
        status: "completed",
        status_code: result.status,
        response_body: result.body as Prisma.InputJsonValue,
        expires_at: expiresAt,
      },
    });

    const headers = new Headers(result.headers);
    headers.set("X-Request-Id", params.requestId);
    const bodyObj = (result.body && typeof result.body === "object" ? result.body : null) as
      | { error_code?: string }
      | null;

    return {
      status: result.status,
      errorCode: bodyObj?.error_code,
      response: NextResponse.json(result.body, {
        status: result.status,
        headers,
      }),
    };
  } catch (err) {
    await prisma.idempotencyRecord
      .update({
        where: uniqueWhere,
        data: { status: "failed" },
      })
      .catch((updateErr) => {
        logger.error("idempotency.mark_failed_error", {
          reason: updateErr instanceof Error ? updateErr.message : String(updateErr),
        });
      });
    throw err;
  }
}
