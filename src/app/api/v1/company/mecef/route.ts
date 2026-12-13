import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { V1MecefConfigUpdateSchema } from "@/lib/validators/api-v1";
import { ApiFiscalProfileService } from "@/lib/services/api-fiscal-profile.service";

export const maxDuration = 60;

/**
 * PUT /api/v1/company/mecef
 * Enregistre et verifie le jeton e-MECeF DGI du profil fiscal cible (Production)
 * sans jamais retourner ni journaliser le secret en clair (FR-005).
 */
export async function PUT(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["company:mecef_write"], routeName: "/api/v1/company/mecef" },
    async (ctx) => {
      if (ctx.isSandbox) {
        return apiV1Success(
          {
            fiscal_profile_id: null,
            mode: "simulation",
            nim: "TS01000001",
            mecef_token_source: "dedicated",
            verified_at: new Date().toISOString(),
            notice:
              "En mode Test (Sandbox), aucun jeton DGI reel n'est requis ni enregistre : le simulateur Ceilow certifie automatiquement vos factures de test.",
          },
          { requestId: ctx.requestId }
        );
      }

      const body = await req.json().catch(() => null);
      const parsed = V1MecefConfigUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Parametres de configuration e-MECeF invalides",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const res = await ApiFiscalProfileService.upsertProfileTokenFromV1Api({
        ownerCompanyId: ctx.companyId,
        fiscalProfileId: ctx.fiscalProfileId,
        token: parsed.data.mecef_token,
        mode: parsed.data.mode,
        ifuOverride: parsed.data.ifu,
        apiKeyId: ctx.apiKeyId,
        partnerAppId: ctx.partnerAppId,
        requestId: ctx.requestId,
      });

      return apiV1Success(res, { requestId: ctx.requestId });
    }
  );
}
