import { prisma } from "@/lib/prisma";
import { admin2faVerifySchema } from "@/lib/admin/validators";
import { ok, fail } from "@/lib/admin/api-response";
import {
  verifyPre2faToken,
  getPre2faCookieName,
  signAdminToken,
  setAdminSessionCookie,
  clearPre2faCookie,
} from "@/lib/admin/auth";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import {
  decryptSecret,
  verifyTotpToken,
  verifyAndConsumeRecoveryCode,
} from "@/lib/admin/totp";
import { writeAdminAudit } from "@/lib/admin/audit";

const LOCKOUT_MINUTES = Number(process.env.ADMIN_LOCKOUT_MINUTES) || 15;

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rateLimitResult = rateLimit(`admin_2fa:${ip}`, {
    limit: 10,
    windowMs: 60 * 1000,
  });

  if (!rateLimitResult.success) {
    return fail("Trop de requêtes. Veuillez patienter une minute.", 429);
  }

  // 1. Check pre-2FA cookie
  const cookieHeader = req.headers.get("cookie") || "";
  const cookieName = getPre2faCookieName();
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${cookieName}=`));

  const pre2faToken = match ? match.substring(cookieName.length + 1) : null;
  if (!pre2faToken) {
    return fail("Session pré-authentification expirée. Veuillez vous reconnecter.", 401);
  }

  const pre2faPayload = await verifyPre2faToken(pre2faToken);
  if (!pre2faPayload) {
    return fail("Session pré-authentification invalide. Veuillez vous reconnecter.", 401);
  }

  // 2. Validate input
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("Format de requête JSON invalide.", 400);
  }

  const parsed = admin2faVerifySchema.safeParse(body);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Code de validation manquant.", 400);
  }

  const { code, recoveryCode } = parsed.data;

  try {
    const admin = await prisma.adminUser.findUnique({
      where: { id: pre2faPayload.adminId },
    });

    if (!admin || !admin.is_active) {
      return fail("Compte administrateur introuvable ou désactivé.", 401);
    }

    const now = new Date();
    if (admin.locked_until && admin.locked_until > now) {
      const minutesRemaining = Math.ceil(
        (admin.locked_until.getTime() - now.getTime()) / (60 * 1000)
      );
      return fail(
        `Compte verrouillé. Réessayez dans ${minutesRemaining} minute(s).`,
        423
      );
    }

    // 3. Handle standard TOTP Code
    if (code) {
      if (!admin.two_factor_secret || !admin.two_factor_enabled) {
        return fail("La double authentification n'est pas configurée pour ce compte.", 400);
      }

      let secret: string;
      try {
        secret = decryptSecret(admin.two_factor_secret);
      } catch {
        return fail("Impossible de déchiffrer la clé de sécurité 2FA.", 500);
      }

      const totpResult = verifyTotpToken({
        secret,
        code,
        lastAcceptedStep: admin.last_totp_step,
      });

      if (!totpResult.valid) {
        const nextFailCount = admin.failed_login_count + 1;
        let lockedUntil: Date | null = null;
        if (nextFailCount >= 5) {
          lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000);
        }

        await prisma.$transaction(async (tx) => {
          await tx.adminUser.update({
            where: { id: admin.id },
            data: {
              failed_login_count: nextFailCount,
              locked_until: lockedUntil,
            },
          });

          await writeAdminAudit(tx, {
            adminId: admin.id,
            action: nextFailCount >= 5 ? "ADMIN_LOCKED" : "ADMIN_LOGIN_FAILED",
            targetType: "AdminUser",
            targetId: admin.id,
            reason: nextFailCount >= 5
              ? "Verrouillage après 5 échecs 2FA"
              : totpResult.reason ?? "Code TOTP invalide",
            ip,
            userAgent: req.headers.get("user-agent"),
          });
        });

        if (nextFailCount >= 5) {
          return fail(
            `Compte verrouillé suite à 5 tentatives infructueuses. Réessayez dans ${LOCKOUT_MINUTES} minutes.`,
            423
          );
        }

        return fail(totpResult.reason ?? "Code TOTP invalide.", 400);
      }

      // Valid TOTP -> Issue Session
      await prisma.$transaction(async (tx) => {
        await tx.adminUser.update({
          where: { id: admin.id },
          data: {
            last_totp_step: totpResult.acceptedStep,
            failed_login_count: 0,
            locked_until: null,
            last_login_at: new Date(),
            last_login_ip: ip,
          },
        });

        await writeAdminAudit(tx, {
          adminId: admin.id,
          action: "ADMIN_LOGIN",
          targetType: "AdminUser",
          targetId: admin.id,
          reason: "Connexion réussie avec code TOTP",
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
      });

      setAdminSessionCookie(response, sessionToken);
      clearPre2faCookie(response);
      return response;
    }

    // 4. Handle Recovery Code
    if (recoveryCode) {
      const hashedCodes = Array.isArray(admin.two_factor_recovery_codes)
        ? (admin.two_factor_recovery_codes as string[])
        : [];

      if (hashedCodes.length === 0) {
        return fail("Aucun code de secours disponible pour ce compte.", 400);
      }

      const recoveryResult = await verifyAndConsumeRecoveryCode(
        recoveryCode,
        hashedCodes
      );

      if (!recoveryResult.valid) {
        const nextFailCount = admin.failed_login_count + 1;
        let lockedUntil: Date | null = null;
        if (nextFailCount >= 5) {
          lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000);
        }

        await prisma.$transaction(async (tx) => {
          await tx.adminUser.update({
            where: { id: admin.id },
            data: {
              failed_login_count: nextFailCount,
              locked_until: lockedUntil,
            },
          });

          await writeAdminAudit(tx, {
            adminId: admin.id,
            action: nextFailCount >= 5 ? "ADMIN_LOCKED" : "ADMIN_LOGIN_FAILED",
            targetType: "AdminUser",
            targetId: admin.id,
            reason: "Code de secours invalide",
            ip,
            userAgent: req.headers.get("user-agent"),
          });
        });

        return fail("Code de secours invalide.", 400);
      }

      // Valid recovery code -> Update remaining codes, issue session
      await prisma.$transaction(async (tx) => {
        await tx.adminUser.update({
          where: { id: admin.id },
          data: {
            two_factor_recovery_codes: recoveryResult.remainingHashes,
            failed_login_count: 0,
            locked_until: null,
            last_login_at: new Date(),
            last_login_ip: ip,
          },
        });

        await writeAdminAudit(tx, {
          adminId: admin.id,
          action: "ADMIN_RECOVERY_CODE_USED",
          targetType: "AdminUser",
          targetId: admin.id,
          reason: `Code de secours utilisé (${recoveryResult.remainingHashes.length} restants)`,
          ip,
          userAgent: req.headers.get("user-agent"),
        });

        await writeAdminAudit(tx, {
          adminId: admin.id,
          action: "ADMIN_LOGIN",
          targetType: "AdminUser",
          targetId: admin.id,
          reason: "Connexion réussie avec code de secours",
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
        warning: `Un code de secours a été consommé. Il vous reste ${recoveryResult.remainingHashes.length} code(s). Pensez à les renouveler.`,
      });

      setAdminSessionCookie(response, sessionToken);
      clearPre2faCookie(response);
      return response;
    }

    return fail("Code requis.", 400);
  } catch (err) {
    console.error("[Admin 2FA Verify Error]", err);
    return fail("Erreur interne lors de la vérification 2FA.", 500);
  }
}
