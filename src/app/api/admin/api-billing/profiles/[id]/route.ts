import { NextRequest } from "next/server";
import { withAdmin } from "@/lib/admin/guard";
import { adminErrorResponse, adminSuccessResponse } from "@/lib/admin/api-response";
import { AdminApiProfileActionSchema } from "@/lib/validators/api-profiles";
import { ApiBillingService } from "@/lib/services/api-billing.service";

/**
 * PATCH /api/admin/api-billing/profiles/[id]
 * Super-Admin : tarification dediee ou revocation/reactivation isolee d'un etablissement ou d'une filiale.
 */
export const PATCH = withAdmin<{ id: string }>(
  "system:write",
  async (req: NextRequest, { admin, params }) => {
    const body = await req.json().catch(() => null);
    const parsed = AdminApiProfileActionSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        parsed.error.issues[0]?.message || "Parametres invalides",
        422
      );
    }

    const res = await ApiBillingService.manageFiscalProfile({
      adminId: admin.id,
      req,
      profileId: params.id,
      input: parsed.data,
    });

    const msg =
      parsed.data.action === "revoke"
        ? "Profil ou filiale revoque(e) de maniere isolee."
        : parsed.data.action === "reactivate"
        ? "Profil ou filiale reactive(e)."
        : "Tarifs du profil API mis a jour.";

    return adminSuccessResponse(res, msg);
  }
);
