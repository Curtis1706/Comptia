import { withApiV1Handler, ApiV1DomainError } from "@/lib/api-v1-auth";
import { apiV1Error, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { runWithIdempotency } from "@/lib/idempotency";
import { V1InvoiceValidateSchema } from "@/lib/validators/api-v1";
import { InvoiceService, serializeInvoiceV1 } from "@/lib/services/invoice.service";

export const maxDuration = 60;

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:validate"], routeName: "/api/v1/invoices/[id]/validate" },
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

      const parsed = V1InvoiceValidateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Parametres de validation invalides",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const idem = await runWithIdempotency({
        req,
        companyId: ctx.companyId,
        actorKey: ctx.actorKey,
        method: "POST",
        path: `/api/v1/invoices/${id}/validate`,
        rawBody: body,
        requestId: ctx.requestId,
        handler: async () => {
          try {
            const outcome = await InvoiceService.validateAndNormalize(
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
                mode: parsed.data.normalization_mode,
                requireCompanyTokenInLive: true,
              }
            );

            if (outcome.state === "failed") {
              return {
                status: 422,
                body: {
                  success: false,
                  data: null,
                  error: outcome.invoice?.mecef_last_error || "Rejet e-MECeF DGI",
                  error_code: "MECEF_DGI_ERROR",
                  request_id: ctx.requestId,
                },
              };
            }

            const serialized = serializeInvoiceV1(outcome.invoice);
            return {
              status: outcome.timedOutOrAsync ? 202 : 200,
              body: {
                success: true,
                data: outcome.timedOutOrAsync
                  ? { ...serialized, polling_url: `/api/v1/invoices/${id}` }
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
