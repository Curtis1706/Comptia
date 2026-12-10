import { prisma } from "./prisma";
import { redactSecrets } from "./crypto";
import { logger } from "./observability/logger";
import type { AuditAction } from "@prisma/client";

export interface AuditLogParams {
  company_id: string;
  user_id?: string | null;
  actor_type?: "user" | "api_key" | "partner" | "system";
  api_key_id?: string | null;
  partner_app_id?: string | null;
  request_id?: string | null;
  action: AuditAction;
  resource?: string;
  resource_id?: string;
  entity?: string;
  entity_id?: string;
  details?: object | any;
  old_data?: object | any;
  new_data?: object | any;
  ip_address?: string;
  user_agent?: string;
}

/**
 * Ecrit une ligne immuable dans AuditLog (INSERT ONLY).
 * Expurge automatiquement tout champ sensible avant persistance.
 * Ne jette jamais d'exception pour ne pas bloquer l'operation metier.
 */
export async function logAction(params: AuditLogParams): Promise<void> {
  try {
    const resource = params.resource || params.entity || "General";
    const resource_id = String(params.resource_id || params.entity_id || "");
    const rawNewData = params.new_data ?? params.details;
    const oldData = params.old_data ? redactSecrets(params.old_data) : undefined;
    const newData = rawNewData ? redactSecrets(rawNewData) : undefined;

    await prisma.auditLog.create({
      data: {
        company_id: params.company_id,
        user_id: params.user_id ?? null,
        actor_type: params.actor_type ?? (params.api_key_id ? "api_key" : params.partner_app_id ? "partner" : "user"),
        api_key_id: params.api_key_id ?? null,
        partner_app_id: params.partner_app_id ?? null,
        request_id: params.request_id ?? null,
        action: params.action,
        resource,
        resource_id,
        old_data: oldData as object | undefined,
        new_data: newData as object | undefined,
        ip_address: params.ip_address,
        user_agent: params.user_agent,
      },
    });
  } catch (err) {
    logger.error("audit_log.write_failed", {
      resource: params.resource || params.entity,
      company_id: params.company_id,
      reason: err instanceof Error ? err.message : String(err),
    });
  }
}
