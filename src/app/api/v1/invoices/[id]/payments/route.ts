import { withApiV1Handler, ApiV1DomainError } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { runWithIdempotency } from "@/lib/idempotency";
import { V1PaymentCreateSchema } from "@/lib/validators/api-v1";
import { InvoiceService } from "@/lib/services/invoice.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:read"], routeName: "/api/v1/invoices/[id]/payments" },
    async (ctx) => {
      const data = await InvoiceService.listPayments(ctx.companyId, id, ctx.fiscalProfileId);
      return apiV1Success(data, { requestId: ctx.requestId });
    }
  );
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:write"], routeName: "/api/v1/invoices/[id]/payments" },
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

      const parsed = V1PaymentCreateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Donnees de paiement invalides",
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
        path: `/api/v1/invoices/${id}/payments`,
        rawBody: body,
        requestId: ctx.requestId,
        handler: async () => {
          try {
            const payment = await InvoiceService.recordPayment(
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
              parsed.data
            );
            return {
              status: 201,
              body: {
                success: true,
                data: {
                  id: payment.id,
                  invoice_id: payment.invoice_id,
                  external_ref: payment.external_ref,
                  amount: Math.round(Number(payment.amount)),
                  currency: "XOF",
                  payment_date: payment.payment_date,
                  payment_method: payment.payment_method,
                  reference: payment.reference,
                  created_at: payment.created_at,
                },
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
