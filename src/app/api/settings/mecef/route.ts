import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, errorResponse, zodErrorResponse, handleServiceError } from "@/lib/api-response";
import { SettingsMecefUpdateSchema } from "@/lib/validators/api-v1";
import { encryptSecret, maskLast4 } from "@/lib/crypto";
import { verifyDgiTokenAgainstIfu, buildMecefRemediationSteps } from "@/lib/mecef";
import { logAction } from "@/lib/audit";
import { logger } from "@/lib/observability/logger";

export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const company = await prisma.company.findUnique({
      where: { id: user.company_id },
      select: {
        id: true,
        ifu: true,
        mecef_token_encrypted: true,
        mecef_token_last4: true,
        mecef_nim_configured: true,
        mecef_verified_at: true,
        mecef_mode_override: true,
      },
    });

    if (!company) {
      return errorResponse("Entreprise introuvable", 404);
    }

    return successJson({
      configured: Boolean(company.mecef_token_encrypted),
      last4: company.mecef_token_last4 || null,
      nim: company.mecef_nim_configured || null,
      verified_at: company.mecef_verified_at || null,
      mode_override: company.mecef_mode_override || "production",
      ifu: company.ifu,
      ifu_valid: /^\d{13}$/.test(company.ifu || ""),
    });
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function PUT(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const body = await req.json();
    const parsed = SettingsMecefUpdateSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const [dbUser, company] = await Promise.all([
      prisma.user.findUnique({
        where: { id: user.id },
        select: { password: true },
      }),
      prisma.company.findUnique({
        where: { id: user.company_id },
        select: { id: true, ifu: true, mecef_nim_configured: true },
      }),
    ]);
    if (!dbUser || !company) {
      return errorResponse("Entreprise ou utilisateur introuvable", 404);
    }

    const pwdOk = await bcrypt.compare(parsed.data.current_password, dbUser.password);
    if (!pwdOk) {
      return errorResponse("Mot de passe actuel incorrect", 403);
    }

    const cleanIfu = String(company.ifu || "").trim().replace(/\s+/g, "");
    if (!/^\d{13}$/.test(cleanIfu)) {
      return NextResponse.json(
        {
          success: false,
          data: null,
          error:
            "Renseignez d'abord un IFU valide a 13 chiffres dans Parametres > Entreprise avant de configurer votre jeton e-MECeF.",
          code: "VALIDATION_ERROR",
          details: {
            remediation_steps: buildMecefRemediationSteps("MECEF_IFU_MISMATCH", {
              expectedIfu: cleanIfu || "13 chiffres",
              mode: parsed.data.mode,
            }),
          },
        },
        { status: 422 }
      );
    }

    let verified: { ifu: string; nim: string | null; status: any; mode: "sandbox" | "production" };
    try {
      verified = await verifyDgiTokenAgainstIfu({
        token: parsed.data.token,
        mode: parsed.data.mode,
        expectedIfu: cleanIfu,
        companyId: user.company_id,
      });
    } catch (verifyErr: any) {
      const status = Number(verifyErr?.httpStatus || 422);
      return NextResponse.json(
        {
          success: false,
          data: null,
          error:
            verifyErr?.message ||
            "Impossible de valider ce jeton e-MECeF aupres de la DGI.",
          code: verifyErr?.code || "MECEF_TOKEN_INVALID",
          details: verifyErr?.details || null,
        },
        { status }
      );
    }

    const encrypted = encryptSecret(parsed.data.token.trim(), user.company_id, "mecef");
    const last4 = maskLast4(parsed.data.token.trim());
    const verifiedAt = new Date();

    const updated = await prisma.company.update({
      where: { id: user.company_id },
      data: {
        mecef_token_encrypted: encrypted,
        mecef_token_last4: last4,
        mecef_mode_override: parsed.data.mode,
        ...(verified.nim ? { mecef_nim_configured: verified.nim } : {}),
        mecef_verified_at: verifiedAt,
      },
      select: {
        id: true,
        mecef_token_last4: true,
        mecef_nim_configured: true,
        mecef_verified_at: true,
        mecef_mode_override: true,
      },
    });

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "UPDATE",
      resource: "MecefSettings",
      resource_id: user.company_id,
      new_data: {
        mode: updated.mecef_mode_override,
        last4: updated.mecef_token_last4,
        nim: updated.mecef_nim_configured,
      },
    });

    logger.info("settings.mecef_token_updated", {
      company_id: user.company_id,
      user_id: user.id,
      mode: updated.mecef_mode_override,
      nim: updated.mecef_nim_configured,
    });

    return successJson(
      {
        configured: true,
        last4: updated.mecef_token_last4,
        nim: updated.mecef_nim_configured,
        verified_at: updated.mecef_verified_at,
        mode_override: updated.mecef_mode_override,
      },
      "Jeton e-MECeF verifie aupres de la DGI, chiffre et enregistre avec succes"
    );
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function DELETE(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    await prisma.company.update({
      where: { id: user.company_id },
      data: {
        mecef_token_encrypted: null,
        mecef_token_last4: null,
        mecef_verified_at: null,
      },
    });

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "DELETE",
      resource: "MecefSettings",
      resource_id: user.company_id,
    });

    return successJson(null, "Jeton e-MECeF supprime");
  } catch (err) {
    return handleServiceError(err);
  }
}
