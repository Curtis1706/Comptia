import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, handleServiceError } from "@/lib/api-response";
import { resetSandboxCompany } from "@/lib/services/sandbox-provisioner.service";
import { logAction } from "@/lib/audit";

export async function POST(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const summary = await resetSandboxCompany(user.company_id);

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "DELETE",
      resource: "SandboxTenant",
      resource_id: summary.sandbox_company_id,
      new_data: summary,
    });

    return successJson(
      summary,
      "Environnement Sandbox reinitialise avec succes (donnees de Production intactes)"
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
