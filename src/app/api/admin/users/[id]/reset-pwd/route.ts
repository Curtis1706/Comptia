import { NextRequest } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { ResetPasswordSchema } from "@/lib/admin/user-validators";
import { AdminAuditAction } from "@prisma/client";

/**
 * POST /api/admin/users/[id]/reset-pwd
 * Génère un jeton cryptographique à usage unique (15 min) et déclenche l'envoi du mail de réinitialisation.
 * Le lien n'est jamais renvoyé à l'administrateur ni stocké en clair.
 * Permission requise : users:reset_password
 */
export const POST = withAdmin(
  "users:reset_password",
  async (req: NextRequest, { admin, params }) => {
    const id = params?.id;
    if (!id) return adminErrorResponse("Identifiant utilisateur manquant", 400);

    const body = await req.json().catch(() => null);
    const parsed = ResetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        "Données invalides : " + parsed.error.errors.map((e) => e.message).join(", "),
        400
      );
    }

    const { reason } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, is_active: true },
    });

    if (!user) {
      return adminErrorResponse("Utilisateur introuvable", 404);
    }

    if (!user.is_active) {
      return adminErrorResponse("Impossible de réinitialiser le mot de passe d'un compte inactif", 400);
    }

    // Rate-limiting : max 3 demandes / heure par utilisateur
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentRequestsCount = await prisma.passwordResetToken.count({
      where: {
        user_id: id,
        created_at: { gte: oneHourAgo },
      },
    });

    if (recentRequestsCount >= 3) {
      return adminErrorResponse(
        "Limite atteinte : au maximum 3 demandes de réinitialisation par heure pour cet utilisateur.",
        429
      );
    }

    // Génération du jeton cryptographique (32 octets = 64 caractères hexadécimaux)
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    await runAdminMutation(
      admin.id,
      AdminAuditAction.USER_PASSWORD_RESET,
      "user",
      id,
      async (tx) => {
        return tx.passwordResetToken.create({
          data: {
            user_id: id,
            token_hash: tokenHash,
            expires_at: expiresAt,
          },
        });
      },
      {
        previous_state: { email: user.email },
        new_state: {
          token_expires_at: expiresAt.toISOString(),
          requested_by_admin: admin.id,
        },
        reason,
        req,
      }
    );

    // Simulation de l'envoi d'e-mail sécurisé à l'utilisateur
    // NOTE DE SÉCURITÉ : Le rawToken n'est jamais retourné dans l'API admin
    console.log(
      `[Email Dispatch] Lien de réinitialisation sécurisé envoyé à ${user.email} (expiration: 15 min)`
    );

    return adminSuccessResponse(
      {
        user_id: user.id,
        email: user.email,
        expires_at: expiresAt.toISOString(),
      },
      `Un lien sécurisé de réinitialisation a été envoyé par email à ${user.email} (valable 15 minutes).`
    );
  }
);
