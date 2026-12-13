import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { getApiUsageSummary } from "@/lib/services/api-usage.service";

/**
 * GET /api/v1/usage
 * Retourne le statut d'acces, l'echeance, le quota mensuel et le compteur Sandbox du jour.
 */
export async function GET(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: [], routeName: "/api/v1/usage" },
    async (ctx) => {
      const summary = await getApiUsageSummary({
        ownerCompanyId: ctx.ownerCompanyId,
        targetCompanyId: ctx.companyId,
        fiscalProfileId: ctx.fiscalProfileId,
        environment: ctx.environment,
      });

      return apiV1Success(summary, { requestId: ctx.requestId });
    }
  );
}
