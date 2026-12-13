import { NextRequest } from "next/server";
import { withAdmin } from "@/lib/admin/guard";
import { adminErrorResponse, adminSuccessResponse } from "@/lib/admin/api-response";
import { AdminApiRequestDecisionSchema } from "@/lib/validators/api-access";
import { ApiBillingService } from "@/lib/services/api-billing.service";

export const POST = withAdmin<{ id: string }>(
  "system:write",
  async (req: NextRequest, { admin, params }) => {
    const body = await req.json().catch(() => null);
    const parsed = AdminApiRequestDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        parsed.error.issues[0]?.message || "Parametres de decision invalides.",
        422
      );
    }

    const result = await ApiBillingService.decideAccessRequest({
      adminId: admin.id,
      req,
      requestId: params.id,
      decision: parsed.data,
    });

    return adminSuccessResponse(
      result,
      parsed.data.action === "approve"
        ? "Acces API Production approuve et client notifie."
        : "Demande d'acces Production refusee."
    );
  }
);
