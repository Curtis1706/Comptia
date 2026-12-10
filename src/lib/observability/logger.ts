import type { ApiEnvironment } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { redactSecrets } from "@/lib/crypto";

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
  error(event: string, meta?: Record<string, unknown>) {
    writeStructuredLog("error", event, meta);
  },
};

/**
 * Vide immediatement la file d'insertion des logs API vers PostgreSQL.
 */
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

/**
 * Enregistre un appel API v1 en lot asynchrone (non bloquant pour la reponse client).
 */
export function enqueueApiCallLog(entry: ApiCallLogInput): void {
  logBuffer.push(entry);

  if (logBuffer.length >= 25) {
    void flushApiCallLogs();
    return;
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
