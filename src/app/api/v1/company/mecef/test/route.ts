import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { MecefStateMachineService } from "@/lib/services/mecef-state-machine.service";
import { ApiFiscalProfileService } from "@/lib/services/api-fiscal-profile.service";

export const maxDuration = 60;

export async function POST(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["company:mecef_test"], routeName: "/api/v1/company/mecef/test" },
    async (ctx) => {
      if (!ctx.isSandbox && ctx.fiscalProfileId) {
        const res = await ApiFiscalProfileService.testSavedProfileConnection({
          ownerCompanyId: ctx.companyId,
          profileId: ctx.fiscalProfileId,
        });
        return apiV1Success(
          {
            ...res,
            is_sandbox: false,
          },
          { requestId: ctx.requestId }
        );
      }

      const result = await MecefStateMachineService.testCompanyConnection(
        ctx.companyId,
        { requireCompanyToken: !ctx.isSandbox }
      );

      return apiV1Success(
        {
          connected: true,
          fiscal_profile_id: ctx.fiscalProfileId,
          mode: result.mode,
          nim: result.nim,
          verified_at: result.verified_at,
          is_sandbox: ctx.isSandbox,
          dgi_status: result.status,
        },
        { requestId: ctx.requestId }
      );
    }
  );
}
