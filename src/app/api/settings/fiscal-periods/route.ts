import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, handleServiceError } from "@/lib/api-response";
import { AccountingService } from "@/lib/services/accounting.service";

export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const periods = await AccountingService.listFiscalPeriods(user.company_id);
    return successJson(periods);
  } catch (err) {
    return handleServiceError(err);
  }
}
