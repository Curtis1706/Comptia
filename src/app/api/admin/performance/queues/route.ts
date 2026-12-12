import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";
import { DocumentStatus } from "@prisma/client";

/**
 * GET /api/admin/performance/queues
 * Monitoring des files asynchrones :
 * 1. Extraction OCR des Document (statuts réels: uploaded, processing, error, processed)
 * 2. Déclarations de TVA / alertes fiscales (état not_instrumented documenté car traitement synchrone)
 * Permission requise : metrics:read
 */
export const GET = withAdmin("metrics:read", async () => {
  const now = Date.now();

  // 1. Comptages par statut pour l'OCR Document
  const [
    pendingCount,
    processingCount,
    errorCount,
    processedCount,
    oldestPendingDoc,
  ] = await Promise.all([
    prisma.document.count({ where: { status: DocumentStatus.uploaded } }),
    prisma.document.count({ where: { status: DocumentStatus.processing } }),
    prisma.document.count({ where: { status: DocumentStatus.error } }),
    prisma.document.count({ where: { status: DocumentStatus.processed } }),
    prisma.document.findFirst({
      where: { status: { in: [DocumentStatus.uploaded, DocumentStatus.processing] } },
      orderBy: { created_at: "asc" },
      select: { id: true, created_at: true, filename: true },
    }),
  ]);

  let oldestPendingAgeMinutes = 0;
  if (oldestPendingDoc) {
    const diffMs = now - new Date(oldestPendingDoc.created_at).getTime();
    oldestPendingAgeMinutes = Math.max(0, Math.round(diffMs / (1000 * 60)));
  }

  let ocrQueueStatus: "healthy" | "warning" | "critical" = "healthy";
  if (oldestPendingAgeMinutes > 30 || errorCount > 20) {
    ocrQueueStatus = "critical";
  } else if (oldestPendingAgeMinutes > 15 || errorCount > 5) {
    ocrQueueStatus = "warning";
  }

  return adminSuccessResponse({
    ocr: {
      status: ocrQueueStatus,
      pending: pendingCount,
      processing: processingCount,
      error: errorCount,
      processed: processedCount,
      oldestPendingAgeMinutes,
      oldestPendingDocId: oldestPendingDoc?.id || null,
      stalled: oldestPendingAgeMinutes > 30,
    },
    vatAndFiscalAlerts: {
      status: "not_instrumented",
      message:
        "Traitement synchrone direct en base de données PostgreSQL. Aucune file asynchrone externe dédiée n'est configurée pour ce module.",
    },
  });
});
