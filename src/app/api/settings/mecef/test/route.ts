import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, handleServiceError } from "@/lib/api-response";
import { MecefStateMachineService } from "@/lib/services/mecef-state-machine.service";
import { logAction } from "@/lib/audit";

export const maxDuration = 60;

export async function POST(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const result = await MecefStateMachineService.testCompanyConnection(user.company_id, {
      requireCompanyToken: false,
    });

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "VALIDATE",
      resource: "MecefConnection",
      resource_id: user.company_id,
      new_data: {
        nim: result.nim,
        mode: result.mode,
        verified_at: result.verified_at,
      },
    });

    return successJson(result, "Connexion a la DGI e-MECeF verifiee avec succes");
  } catch (err) {
    return handleServiceError(err);
  }
}
