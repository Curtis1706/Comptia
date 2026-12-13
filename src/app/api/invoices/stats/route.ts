import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { successJson, handlePrismaError } from "@/lib/api-response";
import { toNumber } from "@/lib/accounting";

/**
 * GET /api/invoices/stats
 * Returns KPIs for invoices. Requires 'read' on invoices.
 */
export async function GET(req: Request) {
  const permCheck = await requirePermission(req, "invoices", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const companyId = user.company_id;
    const now = new Date();
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const previousMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const [
      stats,
      unpaidStats,
      countsByStatus,
      companyMecef,
      currentMonthStats,
      previousMonthStats,
    ] = await Promise.all([
      prisma.invoice.aggregate({
        where: {
          company_id: companyId,
          type: "invoice",
          status: { not: "cancelled" },
        },
        _sum: { total_ttc: true, subtotal_ht: true, vat_amount: true },
        _count: { id: true },
      }),
      prisma.invoice.aggregate({
        where: {
          company_id: companyId,
          type: "invoice",
          status: { in: ["sent", "viewed", "overdue"] },
        },
        _sum: { total_ttc: true },
        _count: { id: true },
      }),
      prisma.invoice.groupBy({
        by: ["status"],
        where: { company_id: companyId, type: "invoice" },
        _count: { id: true },
      }),
      prisma.company.findUnique({
        where: { id: companyId },
        select: {
          mecef_token_encrypted: true,
          mecef_nim_configured: true,
          mecef_verified_at: true,
          is_sandbox_tenant: true,
        },
      }),
      prisma.invoice.aggregate({
        where: {
          company_id: companyId,
          type: "invoice",
          status: { not: "cancelled" },
          issue_date: { gte: currentMonthStart },
        },
        _sum: { total_ttc: true },
      }),
      prisma.invoice.aggregate({
        where: {
          company_id: companyId,
          type: "invoice",
          status: { not: "cancelled" },
          issue_date: { gte: previousMonthStart, lt: currentMonthStart },
        },
        _sum: { total_ttc: true },
      }),
    ]);

    const statusCounts: Record<string, number> = {};
    countsByStatus.forEach((s) => {
      statusCounts[s.status] = s._count.id;
    });

    const currentMonthRev = toNumber(currentMonthStats._sum.total_ttc);
    const previousMonthRev = toNumber(previousMonthStats._sum.total_ttc);
    const revenueTrendPct =
      previousMonthRev > 0
        ? Math.round(((currentMonthRev - previousMonthRev) / previousMonthRev) * 1000) / 10
        : null;

    return successJson({
      total_revenue: toNumber(stats._sum.total_ttc),
      total_ht: toNumber(stats._sum.subtotal_ht),
      total_vat: toNumber(stats._sum.vat_amount),
      total_count: stats._count.id,
      unpaid_amount: toNumber(unpaidStats._sum.total_ttc),
      unpaid_count: unpaidStats._count.id,
      revenue_trend_pct: revenueTrendPct,
      status_counts: statusCounts,
      mecef_configured: Boolean(
        companyMecef?.mecef_token_encrypted || companyMecef?.is_sandbox_tenant
      ),
      mecef_nim: companyMecef?.mecef_nim_configured || null,
      mecef_verified_at: companyMecef?.mecef_verified_at || null,
    });
  } catch (err) {
    return handlePrismaError(err);
  }
}
