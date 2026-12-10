import { withApiV1Handler, ApiV1DomainError } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { V1PartnerCompanyCreateSchema } from "@/lib/validators/api-v1";
import { PartnerOAuthService } from "@/lib/services/partner-oauth.service";

export async function POST(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: [], routeName: "/api/v1/partner/companies" },
    async (ctx) => {
      if (ctx.actorType !== "partner" || !ctx.partnerAppId) {
        throw new ApiV1DomainError(
          "Cet endpoint est reserve aux applications partenaires OAuth 2.0",
          "INSUFFICIENT_SCOPE",
          403
        );
      }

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

      const parsed = V1PartnerCompanyCreateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Donnees entreprise partenaire invalides",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const result = await PartnerOAuthService.provisionPartnerCompany({
        partnerAppId: ctx.partnerAppId,
        name: parsed.data.name,
        ifu: parsed.data.ifu,
        rccm: parsed.data.rccm,
        email: parsed.data.email,
        taxRegime: parsed.data.tax_regime,
        environment: parsed.data.environment,
        scopes: parsed.data.scopes,
      });

      return apiV1Success(result, { status: 201, requestId: ctx.requestId });
    }
  );
}
