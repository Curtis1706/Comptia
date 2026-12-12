import { prisma } from "@/lib/prisma";
import { admin2faEnrollSchema } from "@/lib/admin/validators";
import { ok, fail } from "@/lib/admin/api-response";
import {
  verifyPre2faToken,
  getPre2faCookieName,
  signAdminToken,
  setAdminSessionCookie,
  clearPre2faCookie,
} from "@/lib/admin/auth";
import {
  generateTotpSecret,
  getTotpUri,
  encryptSecret,
  decryptSecret,
  verifyTotpToken,
  generateRecoveryCodes,
} from "@/lib/admin/totp";
import { writeAdminAudit } from "@/lib/admin/audit";
import { getClientIp } from "@/lib/rate-limit";
import qrcode from "qrcode";

/**
 * GET /api/admin/auth/2fa-enroll
 * Generates an OTP secret, QR Code and otpauth URL for the pending admin.
 */
export async function GET(req: Request) {
  const cookieHeader = req.headers.get("cookie") || "";
  const cookieName = getPre2faCookieName();
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${cookieName}=`));

  const pre2faToken = match ? match.substring(cookieName.length + 1) : null;
  if (!pre2faToken) {
    return fail("Session d'enrôlement expirée. Veuillez vous reconnecter.", 401);
  }

  const payload = await verifyPre2faToken(pre2faToken);
  if (!payload) {
    return fail("Session d'enrôlement invalide.", 401);
  }

  try {
    const admin = await prisma.adminUser.findUnique({
      where: { id: payload.adminId },
    });

    if (!admin || !admin.is_active) {
      return fail("Compte administrateur introuvable ou inactif.", 401);
    }

    if (admin.two_factor_enabled) {
      return fail("La double authentification est déjà active pour ce compte.", 400);
    }

    // Generate new secret
    const secret = generateTotpSecret();
    const encryptedSecret = encryptSecret(secret);

    // Persist pending secret in database
    await prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        two_factor_secret: encryptedSecret,
      },
    });

    const otpauthUri = getTotpUri(secret, admin.email, "Ceilow Super-Admin");
    const qrCodeDataUrl = await qrcode.toDataURL(otpauthUri, {
      margin: 1,
      width: 256,
      color: {
        dark: "#332E29",
        light: "#FFFFFF",
      },
    });

    return ok({
      secret,
      otpauthUri,
      qrCodeDataUrl,
    });
  } catch (err) {
    console.error("[Admin 2FA Enroll GET Error]", err);
    return fail("Erreur lors de la génération de la clé 2FA.", 500);
  }
}

/**
 * POST /api/admin/auth/2fa-enroll
 * Validates the initial 6-digit code, activates 2FA, generates recovery codes and logs in.
 */
export async function POST(req: Request) {
  const ip = getClientIp(req);
  const cookieHeader = req.headers.get("cookie") || "";
  const cookieName = getPre2faCookieName();
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${cookieName}=`));

  const pre2faToken = match ? match.substring(cookieName.length + 1) : null;
  if (!pre2faToken) {
    return fail("Session d'enrôlement expirée. Veuillez vous reconnecter.", 401);
  }

  const payload = await verifyPre2faToken(pre2faToken);
  if (!payload) {
    return fail("Session d'enrôlement invalide.", 401);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("Format de requête JSON invalide.", 400);
  }

  const parsed = admin2faEnrollSchema.safeParse(body);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Code à 6 chiffres invalide.", 400);
  }

  const { code } = parsed.data;

  try {
    const admin = await prisma.adminUser.findUnique({
      where: { id: payload.adminId },
    });

    if (!admin || !admin.is_active) {
      return fail("Compte administrateur introuvable ou inactif.", 401);
    }

    if (!admin.two_factor_secret) {
      return fail("Aucune clé 2FA en attente. Veuillez relancer l'enrôlement.", 400);
    }

    let secret: string;
    try {
      secret = decryptSecret(admin.two_factor_secret);
    } catch {
      return fail("Impossible de déchiffrer la clé de sécurité 2FA.", 500);
    }

    const verification = verifyTotpToken({
      secret,
      code,
    });

    if (!verification.valid) {
      return fail(
        "Code de validation incorrect. Assurez-vous que l'heure de votre appareil est synchronisée.",
        400
      );
    }

    // Generate 10 recovery codes
    const { plainCodes, hashedCodes } = await generateRecoveryCodes();

    await prisma.$transaction(async (tx) => {
      await tx.adminUser.update({
        where: { id: admin.id },
        data: {
          two_factor_enabled: true,
          two_factor_recovery_codes: hashedCodes,
          last_totp_step: verification.acceptedStep,
          failed_login_count: 0,
          locked_until: null,
          last_login_at: new Date(),
          last_login_ip: ip,
        },
      });

      await writeAdminAudit(tx, {
        adminId: admin.id,
        action: "ADMIN_2FA_ENABLED",
        targetType: "AdminUser",
        targetId: admin.id,
        reason: "Enrôlement 2FA initial et génération de 10 codes de secours",
        ip,
        userAgent: req.headers.get("user-agent"),
      });

      await writeAdminAudit(tx, {
        adminId: admin.id,
        action: "ADMIN_LOGIN",
        targetType: "AdminUser",
        targetId: admin.id,
        reason: "Connexion consécutive à l'activation 2FA",
        ip,
        userAgent: req.headers.get("user-agent"),
      });
    });

    const sessionToken = await signAdminToken({
      adminId: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
      sessionVersion: admin.session_version,
      twoFactorVerified: true,
    });

    const response = ok({
      user: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
      recoveryCodes: plainCodes,
    });

    setAdminSessionCookie(response, sessionToken);
    clearPre2faCookie(response);
    return response;
  } catch (err) {
    console.error("[Admin 2FA Enroll POST Error]", err);
    return fail("Erreur interne lors de la validation 2FA.", 500);
  }
}
