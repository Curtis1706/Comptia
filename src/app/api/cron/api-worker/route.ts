import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { timingSafeEqualStr } from "@/lib/crypto";
import { logger } from "@/lib/observability/logger";
import { MecefStateMachineService } from "@/lib/services/mecef-state-machine.service";
import { WebhookOutboxService } from "@/lib/services/webhook-outbox.service";
import { purgeInactiveSandboxes } from "@/lib/services/sandbox-provisioner.service";
import { processApiBillingCron } from "@/lib/services/api-billing-cron.service";
import { processSaasBillingCron } from "@/lib/services/saas-billing-cron.service";

export const maxDuration = 60;

/**
 * Worker Cron execute toutes les 1 minute par Vercel Cron :
 * 1. Reconciliation factures DGI e-MECeF en attente (submitted / unknown / submitting)
 * 2. Dispatch et retry des WebhookDelivery Outbox
 * 3. Purges periodiques (IdempotencyRecord et PartnerAuthCode expires, ApiCallLog > 90j, Sandbox inactifs > 45j)
 */
export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const auth = req.headers.get("authorization") || "";
  const provided = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";

  if (!cronSecret || !provided || !timingSafeEqualStr(provided, cronSecret)) {
    return NextResponse.json(
      { success: false, data: null, error: "Acces cron non autorise" },
      { status: 401 }
    );
  }

  const now = new Date();
  const logsRetentionCutoff = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

  try {
    const [
      mecefStats,
      webhookStats,
      apiBillingStats,
      saasBillingStats,
      delIdempotency,
      delAuthCodes,
      delApiLogs,
      delRateLimitBuckets,
      purgedSandboxes,
    ] = await Promise.all([
      MecefStateMachineService.reconcilePendingInvoices(20),
      WebhookOutboxService.processPendingDeliveries(30),
      processApiBillingCron(now),
      processSaasBillingCron(now),
      prisma.idempotencyRecord.deleteMany({
        where: { expires_at: { lt: now } },
      }),
      prisma.partnerAuthCode.deleteMany({
        where: {
          OR: [{ expires_at: { lt: now } }, { used_at: { not: null } }],
        },
      }),
      prisma.apiCallLog.deleteMany({
        where: { created_at: { lt: logsRetentionCutoff } },
      }),
      prisma.rateLimitBucket.deleteMany({
        where: { reset_at: { lt: now } },
      }),
      purgeInactiveSandboxes(45),
    ]);

    logger.info("cron.api_worker_completed", {
      mecef: mecefStats,
      webhooks: webhookStats,
      api_billing: apiBillingStats,
      saas_billing: saasBillingStats,
      purged_idempotency: delIdempotency.count,
      purged_auth_codes: delAuthCodes.count,
      purged_api_logs: delApiLogs.count,
      purged_rate_limit_buckets: delRateLimitBuckets.count,
      purged_sandboxes: purgedSandboxes,
    });

    return NextResponse.json({
      success: true,
      data: {
        mecef: mecefStats,
        webhooks: webhookStats,
        api_billing: apiBillingStats,
        saas_billing: saasBillingStats,
        purges: {
          idempotency_records: delIdempotency.count,
          partner_auth_codes: delAuthCodes.count,
          api_call_logs: delApiLogs.count,
          rate_limit_buckets: delRateLimitBuckets.count,
          inactive_sandboxes: purgedSandboxes,
        },
      },
      error: null,
    });
  } catch (err) {
    logger.error("cron.api_worker_failed", {
      reason: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { success: false, data: null, error: "Erreur execution worker cron" },
      { status: 500 }
    );
  }
}
