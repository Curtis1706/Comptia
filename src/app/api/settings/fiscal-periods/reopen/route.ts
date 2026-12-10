import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, errorResponse, zodErrorResponse, handleServiceError } from "@/lib/api-response";
import {
  SettingsFiscalPeriodCreateSchema,
  SettingsFiscalPeriodReopenSchema,
} from "@/lib/validators/api-v1";
import { AccountingService } from "@/lib/services/accounting.service";
import { z } from "zod";

const ReopenBodySchema = SettingsFiscalPeriodCreateSchema.merge(
  SettingsFiscalPeriodReopenSchema
);

export async function POST(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const body = await req.json();
    const parsed = ReopenBodySchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const period = await prisma.fiscalPeriod.findUnique({
      where: {
        company_id_year_month: {
          company_id: user.company_id,
          year: parsed.data.year,
          month: parsed.data.month,
        },
      },
    });

    if (!period) {
      return errorResponse("Periode fiscale introuvable", 404);
    }

    const updated = await AccountingService.reopenFiscalPeriod(
      {
        companyId: user.company_id,
        actorType: "user",
        userId: user.id,
      },
      period.id,
      parsed.data.reason
    );

    return successJson(updated, "Periode fiscale reouverte avec motif trace en audit");
  } catch (err) {
    return handleServiceError(err);
  }
}
