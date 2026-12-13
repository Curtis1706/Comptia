import { withApiV1Handler, ApiV1DomainError } from "@/lib/api-v1-auth";
import {
  apiV1Error,
  apiV1Paginated,
  zodIssuesToV1Errors,
} from "@/lib/api-v1-response";
import { runWithIdempotency } from "@/lib/idempotency";
import { V1InvoiceCreateSchema } from "@/lib/validators/api-v1";
import { InvoiceService, serializeInvoiceV1 } from "@/lib/services/invoice.service";

export const maxDuration = 60;

export async function GET(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:read"], routeName: "/api/v1/invoices" },
    async (ctx) => {
      const { searchParams } = new URL(req.url);
      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "25", 10) || 25));
      const type = (searchParams.get("type") || undefined) as any;
      const status = (searchParams.get("status") || undefined) as any;
      const mecefState = searchParams.get("mecef_state") || undefined;
      const clientId = searchParams.get("client_id") || undefined;
      const externalRef = searchParams.get("external_ref") || undefined;
      const search = searchParams.get("search") || undefined;
      const from = searchParams.get("from") ? new Date(searchParams.get("from")!) : undefined;
      const to = searchParams.get("to") ? new Date(searchParams.get("to")!) : undefined;

      const { items, total } = await InvoiceService.list({
        companyId: ctx.companyId,
        fiscalProfileId: ctx.fiscalProfileId,
        page,
        limit,
        type,
        status,
        mecefState,
        clientId,
        externalRef,
        search,
        from,
        to,
      });

      return apiV1Paginated(
        items.map((inv) => serializeInvoiceV1(inv)),
        { total, page, limit },
        { requestId: ctx.requestId }
      );
    }
  );
}

export async function POST(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:write"], routeName: "/api/v1/invoices" },
    async (ctx) => {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return apiV1Error({
          error: "Corps JSON invalide",
          error_code: "VALIDATION_ERROR",
          status: 400,
          request_id: ctx.requestId,
        });
      }

      const parsed = V1InvoiceCreateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Donnees de facture invalides",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      if (parsed.data.auto_normalize && !ctx.scopes.has("invoices:validate")) {
        return apiV1Error({
          error: "Le scope 'invoices:validate' est requis lorsque auto_normalize=true",
          error_code: "INSUFFICIENT_SCOPE",
          status: 403,
          request_id: ctx.requestId,
        });
      }

      const idem = await runWithIdempotency({
        req,
        companyId: ctx.companyId,
        actorKey: ctx.actorKey,
        method: "POST",
        path: "/api/v1/invoices",
        rawBody: body,
        requestId: ctx.requestId,
        handler: async () => {
          try {
            const res = await InvoiceService.create(
              {
                companyId: ctx.companyId,
                fiscalProfileId: ctx.fiscalProfileId,
                environment: ctx.environment,
                actorType: ctx.actorType,
                apiKeyId: ctx.apiKeyId,
                partnerAppId: ctx.partnerAppId,
                requestId: ctx.requestId,
              },
              parsed.data,
              {
                createDraftAccountingEntryImmediately: false,
                requireCompanyMecefTokenInLive: true,
              }
            );

            const status = res.acceptedAsync ? 202 : 201;
            const serialized = serializeInvoiceV1(res.invoice);
            return {
              status,
              body: {
                success: true,
                data: res.acceptedAsync
                  ? {
                      ...serialized,
                      polling_url: `/api/v1/invoices/${res.invoice.id}`,
                    }
                  : serialized,
                error: null,
              },
            };
          } catch (err) {
            if (err instanceof ApiV1DomainError) {
              return {
                status: err.status,
                body: {
                  success: false,
                  data: null,
                  error: err.message,
                  error_code: err.errorCode,
                  request_id: ctx.requestId,
                },
              };
            }
            throw err;
          }
        },
      });

      return idem.response;
    }
  );
}
