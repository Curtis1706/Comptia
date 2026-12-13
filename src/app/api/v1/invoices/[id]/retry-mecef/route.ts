import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success } from "@/lib/api-v1-response";
import { MecefStateMachineService } from "@/lib/services/mecef-state-machine.service";
import { InvoiceService, serializeInvoiceV1 } from "@/lib/services/invoice.service";

export const maxDuration = 60;

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:validate"], routeName: "/api/v1/invoices/[id]/retry-mecef" },
    async (ctx) => {
      await InvoiceService.getById(ctx.companyId, id, ctx.fiscalProfileId);
      const outcome = await MecefStateMachineService.normalizeInvoiceWithStateMachine({
        companyId: ctx.companyId,
        invoiceId: id,
        environment: ctx.environment,
        mode: "sync",
        requireCompanyTokenInLive: !ctx.isSandbox,
      });

      if (outcome.state === "failed") {
        return apiV1Error({
          error: outcome.invoice?.mecef_last_error || "Echec de certification e-MECeF",
          error_code: "MECEF_DGI_ERROR",
          status: 422,
          request_id: ctx.requestId,
        });
      }

      const serialized = serializeInvoiceV1(outcome.invoice);
      return apiV1Success(
        outcome.timedOutOrAsync
          ? { ...serialized, polling_url: `/api/v1/invoices/${id}` }
          : serialized,
        {
          status: outcome.timedOutOrAsync ? 202 : 200,
          requestId: ctx.requestId,
        }
      );
    }
  );
}
