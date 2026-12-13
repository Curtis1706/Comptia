import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { successJson, handleServiceError } from "@/lib/api-response";

/**
 * GET /api/settings/billing
 * Abonnement comptable Ceilow reel de l'entreprise : formule, statut, periode,
 * compteurs d'usage et historique des reglements. Aucune donnee statique.
 */
export async function GET(req: Request) {
  const permCheck = await requirePermission(req, "company_settings", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const companyId = user.company_id;
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [subscription, collaborators, certifiedThisMonth, documents, storage, config] =
      await Promise.all([
        prisma.subscription.findUnique({
          where: { company_id: companyId },
          include: { payments: { orderBy: { created_at: "desc" }, take: 12 } },
        }),
        prisma.user.count({ where: { company_id: companyId } }),
        prisma.invoice.count({
          where: {
            company_id: companyId,
            mecef_state: "confirmed",
            issue_date: { gte: monthStart },
          },
        }),
        prisma.document.count({ where: { company_id: companyId } }),
        prisma.document.aggregate({
          where: { company_id: companyId },
          _sum: { file_size: true },
        }),
        prisma.systemConfig.findUnique({
          where: { id: "singleton" },
          select: {
            api_pay_mobile_number: true,
            api_pay_holder_name: true,
            api_pay_mobile_networks: true,
          },
        }),
      ]);

    return successJson({
      subscription: subscription
        ? {
            plan: subscription.plan,
            status: subscription.status,
            billing_frequency: subscription.billing_frequency,
            current_period_start: subscription.current_period_start,
            current_period_end: subscription.current_period_end,
            trial_ends_at: subscription.trial_ends_at,
            canceled_at: subscription.canceled_at,
            amount_xof: Math.round(Number(subscription.amount_xof)),
            is_custom_price: subscription.is_custom_price,
          }
        : null,
      payments: (subscription?.payments ?? []).map((p) => ({
        id: p.id,
        amount_xof: Math.round(Number(p.amount_xof)),
        payment_method: p.payment_method,
        status: p.status,
        paid_at: p.paid_at,
        created_at: p.created_at,
      })),
      usage: {
        collaborators,
        certified_invoices_this_month: certifiedThisMonth,
        documents,
        storage_bytes: Number(storage._sum.file_size ?? 0),
      },
      payment_instructions: {
        mobile_number: config?.api_pay_mobile_number ?? null,
        holder_name: config?.api_pay_holder_name ?? null,
        networks: config?.api_pay_mobile_networks ?? [],
      },
    });
  } catch (err) {
    return handleServiceError(err);
  }
}
