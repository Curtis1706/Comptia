import { prisma } from "@/lib/prisma";
import { adminLoginSchema } from "@/lib/admin/validators";
import { ok, fail } from "@/lib/admin/api-response";
import {
  signAdminToken,
  setAdminSessionCookie,
  clearPre2faCookie,
  // signPre2faToken,
  // setPre2faCookie,
} from "@/lib/admin/auth";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { writeAdminAudit } from "@/lib/admin/audit";
import bcrypt from "bcryptjs";

// Dummy hash for constant-time comparison to prevent user enumeration
const DUMMY_HASH = "$2b$10$abcdefghijklmnopqrstuvABCDEFGHIJKLMNOPQRSTUVWXYZ012";

const LOCKOUT_MINUTES = Number(process.env.ADMIN_LOCKOUT_MINUTES) || 15;

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rateLimitResult = rateLimit(`admin_login:${ip}`, {
    limit: 10,
    windowMs: 60 * 1000,
  });

  if (!rateLimitResult.success) {
    return fail("Trop de tentatives de connexion. Veuillez patienter une minute.", 429);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("Format de requête JSON invalide.", 400);
  }

  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Données de connexion invalides.", 400);
  }

  const { email, password } = parsed.data;

  try {
    const admin = await prisma.adminUser.findUnique({
      where: { email },
    });

    // Constant-time comparison even if admin does not exist
    const hashToCompare = admin ? admin.password : DUMMY_HASH;
    const isPasswordValid = await bcrypt.compare(password, hashToCompare);

    if (!admin) {
      return fail("Identifiants administrateur invalides.", 401);
    }

    // Check account lockout
    const now = new Date();
    if (admin.locked_until && admin.locked_until > now) {
      const minutesRemaining = Math.ceil(
        (admin.locked_until.getTime() - now.getTime()) / (60 * 1000)
      );
      return fail(
        `Compte temporairement verrouillé pour des raisons de sécurité. Réessayez dans ${minutesRemaining} minute(s).`,
        423
      );
    }

    if (!admin.is_active) {
      return fail("Identifiants administrateur invalides.", 401);
    }

    if (!isPasswordValid) {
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
          reason: nextFailCount >= 5 ? "Verrouillage après 5 échecs de mot de passe" : "Échec de mot de passe",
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

      return fail("Identifiants administrateur invalides.", 401);
    }

    // Password is valid -> reset fail count & issue direct admin session (2FA temporairement commentée)
    await prisma.$transaction(async (tx) => {
      await tx.adminUser.update({
        where: { id: admin.id },
        data: {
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
        reason: "Connexion administrateur (2FA temporairement désactivée)",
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
      next: "dashboard",
    });

    setAdminSessionCookie(response, sessionToken);
    clearPre2faCookie(response);

    /*
    // [2FA TEMPORAIREMENT EN COMMENTAIRE]
    await prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        failed_login_count: 0,
        locked_until: null,
      },
    });

    const pre2faToken = await signPre2faToken({
      adminId: admin.id,
      email: admin.email,
    });

    const nextStep = admin.two_factor_enabled ? "2fa-verify" : "2fa-enroll";

    const response = ok({
      next: nextStep,
    });

    setPre2faCookie(response, pre2faToken);
    */

    return response;
  } catch (err) {
    console.error("[Admin Login Error]", err);
    return fail("Erreur interne lors de la tentative de connexion.", 500);
  }
}
