import { withApiV1Handler, ApiV1DomainError } from "@/lib/api-v1-auth";
import { apiV1Error, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { runWithIdempotency } from "@/lib/idempotency";
import { V1InvoiceConvertSchema } from "@/lib/validators/api-v1";
import { InvoiceService, serializeInvoiceV1 } from "@/lib/services/invoice.service";

export const maxDuration = 60;

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:write"], routeName: "/api/v1/invoices/[id]/convert" },
    async (ctx) => {
      let body: unknown = {};
      try {
        const text = await req.text();
        if (text.trim()) body = JSON.parse(text);
      } catch {
        return apiV1Error({
          error: "Corps JSON invalide",
          error_code: "VALIDATION_ERROR",
          status: 400,
          request_id: ctx.requestId,
        });
      }

      const parsed = V1InvoiceConvertSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Parametres de conversion invalides",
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
        path: `/api/v1/invoices/${id}/convert`,
        rawBody: body,
        requestId: ctx.requestId,
        handler: async () => {
          try {
            const res = await InvoiceService.convertQuoteToInvoice(
              {
                companyId: ctx.companyId,
                fiscalProfileId: ctx.fiscalProfileId,
                environment: ctx.environment,
                actorType: ctx.actorType,
                apiKeyId: ctx.apiKeyId,
                partnerAppId: ctx.partnerAppId,
                requestId: ctx.requestId,
              },
              id,
              {
                ...parsed.data,
                requireCompanyMecefTokenInLive: true,
              }
            );
            const serialized = serializeInvoiceV1(res.invoice);
            return {
              status: res.acceptedAsync ? 202 : 201,
              body: {
                success: true,
                data: res.acceptedAsync
                  ? { ...serialized, polling_url: `/api/v1/invoices/${res.invoice.id}` }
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
