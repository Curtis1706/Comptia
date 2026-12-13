import crypto from "node:crypto";
import { NextResponse } from "next/server";

export type ApiV1ErrorCode =
  | "IDEMPOTENCY_KEY_REQUIRED"
  | "UNAUTHORIZED"
  | "API_KEY_REVOKED"
  | "API_KEY_EXPIRED"
  | "INSUFFICIENT_SCOPE"
  | "COMPANY_SUSPENDED"
  | "RESOURCE_NOT_FOUND"
  | "IDEMPOTENCY_IN_PROGRESS"
  | "IDEMPOTENCY_CONFLICT"
  | "DUPLICATE_EXTERNAL_REF"
  | "VALIDATION_ERROR"
  | "FISCAL_PERIOD_CLOSED"
  | "CREDIT_NOTE_EXCEEDS_ORIGINAL"
  | "INVOICE_IMMUTABLE"
  | "UNBALANCED_JOURNAL_ENTRY"
  | "MECEF_NOT_CONFIGURED"
  | "MECEF_IFU_MISMATCH"
  | "MECEF_TOKEN_INVALID"
  | "MECEF_DGI_UNREACHABLE"
  | "MECEF_TIMEOUT"
  | "MECEF_DGI_ERROR"
  | "RATE_LIMIT_EXCEEDED"
  | "SANDBOX_DAILY_QUOTA_EXCEEDED"
  | "SANDBOX_DAILY_LIMIT_REACHED"
  | "API_PRODUCTION_NOT_APPROVED"
  | "API_SUBSCRIPTION_SUSPENDED"
  | "API_PROFILE_REVOKED"
  | "API_PROFILE_SUSPENDED"
  | "API_SANDBOX_BLOCKED"
  | "MISSING_CLIENT_EMAIL"
  | "PUBLIC_LINK_EXPIRED"
  | "MAINTENANCE_MODE"
  | "SSRF_BLOCKED"
  | "PARTNER_NOT_VERIFIED"
  | "INTERNAL_ERROR";

export interface FieldValidationIssue {
  field: string;
  message: string;
}

export interface ApiV1StandardMeta {
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface ApiV1CursorMeta {
  next_cursor: string | null;
  has_more: boolean;
  limit: number;
}

export function resolveRequestId(req?: Request): string {
  const existing = req?.headers.get("x-request-id")?.trim();
  if (existing) return existing;
  return `req_${crypto.randomUUID().replace(/-/g, "")}`;
}

function buildHeaders(
  requestId: string,
  extra?: Record<string, string>,
  publicCors = false
): Headers {
  const headers = new Headers(extra);
  headers.set("X-Request-Id", requestId);
  if (publicCors) {
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, X-Request-Id");
  }
  return headers;
}

export function apiV1Success<T>(
  data: T,
  options?: {
    status?: number;
    requestId?: string;
    headers?: Record<string, string>;
    publicCors?: boolean;
  }
): NextResponse {
  const requestId = options?.requestId || resolveRequestId();
  const headers = buildHeaders(requestId, options?.headers, options?.publicCors);
  return NextResponse.json(
    {
      success: true,
      data,
      error: null,
    },
    { status: options?.status ?? 200, headers }
  );
}

export function apiV1Paginated<T>(
  data: T[],
  pagination: { total: number; page: number; limit: number },
  options?: {
    requestId?: string;
    headers?: Record<string, string>;
  }
): NextResponse {
  const requestId = options?.requestId || resolveRequestId();
  const headers = buildHeaders(requestId, options?.headers);
  const total_pages = Math.max(1, Math.ceil(pagination.total / pagination.limit));

  return NextResponse.json(
    {
      success: true,
      data,
      meta: {
        total: pagination.total,
        page: pagination.page,
        limit: pagination.limit,
        total_pages,
      } satisfies ApiV1StandardMeta,
      error: null,
    },
    { status: 200, headers }
  );
}

export function apiV1CursorPaginated<T>(
  data: T[],
  pagination: { next_cursor: string | null; has_more: boolean; limit: number },
  options?: {
    requestId?: string;
    headers?: Record<string, string>;
  }
): NextResponse {
  const requestId = options?.requestId || resolveRequestId();
  const headers = buildHeaders(requestId, options?.headers);

  return NextResponse.json(
    {
      success: true,
      data,
      meta: pagination satisfies ApiV1CursorMeta,
      error: null,
    },
    { status: 200, headers }
  );
}

export function apiV1Error(params: {
  error: string;
  error_code: ApiV1ErrorCode;
  status: number;
  request_id?: string;
  errors?: FieldValidationIssue[];
  details?: Record<string, unknown>;
  headers?: Record<string, string>;
}): NextResponse {
  const requestId = params.request_id || resolveRequestId();
  const headers = buildHeaders(requestId, params.headers);

  return NextResponse.json(
    {
      success: false,
      data: null,
      error: params.error,
      error_code: params.error_code,
      request_id: requestId,
      ...(params.errors && params.errors.length > 0 ? { errors: params.errors } : {}),
      ...(params.details ? { details: params.details } : {}),
    },
    { status: params.status, headers }
  );
}

export function zodIssuesToV1Errors(zodError: {
  issues: Array<{ path: (string | number)[]; message: string }>;
}): FieldValidationIssue[] {
  return zodError.issues.map((issue) => ({
    field: issue.path.join(".") || "body",
    message: issue.message,
  }));
}

export function toXofInt(value: number | string | { toNumber(): number } | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const num = typeof value === "object" && "toNumber" in value ? value.toNumber() : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num);
}

export function toDecimalNumber(
  value: number | string | { toNumber(): number } | null | undefined
): number {
  if (value === null || value === undefined) return 0;
  const num = typeof value === "object" && "toNumber" in value ? value.toNumber() : Number(value);
  if (!Number.isFinite(num)) return 0;
  return num;
}
