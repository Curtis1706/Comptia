import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { V1InvoiceUpdateSchema } from "@/lib/validators/api-v1";
import { InvoiceService, serializeInvoiceV1 } from "@/lib/services/invoice.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:read"], routeName: "/api/v1/invoices/[id]" },
    async (ctx) => {
      const invoice = await InvoiceService.getById(ctx.companyId, id, ctx.fiscalProfileId);
      return apiV1Success(serializeInvoiceV1(invoice), { requestId: ctx.requestId });
    }
  );
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:write"], routeName: "/api/v1/invoices/[id]" },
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

      const parsed = V1InvoiceUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Donnees de mise a jour invalides",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const updated = await InvoiceService.updateDraft(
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

      return apiV1Success(serializeInvoiceV1(updated), { requestId: ctx.requestId });
    }
  );
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:write"], routeName: "/api/v1/invoices/[id]" },
    async (ctx) => {
      const result = await InvoiceService.deleteDraft(
        {
          companyId: ctx.companyId,
          fiscalProfileId: ctx.fiscalProfileId,
          environment: ctx.environment,
          actorType: ctx.actorType,
          apiKeyId: ctx.apiKeyId,
          partnerAppId: ctx.partnerAppId,
          requestId: ctx.requestId,
        },
        id
      );

      return apiV1Success(result, { requestId: ctx.requestId });
    }
  );
}
