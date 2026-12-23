import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import {
  successJson,
  zodErrorResponse,
  handleServiceError,
  paginatedResponse,
} from "@/lib/api-response";
import { CreateInvoiceSchema } from "@/lib/validators";
import { InvoiceService } from "@/lib/services/invoice.service";
import { assertPlanQuotaAvailable } from "@/lib/services/plan-entitlements.service";

export const maxDuration = 60;

/**
 * GET /api/invoices
 */
export async function GET(req: Request) {
  const permCheck = await requirePermission(req, "invoices", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = parseInt(searchParams.get("limit") || "20", 10);
    const type = searchParams.get("type") as any;
    const status = searchParams.get("status") as any;
    const clientId = searchParams.get("client_id") || undefined;
    const search = searchParams.get("search") || undefined;

    const { items, total } = await InvoiceService.list({
      companyId: user.company_id,
      onlyWebSynced: true,
      page,
      limit,
      type: type || undefined,
      status: status || undefined,
      clientId,
      search,
    });

    return paginatedResponse(items, total, page, limit);
  } catch (err) {
    return handleServiceError(err);
  }
}

/**
 * POST /api/invoices
 */
export async function POST(req: Request) {
  const permCheck = await requirePermission(req, "invoices", "write");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const body = await req.json();
    const parsed = CreateInvoiceSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const data = parsed.data;
    const companyMecef = await prisma.company.findUnique({
      where: { id: user.company_id },
      select: { mecef_token_encrypted: true, is_sandbox_tenant: true },
    });
    const hasMecefToken = Boolean(
      companyMecef?.mecef_token_encrypted || companyMecef?.is_sandbox_tenant
    );
    const shouldNormalize =
      hasMecefToken && (data.type === "invoice" || data.type === "credit_note");

    if (shouldNormalize) {
      const quotaCheck = await assertPlanQuotaAvailable(
        user.company_id,
        "certified_invoices_per_month",
        { userId: user.id, userRole: user.role, module: "invoices" }
      );
      if (!quotaCheck.ok) return quotaCheck.response;
    }

    const result = await InvoiceService.create(
      {
        companyId: user.company_id,
        environment: "live",
        actorType: "user",
        userId: user.id,
      },
      {
        type: data.type,
        client_id: data.client_id,
        issue_date: data.issue_date,
        due_date: data.due_date,
        lines: data.lines.map((l) => ({
          description: l.description,
          quantity: l.quantity,
          unit_price: l.unit_price,
          vat_rate: l.vat_rate,
          tax_group: l.tax_group,
          tax_specific: l.tax_specific,
          accounting_account: l.accounting_account,
        })),
        payment_method: data.payment_method,
        notes: data.notes,
        aib_rate: data.aib_rate,
        aib_amount: data.aib_amount,
        tourist_tax_amount: data.tourist_tax_amount,
        additional_description: data.additional_description,
        commercial_message: data.commercial_message,
        mecef_original_ref: data.mecef_original_ref,
        mecef_uid: data.mecef_uid,
        mecef_dgi_code: data.mecef_dgi_code,
        mecef_nim: data.mecef_nim,
        mecef_status: shouldNormalize ? data.mecef_status : "draft",
        auto_normalize: shouldNormalize,
        normalization_mode: "sync",
      },
      {
        createDraftAccountingEntryImmediately: true,
        requireCompanyMecefTokenInLive: true,
      }
    );

    const isConfirmed =
      result.invoice?.mecef_state === "confirmed" ||
      result.invoice?.mecef_status === "normalized";
    const msg =
      data.type === "quote"
        ? "Devis créé avec succès"
        : !hasMecefToken
        ? "Facture enregistrée en brouillon (non certifiée DGI). Configurez votre jeton dans Paramètres > Certification e-MECeF pour la normaliser."
        : isConfirmed
        ? "Facture créée et normalisée e-MECeF avec succès"
        : "Facture créée (en attente de normalisation e-MECeF)";

    return successJson(result.invoice, msg, 201);
  } catch (err) {
    return handleServiceError(err);
  }
}
