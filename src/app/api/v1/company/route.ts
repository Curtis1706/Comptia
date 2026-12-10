import { prisma } from "@/lib/prisma";
import { withApiV1Handler, ApiV1DomainError } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";

export async function GET(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["company:read"], routeName: "/api/v1/company" },
    async (ctx) => {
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
