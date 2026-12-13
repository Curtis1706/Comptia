import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import {
  successJson,
  errorResponse,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { SandboxTestInvoiceSchema } from "@/lib/validators/api-profiles";
import { getOrCreateSandboxCompany } from "@/lib/services/sandbox-provisioner.service";
import { assertSandboxAllowed } from "@/lib/services/api-access.service";
import { InvoiceService, serializeInvoiceV1 } from "@/lib/services/invoice.service";
import { ApiPublicLinkService } from "@/lib/services/api-public-link.service";

export const maxDuration = 60;

/**
 * POST /api/settings/api-sandbox/test-invoice
 * Assistant visuel Sandbox (FR-010, FR-011) : cree et certifie en Mode Test
 * une facture de demonstration sans aucun jeton DGI reel ni autorisation Production.
 */
export async function POST(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = SandboxTestInvoiceSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const sbCheck = await assertSandboxAllowed(user.company_id);
    if (!sbCheck.allowed) {
      return errorResponse(sbCheck.message, sbCheck.status);
    }

    const sandboxCompany = await getOrCreateSandboxCompany(user.company_id);
    const {
      branch_name,
      operator_name,
      client_name,
      description,
      unit_price_ttc,
      quantity,
      tax_group,
    } = parsed.data;

    const vatRate = tax_group === "B" || tax_group === "D" ? 18 : 0;
    let unitPriceHt = unit_price_ttc;
    if (vatRate > 0) {
      const targetTotalTtc = Math.round(unit_price_ttc * quantity);
      const approxTotalHt = targetTotalTtc / (1 + vatRate / 100);
      const candidates = [Math.floor(approxTotalHt), Math.ceil(approxTotalHt)];
      let bestTotalHt = Math.round(approxTotalHt);
      let bestDiff = Number.POSITIVE_INFINITY;
      for (const ht of candidates) {
        const diff = Math.abs(ht + Math.round((ht * vatRate) / 100) - targetTotalTtc);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestTotalHt = ht;
        }
      }
      unitPriceHt =
        quantity === 1
          ? bestTotalHt
          : Math.round((bestTotalHt / quantity) * 10000) / 10000;
    }
    const now = new Date();
    const due = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const created = await InvoiceService.create(
      {
        companyId: sandboxCompany.id,
        environment: "test",
        actorType: "user",
        userId: user.id,
      },
      {
        type: "invoice",
        client: {
          name: client_name,
          email: "demo-sandbox@ceilow.test",
          address: "Cotonou, Benin",
        },
        issue_date: now,
        due_date: due,
        lines: [
          {
            description,
            quantity,
            unit_price: unitPriceHt,
            vat_rate: vatRate,
            tax_group,
          },
        ],
        payment_method: "cash",
        branch_name,
        operator_name,
        auto_normalize: true,
        normalization_mode: "sync",
      },
      {
        createDraftAccountingEntryImmediately: false,
        requireCompanyMecefTokenInLive: false,
      }
    );

    const origin = new URL(req.url).origin;
    const publicLink = await ApiPublicLinkService.createLink({
      companyId: sandboxCompany.id,
      invoiceId: created.invoice.id,
      format: "ticket",
      expiresInMinutes: 60 * 24,
      origin,
    });

    const serialized = serializeInvoiceV1(created.invoice);

    return successJson(
      {
        invoice: serialized,
        public_link: publicLink,
        preview_urls: {
          ticket: `/api/public/invoices/${publicLink.url.split("/").pop()}/pdf?format=ticket`,
          ticket58: `/api/public/invoices/${publicLink.url.split("/").pop()}/pdf?format=ticket58`,
          a4: `/api/public/invoices/${publicLink.url.split("/").pop()}/pdf?format=a4`,
        },
      },
      "Facture d'essai Sandbox generee et certifiee (simulation).",
      201
    );
  } catch (err) {
    if (err instanceof ApiV1DomainError) {
      return errorResponse(err.message, err.status);
    }
    return handleServiceError(err);
  }
}
