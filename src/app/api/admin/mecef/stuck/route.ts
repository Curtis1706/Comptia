import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse } from "@/lib/admin/api-response";

/**
 * GET /api/admin/mecef/stuck
 * Liste des factures dont la normalisation DGI est bloquée ou en attente.
 * Permission requise : mecef:read
 */
export const GET = withAdmin("mecef:read", async () => {
  const stuckInvoices = await prisma.invoice.findMany({
    where: {
      mecef_status: { in: ["awaiting_manual_normalization", "verification_failed"] },
      company: { is_sandbox_tenant: false },
    },
    orderBy: { created_at: "asc" }, // Les plus anciennes d'abord pour régulation urgente
    take: 100,
    select: {
      id: true,
      reference: true,
      total_ttc: true,
      mecef_status: true,
      created_at: true,
      company: {
        select: {
          id: true,
          name: true,
          ifu: true,
        },
      },
      mecef_logs: {
        orderBy: { created_at: "desc" },
        take: 1,
        select: {
          error_desc: true,
          http_status: true,
          created_at: true,
        },
      },
      _count: {
        select: {
          mecef_logs: true,
        },
      },
    },
  });

  const now = Date.now();

  const formatted = stuckInvoices.map((inv) => {
    const createdAtMs = new Date(inv.created_at).getTime();
    const ageHours = Number(((now - createdAtMs) / (1000 * 60 * 60)).toFixed(1));
    const lastLog = inv.mecef_logs[0];
    const lastError = lastLog?.error_desc || null;

    return {
      id: inv.id,
      reference: inv.reference,
      company: inv.company,
      total_ttc: Number(inv.total_ttc),
      mecef_status: inv.mecef_status,
      created_at: inv.created_at.toISOString(),
      age_hours: ageHours,
      attempts_count: inv._count.mecef_logs,
      last_error: lastError,
    };
  });

  return adminSuccessResponse({
    total: formatted.length,
    items: formatted,
  });
});
