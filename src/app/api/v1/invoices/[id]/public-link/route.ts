import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { V1PublicLinkCreateSchema } from "@/lib/validators/api-v1";
import { ApiPublicLinkService } from "@/lib/services/api-public-link.service";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:read"], routeName: "/api/v1/invoices/[id]/public-link" },
    async (ctx) => {
      const body = await req.json().catch(() => ({}));
      const parsed = V1PublicLinkCreateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Parametres de lien public invalides",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const origin = new URL(req.url).origin;
      const res = await ApiPublicLinkService.createLink({
        companyId: ctx.companyId,
        invoiceId: id,
        fiscalProfileId: ctx.fiscalProfileId,
        apiKeyId: ctx.apiKeyId,
        format: parsed.data.format,
        expiresInMinutes: parsed.data.expires_in_minutes,
        origin,
      });

      return apiV1Success(res, { status: 201, requestId: ctx.requestId });
    }
  );
}
