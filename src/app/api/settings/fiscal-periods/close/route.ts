import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, zodErrorResponse, handleServiceError } from "@/lib/api-response";
import { SettingsFiscalPeriodCreateSchema } from "@/lib/validators/api-v1";
import { AccountingService } from "@/lib/services/accounting.service";

export async function POST(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const body = await req.json();
    const parsed = SettingsFiscalPeriodCreateSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const period = await AccountingService.closeFiscalPeriod(
      {
        companyId: user.company_id,
        actorType: "user",
        userId: user.id,
      },
      parsed.data.year,
      parsed.data.month
    );

    return successJson(period, "Periode fiscale cloturee avec succes");
  } catch (err) {
    return handleServiceError(err);
  }
}
