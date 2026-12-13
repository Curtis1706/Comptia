import { prisma } from "@/lib/prisma";
import { withApiV1Handler, ApiV1DomainError } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";

export async function GET(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["company:read"], routeName: "/api/v1/company" },
    async (ctx) => {
      if (ctx.fiscalProfileId && !ctx.isSandbox) {
        const profile = await prisma.apiFiscalProfile.findFirst({
          where: {
            id: ctx.fiscalProfileId,
            owner_company_id: ctx.companyId,
          },
        });
        if (!profile) {
          throw new ApiV1DomainError("Profil fiscal introuvable", "RESOURCE_NOT_FOUND", 404);
        }
        return apiV1Success(
          {
            id: profile.id,
            fiscal_profile_id: profile.id,
            profile_type: profile.profile_type,
            name: profile.name,
            branch_name: profile.branch_name,
            ifu: profile.ifu,
            rccm: profile.rccm,
            tax_regime: profile.tax_regime,
            currency: "XOF",
            is_sandbox: false,
            mecef_configured: Boolean(profile.mecef_verified_at),
            mecef_token_source: profile.mecef_token_source,
            mecef_nim: profile.mecef_nim ?? null,
            mecef_verified_at: profile.mecef_verified_at ?? null,
          },
          { requestId: ctx.requestId }
        );
      }

      const company = await prisma.company.findUnique({
        where: { id: ctx.companyId },
        select: {
          id: true,
          name: true,
          ifu: true,
          rccm: true,
          type: true,
          tax_regime: true,
          sector: true,
          currency: true,
          is_sandbox_tenant: true,
          mecef_token_encrypted: true,
          mecef_nim_configured: true,
          mecef_verified_at: true,
          parent_company: {
            select: {
              mecef_token_encrypted: true,
              mecef_nim_configured: true,
              mecef_verified_at: true,
            },
          },
        },
      });

      if (!company) {
        throw new ApiV1DomainError("Entreprise introuvable", "RESOURCE_NOT_FOUND", 404);
      }

      const mecefConfigured = company.is_sandbox_tenant
        ? true
        : Boolean(company.mecef_token_encrypted);

      return apiV1Success(
        {
          id: company.id,
          name: company.name,
          ifu: company.ifu,
          rccm: company.rccm,
          type: company.type,
          tax_regime: company.tax_regime,
          sector: company.sector,
          currency: company.currency || "XOF",
          is_sandbox: company.is_sandbox_tenant,
          mecef_configured: mecefConfigured,
          mecef_nim: company.mecef_nim_configured ?? company.parent_company?.mecef_nim_configured ?? null,
          mecef_verified_at: company.mecef_verified_at ?? company.parent_company?.mecef_verified_at ?? null,
        },
        { requestId: ctx.requestId }
      );
    }
  );
}
