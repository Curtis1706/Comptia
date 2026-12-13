import { NextRequest } from "next/server";
import { withAdmin } from "@/lib/admin/guard";
import { adminErrorResponse, adminSuccessResponse } from "@/lib/admin/api-response";
import { AdminApiPaymentConfigSchema } from "@/lib/validators/api-access";
import { ApiBillingService } from "@/lib/services/api-billing.service";

export const PUT = withAdmin(
  "system:write",
  async (req: NextRequest, { admin }) => {
    const body = await req.json().catch(() => null);
    const parsed = AdminApiPaymentConfigSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        parsed.error.issues[0]?.message || "Coordonnees de paiement invalides.",
        422
      );
    }

    const updated = await ApiBillingService.updatePaymentConfig({
      adminId: admin.id,
      req,
      input: parsed.data,
    });

    return adminSuccessResponse(
      updated,
      "Coordonnees de paiement API mises a jour."
    );
  }
);
