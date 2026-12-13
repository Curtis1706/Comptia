import { NextRequest } from "next/server";
import { withAdmin } from "@/lib/admin/guard";
import { adminErrorResponse, adminSuccessResponse } from "@/lib/admin/api-response";
import { AdminApiPaymentDecisionSchema } from "@/lib/validators/api-access";
import { ApiBillingService } from "@/lib/services/api-billing.service";

export const POST = withAdmin<{ id: string }>(
  "system:write",
  async (req: NextRequest, { admin, params }) => {
    const body = await req.json().catch(() => null);
    const parsed = AdminApiPaymentDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        parsed.error.issues[0]?.message || "Parametres de validation paiement invalides.",
        422
      );
    }

    const result = await ApiBillingService.decidePaymentProof({
      adminId: admin.id,
      req,
      proofId: params.id,
      decision: parsed.data,
    });

    return adminSuccessResponse(
      result,
      parsed.data.action === "approve"
        ? "Paiement valide : abonnement API prolonge et relances desactivees."
        : "Justificatif refuse et client notifie."
    );
  }
);
