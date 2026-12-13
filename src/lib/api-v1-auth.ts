import type { ApiEnvironment } from "@prisma/client";
import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashApiKey, sha256Hex } from "@/lib/crypto";
import { isCompanySuspended } from "@/lib/company-suspension";
import {
  apiV1Error,
  resolveRequestId,
  type ApiV1ErrorCode,
} from "@/lib/api-v1-response";
import {
  distributedRateLimit,
  buildRateLimitHeaders,
  getClientIp,
  RATE_LIMITS,
} from "@/lib/rate-limit";
import { logger, enqueueApiCallLog, flushLogs } from "@/lib/observability/logger";
import { captureError, type CaptureErrorContext } from "@/lib/observability/capture-error";
import { getOrCreateSandboxCompany } from "@/lib/services/sandbox-provisioner.service";
import {
  assertProductionAllowed,
  assertProfileProductionAllowed,
  assertSandboxAllowed,
} from "@/lib/services/api-access.service";
import type { ApiScope } from "@/lib/validators/api-v1";

export interface ApiAuthContext {
  actorType: "api_key" | "partner";
  actorKey: string;
  ownerCompanyId: string;
  companyId: string;
  fiscalProfileId: string | null;
  environment: ApiEnvironment;
  isSandbox: boolean;
  scopes: Set<string>;
  apiKeyId: string | null;
  partnerAppId: string | null;
  rateLimitRpm: number;
  ipAddress: string;
  requestId: string;
  rateLimitHeaders: Record<string, string>;
}

const LAST_USED_THROTTLE_MS = 60_000;

function isCertifiedInvoiceReadRoute(req: Request): boolean {
  if (req.method.toUpperCase() !== "GET") return false;
  try {
    const pathname = new URL(req.url).pathname.replace(/\/+$/, "");
    if (pathname === "/api/v1/invoices") return true;
    return /^\/api\/v1\/invoices\/[^/]+(\/(pdf|qrcode|mecef-logs))?$/.test(pathname);
  } catch {
    return false;
  }
}

function isIpAllowed(ip: string, allowlist: string[]): boolean {
  if (!allowlist || allowlist.length === 0) return true;
  if (!ip || ip === "unknown") return false;
  return allowlist.some((entry) => {
    const clean = entry.trim();
    if (!clean) return false;
    if (clean === ip) return true;
    if (clean.endsWith("/24") && ip.includes(".")) {
      const prefix = clean.slice(0, -3).split(".").slice(0, 3).join(".");
      const ipPrefix = ip.split(".").slice(0, 3).join(".");
      return prefix === ipPrefix;
    }
    if (clean.endsWith("/16") && ip.includes(".")) {
      const prefix = clean.slice(0, -3).split(".").slice(0, 2).join(".");
      const ipPrefix = ip.split(".").slice(0, 2).join(".");
      return prefix === ipPrefix;
    }
    return false;
  });
}

function checkMaintenanceMode(method: string, requestId: string): NextResponse | null {
  const mode = (process.env.PLATFORM_MAINTENANCE_MODE || process.env.API_MAINTENANCE_MODE || "none").toLowerCase();
  if (mode === "full") {
    return apiV1Error({
      error: "L'API Ceilow est temporairement en maintenance programmee. Reessayez dans quelques minutes.",
      error_code: "MAINTENANCE_MODE",
      status: 503,
      request_id: requestId,
      headers: { "Retry-After": "60" },
    });
  }
  if (mode === "read_only" && !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase())) {
    return apiV1Error({
      error: "L'API Ceilow est temporairement en mode lecture seule pour maintenance.",
      error_code: "MAINTENANCE_MODE",
      status: 503,
      request_id: requestId,
      headers: { "Retry-After": "60" },
    });
  }
  return null;
}

export interface ApiAuthFailureMeta {
  companyId: string;
  environment: ApiEnvironment;
  apiKeyId?: string | null;
  partnerAppId?: string | null;
}

export type ApiAuthResult =
  | { ok: true; ctx: ApiAuthContext }
  | {
      ok: false;
      response: NextResponse;
      errorCode: ApiV1ErrorCode;
      status: number;
      meta?: ApiAuthFailureMeta;
    };

/**
 * Authentifie une requete /api/v1/* par cle API Bearer (clw_test_... / clw_live_...)
 * ou jeton OAuth 2.0 Partenaire (clw_ptok_... + X-Ceilow-Company-Id).
 */
export async function requireApiAuth(
  req: Request,
  requiredScopes: ApiScope[] = [],
  requestIdOverride?: string
): Promise<ApiAuthResult> {
  const requestId = requestIdOverride || resolveRequestId(req);
  const ipAddress = getClientIp(req);

  const maintResponse = checkMaintenanceMode(req.method, requestId);
  if (maintResponse) {
    return { ok: false, response: maintResponse, errorCode: "MAINTENANCE_MODE", status: 503 };
  }

  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      errorCode: "UNAUTHORIZED",
      status: 401,
      response: apiV1Error({
        error: "En-tete Authorization Bearer manquant ou invalide",
        error_code: "UNAUTHORIZED",
        status: 401,
        request_id: requestId,
      }),
    };
  }

  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) {
    return {
      ok: false,
      errorCode: "UNAUTHORIZED",
      status: 401,
      response: apiV1Error({
        error: "Jeton Bearer vide",
        error_code: "UNAUTHORIZED",
        status: 401,
        request_id: requestId,
      }),
    };
  }

  // Branche OAuth 2.0 Partenaire SaaS
  if (rawToken.startsWith("clw_ptok_")) {
    return authenticatePartnerToken(req, rawToken, requiredScopes, requestId, ipAddress);
  }

  // Branche Cle API Directe (clw_test_... ou clw_live_...)
  const keyHash = hashApiKey(rawToken);
  let apiKey = await prisma.apiKey.findUnique({
    where: { key_hash: keyHash },
    include: {
      company: {
        select: {
          id: true,
          is_suspended: true,
          suspended_reason: true,
          suspended_at: true,
        },
      },
    },
  });

  // Compatibilite si la cle a ete hashee sans pepper lors d'un amorcage CLI sans env
  if (!apiKey && process.env.API_KEY_PEPPER) {
    const plainSha = sha256Hex(rawToken);
    apiKey = await prisma.apiKey.findUnique({
      where: { key_hash: plainSha },
      include: {
        company: {
          select: {
            id: true,
            is_suspended: true,
            suspended_reason: true,
            suspended_at: true,
          },
        },
      },
    });
  }

  if (!apiKey) {
    return {
      ok: false,
      errorCode: "UNAUTHORIZED",
      status: 401,
      response: apiV1Error({
        error: "Cle API invalide ou inconnue",
        error_code: "UNAUTHORIZED",
        status: 401,
        request_id: requestId,
      }),
    };
  }

  if (apiKey.revoked_at) {
    return {
      ok: false,
      errorCode: "API_KEY_REVOKED",
      status: 401,
      meta: {
        companyId: apiKey.company_id,
        environment: apiKey.environment,
        apiKeyId: apiKey.id,
      },
      response: apiV1Error({
        error: "Cette cle API a ete revoquee",
        error_code: "API_KEY_REVOKED",
        status: 401,
        request_id: requestId,
      }),
    };
  }

  if (apiKey.expires_at && apiKey.expires_at < new Date()) {
    return {
      ok: false,
      errorCode: "API_KEY_EXPIRED",
      status: 401,
      meta: {
        companyId: apiKey.company_id,
        environment: apiKey.environment,
        apiKeyId: apiKey.id,
      },
      response: apiV1Error({
        error: "Cette cle API est expiree",
        error_code: "API_KEY_EXPIRED",
        status: 401,
        request_id: requestId,
      }),
    };
  }

  if (!isIpAllowed(ipAddress, apiKey.ip_allowlist)) {
    return {
      ok: false,
      errorCode: "UNAUTHORIZED",
      status: 401,
      meta: {
        companyId: apiKey.company_id,
        environment: apiKey.environment,
        apiKeyId: apiKey.id,
      },
      response: apiV1Error({
        error: "Adresse IP non autorisee pour cette cle API",
        error_code: "UNAUTHORIZED",
        status: 401,
        request_id: requestId,
      }),
    };
  }

  const suspension = await isCompanySuspended(apiKey.company);
  if (suspension.suspended) {
    return {
      ok: false,
      errorCode: "COMPANY_SUSPENDED",
      status: 403,
      meta: {
        companyId: apiKey.company_id,
        environment: apiKey.environment,
        apiKeyId: apiKey.id,
      },
      response: apiV1Error({
        error: suspension.reason
          ? `Acces API suspendu pour cette entreprise : ${suspension.reason}`
          : "Acces API suspendu pour cette entreprise",
        error_code: "COMPANY_SUSPENDED",
        status: 403,
        request_id: requestId,
      }),
    };
  }

  // Controle d'acces et facturation API (Sandbox libre sauf abus, Production verrouillee)
  if (apiKey.environment === "live") {
    const isReadCertified = isCertifiedInvoiceReadRoute(req);
    const prodCheck = await assertProductionAllowed(apiKey.company_id, {
      isCertifiedInvoiceRead: isReadCertified,
    });
    if (!prodCheck.allowed) {
      return {
        ok: false,
        errorCode: prodCheck.code,
        status: prodCheck.status,
        meta: {
          companyId: apiKey.company_id,
          environment: apiKey.environment,
          apiKeyId: apiKey.id,
        },
        response: apiV1Error({
          error: prodCheck.message,
          error_code: prodCheck.code,
          status: prodCheck.status,
          request_id: requestId,
        }),
      };
    }

    if (apiKey.fiscal_profile_id) {
      const profileCheck = await assertProfileProductionAllowed(apiKey.fiscal_profile_id, {
        isCertifiedInvoiceRead: isReadCertified,
      });
      if (!profileCheck.allowed) {
        return {
          ok: false,
          errorCode: profileCheck.code,
          status: profileCheck.status,
          meta: {
            companyId: apiKey.company_id,
            environment: apiKey.environment,
            apiKeyId: apiKey.id,
          },
          response: apiV1Error({
            error: profileCheck.message,
            error_code: profileCheck.code,
            status: profileCheck.status,
            request_id: requestId,
          }),
        };
      }
    }
  } else {
    const sbCheck = await assertSandboxAllowed(apiKey.company_id);
    if (!sbCheck.allowed) {
      return {
        ok: false,
        errorCode: sbCheck.code,
        status: sbCheck.status,
        meta: {
          companyId: apiKey.company_id,
          environment: apiKey.environment,
          apiKeyId: apiKey.id,
        },
        response: apiV1Error({
          error: sbCheck.message,
          error_code: sbCheck.code,
          status: sbCheck.status,
          request_id: requestId,
        }),
      };
    }
  }

  const scopesSet = new Set(apiKey.scopes);
  const missingScope = requiredScopes.find((s) => !scopesSet.has(s));
  if (missingScope) {
    return {
      ok: false,
      errorCode: "INSUFFICIENT_SCOPE",
      status: 403,
      meta: {
        companyId: apiKey.company_id,
        environment: apiKey.environment,
        apiKeyId: apiKey.id,
      },
      response: apiV1Error({
        error: `Permission manquante : le scope '${missingScope}' est requis`,
        error_code: "INSUFFICIENT_SCOPE",
        status: 403,
        request_id: requestId,
      }),
    };
  }

  const rpm =
    apiKey.rate_limit_rpm ||
    (apiKey.environment === "live" ? RATE_LIMITS.v1Live.limit : RATE_LIMITS.v1Test.limit);
  const rl = await distributedRateLimit(`v1:key:${apiKey.id}`, {
    limit: rpm,
    windowMs: 60_000,
  });
  const rlHeaders = buildRateLimitHeaders(rl);

  if (!rl.success) {
    return {
      ok: false,
      errorCode: "RATE_LIMIT_EXCEEDED",
      status: 429,
      meta: {
        companyId: apiKey.company_id,
        environment: apiKey.environment,
        apiKeyId: apiKey.id,
      },
      response: apiV1Error({
        error: `Limite de debit depassee (${rpm} requetes/minute). Attendez avant de reessayer.`,
        error_code: "RATE_LIMIT_EXCEEDED",
        status: 429,
        request_id: requestId,
        headers: rlHeaders,
      }),
    };
  }

  // Resolution de l'entreprise cible (Sandbox fantome ou Production)
  let targetCompanyId = apiKey.target_company_id;
  if (apiKey.environment === "test" && targetCompanyId === apiKey.company_id) {
    const sandbox = await getOrCreateSandboxCompany(apiKey.company_id);
    targetCompanyId = sandbox.id;
  }

  // Mise a jour throttle de last_used_at (max 1 fois / min, non bloquante)
  const now = new Date();
  if (!apiKey.last_used_at || now.getTime() - apiKey.last_used_at.getTime() > LAST_USED_THROTTLE_MS) {
    void prisma.apiKey
      .update({
        where: { id: apiKey.id },
        data: { last_used_at: now },
      })
      .catch(() => {});
  }

  return {
    ok: true,
    ctx: {
      actorType: "api_key",
      actorKey: `key:${apiKey.id}`,
      ownerCompanyId: apiKey.company_id,
      companyId: targetCompanyId,
      fiscalProfileId: apiKey.environment === "live" ? (apiKey.fiscal_profile_id ?? null) : null,
      environment: apiKey.environment,
      isSandbox: apiKey.environment === "test",
      scopes: scopesSet,
      apiKeyId: apiKey.id,
      partnerAppId: null,
      rateLimitRpm: rpm,
      ipAddress,
      requestId,
      rateLimitHeaders: rlHeaders,
    },
  };
}

async function authenticatePartnerToken(
  req: Request,
  rawToken: string,
  requiredScopes: ApiScope[],
  requestId: string,
  ipAddress: string
): Promise<ApiAuthResult> {
  const tokenHash = sha256Hex(rawToken);
  const accessToken = await prisma.partnerAccessToken.findUnique({
    where: { token_hash: tokenHash },
    include: {
      partner_app: true,
      company: {
        select: {
          id: true,
          is_suspended: true,
          suspended_reason: true,
          suspended_at: true,
        },
      },
    },
  });

  if (!accessToken || accessToken.revoked_at || !accessToken.partner_app.is_active) {
    return {
      ok: false,
      errorCode: "UNAUTHORIZED",
      status: 401,
      response: apiV1Error({
        error: "Jeton partenaire invalide ou revoque",
        error_code: "UNAUTHORIZED",
        status: 401,
        request_id: requestId,
      }),
    };
  }

  if (accessToken.expires_at < new Date()) {
    return {
      ok: false,
      errorCode: "API_KEY_EXPIRED",
      status: 401,
      response: apiV1Error({
        error: "Jeton d'acces partenaire expire",
        error_code: "API_KEY_EXPIRED",
        status: 401,
        request_id: requestId,
      }),
    };
  }

  const headerCompanyId = req.headers.get("x-ceilow-company-id")?.trim();
  const targetCompanyId = headerCompanyId || accessToken.company_id;
  if (targetCompanyId !== accessToken.company_id) {
    return {
      ok: false,
      errorCode: "RESOURCE_NOT_FOUND",
      status: 404,
      response: apiV1Error({
        error: "Entreprise cible introuvable pour ce jeton partenaire",
        error_code: "RESOURCE_NOT_FOUND",
        status: 404,
        request_id: requestId,
      }),
    };
  }

  const link = await prisma.partnerCompanyLink.findUnique({
    where: {
      partner_app_id_company_id: {
        partner_app_id: accessToken.partner_app_id,
        company_id: accessToken.company_id,
      },
    },
  });

  if (!link || link.status !== "active" || link.revoked_at) {
    return {
      ok: false,
      errorCode: "API_KEY_REVOKED",
      status: 401,
      response: apiV1Error({
        error: "L'autorisation de ce partenaire a ete revoquee par l'entreprise",
        error_code: "API_KEY_REVOKED",
        status: 401,
        request_id: requestId,
      }),
    };
  }

  const suspension = await isCompanySuspended(accessToken.company);
  if (suspension.suspended) {
    return {
      ok: false,
      errorCode: "COMPANY_SUSPENDED",
      status: 403,
      meta: {
        companyId: accessToken.company_id,
        environment: accessToken.environment,
        partnerAppId: accessToken.partner_app_id,
      },
      response: apiV1Error({
        error: "Acces API suspendu pour cette entreprise",
        error_code: "COMPANY_SUSPENDED",
        status: 403,
        request_id: requestId,
      }),
    };
  }

  if (accessToken.environment === "live") {
    const prodCheck = await assertProductionAllowed(accessToken.company_id, {
      isCertifiedInvoiceRead: isCertifiedInvoiceReadRoute(req),
    });
    if (!prodCheck.allowed) {
      return {
        ok: false,
        errorCode: prodCheck.code,
        status: prodCheck.status,
        meta: {
          companyId: accessToken.company_id,
          environment: accessToken.environment,
          partnerAppId: accessToken.partner_app_id,
        },
        response: apiV1Error({
          error: prodCheck.message,
          error_code: prodCheck.code,
          status: prodCheck.status,
          request_id: requestId,
        }),
      };
    }
  } else {
    const sbCheck = await assertSandboxAllowed(accessToken.company_id);
    if (!sbCheck.allowed) {
      return {
        ok: false,
        errorCode: sbCheck.code,
        status: sbCheck.status,
        meta: {
          companyId: accessToken.company_id,
          environment: accessToken.environment,
          partnerAppId: accessToken.partner_app_id,
        },
        response: apiV1Error({
          error: sbCheck.message,
          error_code: sbCheck.code,
          status: sbCheck.status,
          request_id: requestId,
        }),
      };
    }
  }

  const activeScopes = new Set(
    accessToken.scopes.filter((s) => link.scopes.includes(s))
  );
  const missingScope = requiredScopes.find((s) => !activeScopes.has(s));
  if (missingScope) {
    return {
      ok: false,
      errorCode: "INSUFFICIENT_SCOPE",
      status: 403,
      response: apiV1Error({
        error: `Scope partenaire manquant : '${missingScope}'`,
        error_code: "INSUFFICIENT_SCOPE",
        status: 403,
        request_id: requestId,
      }),
    };
  }

  const rpm =
    accessToken.environment === "live" ? RATE_LIMITS.v1Live.limit : RATE_LIMITS.v1Test.limit;
  const rl = await distributedRateLimit(
    `v1:partner:${accessToken.partner_app_id}:${accessToken.company_id}`,
    { limit: rpm, windowMs: 60_000 }
  );
  const rlHeaders = buildRateLimitHeaders(rl);
  if (!rl.success) {
    return {
      ok: false,
      errorCode: "RATE_LIMIT_EXCEEDED",
      status: 429,
      response: apiV1Error({
        error: "Limite de debit partenaire depassee",
        error_code: "RATE_LIMIT_EXCEEDED",
        status: 429,
        request_id: requestId,
        headers: rlHeaders,
      }),
    };
  }

  let effectiveCompanyId = accessToken.company_id;
  if (accessToken.environment === "test") {
    const sandbox = await getOrCreateSandboxCompany(accessToken.company_id);
    effectiveCompanyId = sandbox.id;
  }

  return {
    ok: true,
    ctx: {
      actorType: "partner",
      actorKey: `partner:${accessToken.partner_app_id}:${accessToken.company_id}`,
      ownerCompanyId: accessToken.company_id,
      companyId: effectiveCompanyId,
      fiscalProfileId: null,
      environment: accessToken.environment,
      isSandbox: accessToken.environment === "test",
      scopes: activeScopes,
      apiKeyId: null,
      partnerAppId: accessToken.partner_app_id,
      rateLimitRpm: rpm,
      ipAddress,
      requestId,
      rateLimitHeaders: rlHeaders,
    },
  };
}

export class ApiV1DomainError extends Error {
  readonly status: number;
  readonly errorCode: ApiV1ErrorCode;
  readonly headers?: Record<string, string>;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    errorCode: ApiV1ErrorCode,
    status = 422,
    headers?: Record<string, string>,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ApiV1DomainError";
    this.errorCode = errorCode;
    this.status = status;
    this.headers = headers;
    this.details = details;
  }
}

function scheduleCaptureError(err: unknown, ctx: CaptureErrorContext): void {
  const run = () =>
    captureError(err, ctx)
      .then(() => flushLogs())
      .catch(() => {});

  try {
    after(run);
  } catch {
    void run();
  }
}

/**
 * Enveloppe standard d'execution des endpoints /api/v1/* :
 * authentification, gestion d'erreurs metier, headers X-RateLimit-*, X-Request-Id et ApiCallLog.
 */
export async function withApiV1Handler(
  req: Request,
  options: { requiredScopes?: ApiScope[]; routeName?: string },
  fn: (ctx: ApiAuthContext) => Promise<NextResponse>
): Promise<NextResponse> {
  const startedAt = Date.now();
  const requestId = resolveRequestId(req);
  const ipAddress = getClientIp(req);
  let routeName = options.routeName;
  if (!routeName) {
    try {
      routeName = new URL(req.url).pathname;
    } catch {
      routeName = "/api/v1/unknown";
    }
  }

  let auth: ApiAuthResult;
  try {
    auth = await requireApiAuth(req, options.requiredScopes || [], requestId);
  } catch (err) {
    if (err instanceof ApiV1DomainError) {
      return apiV1Error({
        error: err.message,
        error_code: err.errorCode,
        status: err.status,
        request_id: requestId,
        headers: err.headers,
      });
    }

    logger.error("api_v1.auth_unhandled_error", {
      route: routeName,
      request_id: requestId,
      ip_address: ipAddress,
      method: req.method,
      reason: err instanceof Error ? err.message : String(err),
    });

    scheduleCaptureError(err, {
      route: routeName,
      request_id: requestId,
      source: "api_v1_auth",
      http_status: 500,
      extra: {
        method: req.method,
        ip_address: ipAddress,
      },
    });

    return apiV1Error({
      error: "Erreur interne du serveur. Contactez le support avec votre X-Request-Id.",
      error_code: "INTERNAL_ERROR",
      status: 500,
      request_id: requestId,
    });
  }

  if (!auth.ok) {
    if (auth.meta) {
      enqueueApiCallLog({
        company_id: auth.meta.companyId,
        api_key_id: auth.meta.apiKeyId ?? null,
        partner_app_id: auth.meta.partnerAppId ?? null,
        environment: auth.meta.environment,
        method: req.method,
        route: routeName,
        status_code: auth.status,
        duration_ms: Date.now() - startedAt,
        ip_address: ipAddress,
        request_id: requestId,
        error_code: auth.errorCode,
      });
    }
    return auth.response;
  }

  const { ctx } = auth;
  try {
    const response = await fn(ctx);

    for (const [k, v] of Object.entries(ctx.rateLimitHeaders)) {
      if (!response.headers.has(k)) response.headers.set(k, v);
    }
    if (!response.headers.has("X-Request-Id")) {
      response.headers.set("X-Request-Id", ctx.requestId);
    }

    enqueueApiCallLog({
      company_id: ctx.ownerCompanyId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      environment: ctx.environment,
      method: req.method,
      route: routeName,
      status_code: response.status,
      duration_ms: Date.now() - startedAt,
      ip_address: ctx.ipAddress,
      request_id: ctx.requestId,
      error_code: response.status >= 400 ? `HTTP_${response.status}` : null,
    });

    return response;
  } catch (err) {
    if (err instanceof ApiV1DomainError) {
      enqueueApiCallLog({
        company_id: ctx.ownerCompanyId,
        api_key_id: ctx.apiKeyId,
        partner_app_id: ctx.partnerAppId,
        environment: ctx.environment,
        method: req.method,
        route: routeName,
        status_code: err.status,
        duration_ms: Date.now() - startedAt,
        ip_address: ctx.ipAddress,
        request_id: ctx.requestId,
        error_code: err.errorCode,
      });

      return apiV1Error({
        error: err.message,
        error_code: err.errorCode,
        status: err.status,
        request_id: ctx.requestId,
        details: err.details,
        headers: { ...ctx.rateLimitHeaders, ...err.headers },
      });
    }

    logger.error("api_v1.unhandled_error", {
      route: routeName,
      request_id: ctx.requestId,
      company_id: ctx.ownerCompanyId,
      reason: err instanceof Error ? err.message : String(err),
    });

    scheduleCaptureError(err, {
      company_id: ctx.ownerCompanyId,
      route: routeName,
      request_id: ctx.requestId,
      source: "api_v1_handler",
      http_status: 500,
      extra: {
        method: req.method,
        actor_type: ctx.actorType,
        environment: ctx.environment,
      },
    });

    enqueueApiCallLog({
      company_id: ctx.ownerCompanyId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      environment: ctx.environment,
      method: req.method,
      route: routeName,
      status_code: 500,
      duration_ms: Date.now() - startedAt,
      ip_address: ctx.ipAddress,
      request_id: ctx.requestId,
      error_code: "INTERNAL_ERROR",
    });

    return apiV1Error({
      error: "Erreur interne du serveur. Contactez le support avec votre X-Request-Id.",
      error_code: "INTERNAL_ERROR",
      status: 500,
      request_id: ctx.requestId,
      headers: ctx.rateLimitHeaders,
    });
  }
}
