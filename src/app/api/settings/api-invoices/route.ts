import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import {
  successJson,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { ApiInvoicesHistoryQuerySchema } from "@/lib/validators/api-profiles";
import { serializeInvoiceV1 } from "@/lib/services/invoice.service";

/**
 * GET /api/settings/api-invoices
 * Historique dedie des factures API du compte (isole du journal web Facturation),
 * filtrable par etablissement/filiale (fiscal_profile_id) et environnement.
 */
export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const url = new URL(req.url);
    const parsed = ApiInvoicesHistoryQuerySchema.safeParse({
      environment: url.searchParams.get("environment") || "all",
      fiscal_profile_id: url.searchParams.get("fiscal_profile_id") || undefined,
      search: url.searchParams.get("search") || undefined,
      page: url.searchParams.get("page") || 1,
      limit: url.searchParams.get("limit") || 15,
    });
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const { environment, fiscal_profile_id, search, page, limit } = parsed.data;
    const ownerCompanyId = user.company_id;

    const sandbox = await prisma.company.findUnique({
      where: { parent_company_id: ownerCompanyId },
      select: { id: true },
    });

    const targetCompanyIds: string[] = [];
    if (environment === "live" || environment === "all") {
      targetCompanyIds.push(ownerCompanyId);
    }
    if ((environment === "test" || environment === "all") && sandbox) {
      targetCompanyIds.push(sandbox.id);
    }

    if (targetCompanyIds.length === 0) {
      return successJson({ items: [], total: 0, page, limit, total_pages: 1 });
    }

    const where: Prisma.InvoiceWhereInput = {
      company_id: { in: targetCompanyIds },
      OR: [
        { api_key_id: { not: null } },
        { partner_app_id: { not: null } },
        { fiscal_profile_id: { not: null } },
        ...(sandbox ? [{ company_id: sandbox.id }] : []),
      ],
      ...(fiscal_profile_id ? { fiscal_profile_id } : {}),
      ...(search
        ? {
            AND: [
              {
                OR: [
                  { reference: { contains: search, mode: "insensitive" } },
                  { external_ref: { contains: search, mode: "insensitive" } },
                  { mecef_dgi_code: { contains: search, mode: "insensitive" } },
                  { branch_name: { contains: search, mode: "insensitive" } },
                  { client: { name: { contains: search, mode: "insensitive" } } },
                ],
              },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        include: {
          lines: true,
          client: true,
          payments: true,
          company: {
            select: {
              id: true,
              name: true,
              ifu: true,
              rccm: true,
              address: true,
              city: true,
              country: true,
              phone: true,
              email: true,
              website: true,
              logo_url: true,
              is_sandbox_tenant: true,
            },
          },
          fiscal_profile: {
            select: {
              id: true,
              name: true,
              branch_name: true,
              ifu: true,
              rccm: true,
              address: true,
              city: true,
              country: true,
              phone: true,
              email: true,
              website: true,
              logo_url: true,
              tax_regime: true,
            },
          },
        },
        orderBy: { created_at: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.invoice.count({ where }),
    ]);

    return successJson({
      items: rows.map(serializeInvoiceV1),
      total,
      page,
      limit,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    return handleServiceError(err);
  }
}
