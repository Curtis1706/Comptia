import { LogLevel as PrismaLogLevel, type ApiEnvironment } from "@prisma/client";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { redactSecrets } from "@/lib/crypto";
import { redact } from "./redact";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface ApiCallLogInput {
  company_id: string;
  api_key_id?: string | null;
  partner_app_id?: string | null;
  environment: ApiEnvironment;
  method: string;
  route: string;
  status_code: number;
  duration_ms: number;
  ip_address?: string | null;
  request_id: string;
  error_code?: string | null;
}

const logBuffer: ApiCallLogInput[] = [];
let flushScheduled = false;

function writeStructuredLog(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>
): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ? (redactSecrets(meta) as Record<string, unknown>) : {}),
  };

  const line = `${JSON.stringify(payload)}\n`;
  if (level === "error" || level === "warn") {
    process.stderr.write(line);
  } else {
    process.stdout.write(line);
  }
}

export const logger = {
  debug(event: string, meta?: Record<string, unknown>) {
    if (process.env.NODE_ENV !== "production") {
      writeStructuredLog("debug", event, meta);
    }
  },
  info(event: string, meta?: Record<string, unknown>) {
    writeStructuredLog("info", event, meta);
  },
  warn(event: string, meta?: Record<string, unknown>) {
    writeStructuredLog("warn", event, meta);
  },
  warning(event: string, meta?: Record<string, unknown>) {
    writeStructuredLog("warn", event, meta);
  },
  error(event: string, meta?: Record<string, unknown>) {
    writeStructuredLog("error", event, meta);
  },
  critical(event: string, meta?: Record<string, unknown>) {
    writeStructuredLog("error", event, { severity: "critical", ...(meta || {}) });
  },
};

export async function flushApiCallLogs(): Promise<void> {
  if (logBuffer.length === 0) return;
  const batch = logBuffer.splice(0, logBuffer.length);
  try {
    await prisma.apiCallLog.createMany({
      data: batch.map((item) => ({
        company_id: item.company_id,
        api_key_id: item.api_key_id ?? null,
        partner_app_id: item.partner_app_id ?? null,
        environment: item.environment,
        method: item.method,
        route: item.route,
        status_code: item.status_code,
        duration_ms: Math.max(0, Math.round(item.duration_ms)),
        ip_address: item.ip_address ?? null,
        request_id: item.request_id,
        error_code: item.error_code ?? null,
      })),
    });
  } catch (err) {
    logger.error("api_call_log.flush_failed", {
      count: batch.length,
      reason: err instanceof Error ? err.message : String(err),
    });
  }
}

export function enqueueApiCallLog(entry: ApiCallLogInput): void {
  logBuffer.push(entry);

  if (logBuffer.length >= 25) {
    void flushApiCallLogs();
    return;
  }

  // En environnement Next.js (Vercel/Coolify), after() garantit le flush avant la fermeture du runtime
  try {
    after(() => flushApiCallLogs());
    return;
  } catch {
    // Hors scope requete Next.js (scripts/tests) : repli setTimeout
  }

  if (!flushScheduled) {
    flushScheduled = true;
    const timer = setTimeout(() => {
      flushScheduled = false;
      void flushApiCallLogs();
    }, 250);
    if (typeof timer.unref === "function") {
      timer.unref();
    }
  }
}

// ─── AppLog Batch Logger (Jalon 3 Observability) ──────────────────────────────

export interface LogEventInput {
  level: PrismaLogLevel;
  message: string;
  source?: string | null;
  http_status?: number | null;
  route?: string | null;
  company_id?: string | null;
  user_id?: string | null;
  request_id?: string | null;
  context?: Record<string, any> | null;
}

interface BufferedAppLog extends LogEventInput {
  created_at: Date;
}

let appLogBuffer: BufferedAppLog[] = [];
let appFlushTimeout: NodeJS.Timeout | null = null;
const APP_BUFFER_MAX_SIZE = 50;
const APP_FLUSH_INTERVAL_MS = 2000;

export async function flushLogs(): Promise<void> {
  if (appFlushTimeout) {
    clearTimeout(appFlushTimeout);
    appFlushTimeout = null;
  }

  if (appLogBuffer.length === 0) return;

  const logsToWrite = [...appLogBuffer];
  appLogBuffer = [];

  try {
    const data = logsToWrite.map((log) => ({
      level: log.level,
      message: log.message,
      source: log.source ?? null,
      http_status: log.http_status ?? null,
      route: log.route ?? null,
      company_id: log.company_id ?? null,
      user_id: log.user_id ?? null,
      request_id: log.request_id ?? null,
      context: log.context ? (redact(log.context) as any) : undefined,
      created_at: log.created_at,
    }));

    await prisma.appLog.createMany({ data });
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[Observability Logger] Échec d'écriture AppLog (ignoré sans bloquer) :", err);
    }
  }
}

export function logEvent(input: LogEventInput): void {
  try {
    const redactedContext = input.context ? redact(input.context) : null;
    const redactedMessage =
      typeof input.message === "string" ? redact(input.message) : String(input.message);

    appLogBuffer.push({
      level: input.level,
      message: redactedMessage,
      source: input.source ?? null,
      http_status: input.http_status ?? null,
      route: input.route ?? null,
      company_id: input.company_id ?? null,
      user_id: input.user_id ?? null,
      request_id: input.request_id ?? null,
      context: redactedContext,
      created_at: new Date(),
    });

    if (appLogBuffer.length >= APP_BUFFER_MAX_SIZE) {
      void flushLogs();
    } else if (!appFlushTimeout) {
      appFlushTimeout = setTimeout(() => {
        void flushLogs();
      }, APP_FLUSH_INTERVAL_MS);
    }
  } catch {
    // Non-blocking
  }
}

export const appLogger = {
  info: (message: string, extra?: Partial<LogEventInput>) =>
    logEvent({ level: PrismaLogLevel.info, message, ...extra }),
  warning: (message: string, extra?: Partial<LogEventInput>) =>
    logEvent({ level: PrismaLogLevel.warning, message, ...extra }),
  error: (message: string, extra?: Partial<LogEventInput>) =>
    logEvent({ level: PrismaLogLevel.error, message, ...extra }),
  critical: (message: string, extra?: Partial<LogEventInput>) =>
    logEvent({ level: PrismaLogLevel.critical, message, ...extra }),
  flush: flushLogs,
};
