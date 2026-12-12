import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";
import { getMecefConfig } from "@/lib/mecef";

interface CachedOverviewData {
  data: any;
  cachedAt: number;
}

let overviewCache: CachedOverviewData | null = null;
const CACHE_TTL_MS = 30_000; // 30 secondes

/**
 * GET /api/admin/metrics/overview
 * Métriques synthétiques du tableau de bord global Ceilow avec cache serveur de 30s.
 * Permission requise : dashboard:read
 */
export const GET = withAdmin("dashboard:read", async (req: NextRequest) => {
  const url = new URL(req.url);
  const bypassCache = url.searchParams.get("fresh") === "true";
  const now = Date.now();

  if (!bypassCache && overviewCache && now - overviewCache.cachedAt < CACHE_TTL_MS) {
    return adminSuccessResponse(overviewCache.data);
  }

  const nowDate = new Date(now);
  const fifteenMinutesAgo = new Date(now - 15 * 60 * 1000);
  const twentyFourHoursAgo = new Date(now - 24 * 60 * 60 * 1000);
  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);

  // 1. Live Companies (last_activity_at >= now - 15min)
  const liveCompanies = await prisma.company.count({
    where: {
      is_sandbox_tenant: false,
      is_suspended: false,
      last_activity_at: { gte: fifteenMinutesAgo },
    },
  });

  // 2. Inscriptions (signups) : aujourd'hui (depuis minuit), 7j, 30j et série des 30 jours
  const todayMidnight = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());

  const [signupsToday, signups7d, signups30d, allSignups30d] = await Promise.all([
    prisma.company.count({ where: { is_sandbox_tenant: false, created_at: { gte: todayMidnight } } }),
    prisma.company.count({ where: { is_sandbox_tenant: false, created_at: { gte: sevenDaysAgo } } }),
    prisma.company.count({ where: { is_sandbox_tenant: false, created_at: { gte: thirtyDaysAgo } } }),
    prisma.company.findMany({
      where: { is_sandbox_tenant: false, created_at: { gte: thirtyDaysAgo } },
      select: { created_at: true },
    }),
  ]);

  // Construction de la série temporelle 30 jours (YYYY-MM-DD)
  const seriesMap = new Map<string, number>();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().split("T")[0];
    seriesMap.set(key, 0);
  }
  for (const item of allSignups30d) {
    const key = item.created_at.toISOString().split("T")[0];
    if (seriesMap.has(key)) {
      seriesMap.set(key, (seriesMap.get(key) || 0) + 1);
    }
  }
  const series30d = Array.from(seriesMap.entries()).map(([date, count]) => ({ date, count }));

  // 3. Factures sur 24h
  const [invoicesTotal24h, invoicesNorm24h, invoicesAwaiting24h, invoicesFailed24h] =
    await Promise.all([
      prisma.invoice.count({
        where: { created_at: { gte: twentyFourHoursAgo }, company: { is_sandbox_tenant: false } },
      }),
      prisma.invoice.count({
        where: {
          created_at: { gte: twentyFourHoursAgo },
          mecef_status: "normalized",
          company: { is_sandbox_tenant: false },
        },
      }),
      prisma.invoice.count({
        where: {
          created_at: { gte: twentyFourHoursAgo },
          mecef_status: "awaiting_manual_normalization",
          company: { is_sandbox_tenant: false },
        },
      }),
      prisma.invoice.count({
        where: {
          created_at: { gte: twentyFourHoursAgo },
          mecef_status: "verification_failed",
          company: { is_sandbox_tenant: false },
        },
      }),
    ]);

  // 4. Taux de succès DGI 24h (% d'appels HTTP 200 sur MecefLog des 24h)
  const logs24h = await prisma.mecefLog.findMany({
    where: { created_at: { gte: twentyFourHoursAgo }, company: { is_sandbox_tenant: false } },
    select: { http_status: true, company_id: true },
  });

  const totalLogs24h = logs24h.length;
  const successLogs24h = logs24h.filter((l) => l.http_status === 200).length;
  const non200Logs24h = totalLogs24h - successLogs24h;
  const dgiSuccessRate24h =
    totalLogs24h > 0 ? Number(((successLogs24h / totalLogs24h) * 100).toFixed(2)) : null;
  const dgiRejectRate24h =
    totalLogs24h > 0 ? Number(((non200Logs24h / totalLogs24h) * 100).toFixed(2)) : 0;

  // 5. MRR mensualisé en FCFA (somme des Subscription actives)
  const activeSubscriptions = await prisma.subscription.findMany({
    where: { status: "active", company: { is_sandbox_tenant: false } },
    select: { amount_xof: true, billing_frequency: true },
  });

  let mrrXof = 0;
  for (const sub of activeSubscriptions) {
    const rawAmount = Number(sub.amount_xof);
    if (sub.billing_frequency === "yearly") {
      mrrXof += Math.round(rawAmount / 12);
    } else {
      mrrXof += rawAmount;
    }
  }

  // 6. Alertes automatiques
  const alerts: any[] = [];

  // Seuil d'alerte DGI
  const sysConfig = await prisma.systemConfig.findUnique({ where: { id: "singleton" } });
  const threshold = sysConfig ? Number(sysConfig.dgi_alert_threshold) : 5.0;

  if (totalLogs24h >= 10 && dgiRejectRate24h > threshold) {
    // Trouver les entreprises au pire taux
    const companyLogMap = new Map<string, { total: number; failed: number }>();
    for (const l of logs24h) {
      const entry = companyLogMap.get(l.company_id) || { total: 0, failed: 0 };
      entry.total += 1;
      if (l.http_status !== 200) entry.failed += 1;
      companyLogMap.set(l.company_id, entry);
    }

    const worstCompanies = Array.from(companyLogMap.entries())
      .filter(([_, s]) => s.failed > 0)
      .sort((a, b) => b[1].failed / b[1].total - a[1].failed / a[1].total)
      .slice(0, 5);

    alerts.push({
      id: "alert-dgi-reject",
      severity: "critical",
      kind: "DGI_REJECT_RATE",
      message: `Taux d'échec DGI critique de ${dgiRejectRate24h}% sur 24h (seuil d'alerte : ${threshold}%). ${worstCompanies.length} entreprise(s) affectée(s).`,
      count: worstCompanies.length,
      href: "/admin/mecef",
    });
  }

  // Alerte PAYMENT_FAILURES : entreprises avec >= 2 échecs de paiement sur 30j ou past_due
  const pastDueSubscriptions = await prisma.subscription.findMany({
    where: { status: "past_due" },
    select: { company_id: true },
  });

  const failedPayments = await prisma.subscriptionPayment.findMany({
    where: {
      status: { notIn: ["succeeded", "paid"] },
      created_at: { gte: thirtyDaysAgo },
    },
    select: { subscription: { select: { company_id: true } } },
  });

  const paymentFailureCompanyIds = new Set<string>();
  for (const sub of pastDueSubscriptions) {
    paymentFailureCompanyIds.add(sub.company_id);
  }
  const paymentCounts = new Map<string, number>();
  for (const fp of failedPayments) {
    const cid = fp.subscription?.company_id;
    if (cid) {
      const c = (paymentCounts.get(cid) || 0) + 1;
      paymentCounts.set(cid, c);
      if (c >= 2) paymentFailureCompanyIds.add(cid);
    }
  }

  if (paymentFailureCompanyIds.size > 0) {
    alerts.push({
      id: "alert-payment-failures",
      severity: "warning",
      kind: "PAYMENT_FAILURES",
      message: `${paymentFailureCompanyIds.size} entreprise(s) présentent des défauts de paiement répétés ou un abonnement en souffrance.`,
      count: paymentFailureCompanyIds.size,
      href: "/admin/companies?status=suspended",
    });
  }

  // Alerte NIM_MISSING : entreprises en production avec mecef_nim_configured nul
  const mecefCfg = getMecefConfig();
  if (mecefCfg.mode === "production") {
    const missingNimCount = await prisma.company.count({
      where: {
        is_sandbox_tenant: false,
        is_suspended: false,
        mecef_nim_configured: null,
      },
    });
    if (missingNimCount > 0) {
      alerts.push({
        id: "alert-nim-missing",
        severity: "warning",
        kind: "NIM_MISSING",
        message: `${missingNimCount} entreprise(s) active(s) n'ont pas de NIM configuré en environnement de production e-MECeF.`,
        count: missingNimCount,
        href: "/admin/mecef",
      });
    }
  }

  // Alerte DGI_TOKEN_EXPIRED : vérification du jeton machine DGI
  if (!mecefCfg.token && mecefCfg.mode !== "simulation") {
    alerts.push({
      id: "alert-token-expired",
      severity: "critical",
      kind: "DGI_TOKEN_EXPIRED",
      message: "Le jeton machine DGI (MECEF_TOKEN) est manquant ou non configuré sur la plateforme.",
      href: "/admin/mecef",
    });
  }

  // --- Alertes Jalon 3 (Observabilité & Diagnostic) ---

  // 1. Alerte CRITICAL_ERROR_GROUP : Erreur critique non résolue détectée récemment
  const recentCriticalLog = await prisma.appLog.findFirst({
    where: {
      level: "critical",
      created_at: { gte: twentyFourHoursAgo },
    },
    select: { id: true, message: true },
  });

  if (recentCriticalLog) {
    alerts.push({
      id: "alert-critical-error-group",
      severity: "critical",
      kind: "CRITICAL_ERROR_GROUP",
      message: `Erreur critique détectée sur la plateforme : "${recentCriticalLog.message.slice(0, 80)}..."`,
      href: "/admin/errors?status=nouveau",
    });
  }

  // 2. Alerte DB_POOL_SATURATION : Pool PostgreSQL > 90%
  try {
    const activityResult = await prisma.$queryRaw<Array<{ count: bigint | number }>>`
      SELECT count(*)::int as count FROM pg_stat_activity WHERE datname = current_database()
    `;
    const maxResult = await prisma.$queryRaw<Array<{ max_connections: string }>>`
      SHOW max_connections
    `;
    const active = Number(activityResult?.[0]?.count ?? 1);
    const max = parseInt(maxResult?.[0]?.max_connections ?? "100", 10) || 100;
    const poolUsage = Math.round((active / max) * 100);

    if (poolUsage > 90) {
      alerts.push({
        id: "alert-db-pool-saturation",
        severity: "critical",
        kind: "DB_POOL_SATURATION",
        message: `Saturation critique du pool PostgreSQL (${poolUsage}% de connexions utilisées : ${active}/${max}).`,
        href: "/admin/performance",
      });
    }
  } catch {
    // Non bloquant
  }

  // 3. Alerte OCR_QUEUE_STALLED : Document bloqué en file OCR > 30 minutes
  const oldestPendingDoc = await prisma.document.findFirst({
    where: { status: { in: ["uploaded", "processing"] } },
    orderBy: { created_at: "asc" },
    select: { id: true, created_at: true },
  });

  if (oldestPendingDoc) {
    const ageMinutes = Math.round((now - new Date(oldestPendingDoc.created_at).getTime()) / (1000 * 60));
    if (ageMinutes > 30) {
      alerts.push({
        id: "alert-ocr-queue-stalled",
        severity: "critical",
        kind: "OCR_QUEUE_STALLED",
        message: `La file de traitement OCR est bloquée : document en attente depuis ${ageMinutes} minutes.`,
        href: "/admin/performance",
      });
    }
  }

  const payload = {
    liveCompanies,
    signups: {
      today: signupsToday,
      last7d: signups7d,
      last30d: signups30d,
      series30d,
    },
    invoices24h: {
      total: invoicesTotal24h,
      normalized: invoicesNorm24h,
      awaiting_manual_normalization: invoicesAwaiting24h,
      verification_failed: invoicesFailed24h,
    },
    dgiSuccessRate24h,
    mrrXof,
    alerts,
  };

  overviewCache = {
    data: payload,
    cachedAt: now,
  };

  return adminSuccessResponse(payload);
});
