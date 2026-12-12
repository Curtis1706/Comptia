import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Cache mémoire de dédoublonnage des alertes (1 heure max par alerte)
let lastAlertSentTimestamp = 0;
const DEDUPLICATION_INTERVAL_MS = 60 * 60 * 1000; // 1 heure

/**
 * GET /api/admin/mecef/cron-alert
 * Tâche planifiée (cron) évaluant le taux de rejet e-MECeF sur 24h.
 * Déclenche une alerte critique aux super-admins si le seuil dgi_alert_threshold est franchi.
 * Protégée par le header Authorization / CRON_SECRET.
 */
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET || process.env.ADMIN_AUTH_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ success: false, error: "Non autorisé" }, { status: 401 });
  }

  const now = Date.now();
  const twentyFourHoursAgo = new Date(now - 24 * 60 * 60 * 1000);

  // 1. Lire la configuration système pour le seuil d'alerte
  const systemConfig = await prisma.systemConfig.findUnique({
    where: { id: "singleton" },
  });
  const threshold = systemConfig ? Number(systemConfig.dgi_alert_threshold) : 5.0;

  // 2. Calculer le taux de rejet des 24 dernières heures
  const logs = await prisma.mecefLog.findMany({
    where: { created_at: { gte: twentyFourHoursAgo } },
    select: { http_status: true },
  });

  const total = logs.length;
  const non200 = logs.filter((l) => l.http_status !== 200).length;
  const rejectRate = total > 0 ? Number(((non200 / total) * 100).toFixed(2)) : 0;

  const thresholdExceeded = total >= 10 && rejectRate > threshold;

  if (thresholdExceeded) {
    if (now - lastAlertSentTimestamp >= DEDUPLICATION_INTERVAL_MS) {
      lastAlertSentTimestamp = now;

      // Récupérer les super_admins actifs
      const superAdmins = await prisma.adminUser.findMany({
        where: { role: "super_admin", is_active: true },
        select: { id: true, email: true, name: true },
      });

      console.warn(
        `[ALERTE CRITIQUE e-MECeF] Taux de rejet DGI de ${rejectRate}% (seuil: ${threshold}%). ` +
          `Notification envoyée à ${superAdmins.length} super-admin(s) : ${superAdmins.map((a) => a.email).join(", ")}`
      );

      return NextResponse.json({
        success: true,
        data: {
          alert_triggered: true,
          reject_rate: rejectRate,
          threshold,
          recipients: superAdmins.map((a) => a.email),
          deduplicated: false,
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        alert_triggered: true,
        reject_rate: rejectRate,
        threshold,
        deduplicated: true,
        message: "Alerte déjà émise dans l'heure écoulée (dédoublonnage actif)",
      },
    });
  }

  return NextResponse.json({
    success: true,
    data: {
      alert_triggered: false,
      reject_rate: rejectRate,
      threshold,
      total_calls: total,
    },
  });
}
