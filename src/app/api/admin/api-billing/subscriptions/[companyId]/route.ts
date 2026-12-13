import { NextRequest } from "next/server";
import { withAdmin } from "@/lib/admin/guard";
import { adminErrorResponse, adminSuccessResponse } from "@/lib/admin/api-response";
import { AdminApiSubscriptionPatchSchema } from "@/lib/validators/api-access";
import { ApiBillingService } from "@/lib/services/api-billing.service";

export const PATCH = withAdmin<{ companyId: string }>(
  "system:write",
  async (req: NextRequest, { admin, params }) => {
    const body = await req.json().catch(() => null);
    const parsed = AdminApiSubscriptionPatchSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        parsed.error.issues[0]?.message || "Parametres de mise a jour invalides.",
        422
      );
    }

    const result = await ApiBillingService.updateSubscription({
      adminId: admin.id,
      req,
      companyId: params.companyId,
      payload: parsed.data,
    });

    return adminSuccessResponse(
      result,
      "Contrat API client mis a jour et journalise."
    );
  }
);
