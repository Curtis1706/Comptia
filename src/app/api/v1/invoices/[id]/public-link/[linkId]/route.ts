import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { ApiPublicLinkService } from "@/lib/services/api-public-link.service";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; linkId: string }> }
) {
  const { id, linkId } = await context.params;
  return withApiV1Handler(
    req,
    {
      requiredScopes: ["invoices:read"],
      routeName: "/api/v1/invoices/[id]/public-link/[linkId]",
    },
    async (ctx) => {
      const res = await ApiPublicLinkService.revokeLink({
        companyId: ctx.companyId,
        invoiceId: id,
        linkId,
        fiscalProfileId: ctx.fiscalProfileId,
      });
      return apiV1Success(res, { requestId: ctx.requestId });
    }
  );
}
