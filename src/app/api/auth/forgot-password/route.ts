import crypto from "node:crypto";
import { NextRequest, after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { successJson, errorResponse, zodErrorResponse, handlePrismaError } from "@/lib/api-response";
import { rateLimit, RATE_LIMITS, getClientIp } from "@/lib/rate-limit";
import { generatePrefixedToken, sha256Hex } from "@/lib/crypto";
import { sendPasswordResetEmail } from "@/lib/email";
import { logAction } from "@/lib/audit";
import { logger } from "@/lib/observability/logger";

const ForgotPasswordSchema = z.object({
  email: z
    .string({ required_error: "L'adresse email est obligatoire" })
    .trim()
    .email("Adresse email invalide"),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`forgot_pwd:${ip}`, RATE_LIMITS.auth);
  if (!rl.success) {
    return errorResponse("Trop de tentatives. Réessayez dans 15 minutes.", 429);
  }

  try {
    const body = await req.json();
    const parsed = ForgotPasswordSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const normalizedEmail = parsed.data.email.toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: "insensitive" },
        is_active: true,
        company: { is_sandbox_tenant: false, is_suspended: false },
      },
      select: {
        id: true,
        email: true,
        name: true,
        company_id: true,
      },
    });

    if (user) {
      const rawToken = generatePrefixedToken("clw_rst_", 24);
      const tokenHash = sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      const tokenId = crypto.randomUUID();

      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`
          UPDATE "PasswordResetToken"
          SET "used_at" = NOW()
          WHERE "user_id" = ${user.id} AND "used_at" IS NULL
        `;

        await tx.$executeRaw`
          INSERT INTO "PasswordResetToken" ("id", "user_id", "token_hash", "expires_at", "created_at")
          VALUES (${tokenId}, ${user.id}, ${tokenHash}, ${expiresAt}, NOW())
        `;
      });

      const appUrl = (
        process.env.NEXT_PUBLIC_APP_URL ||
        process.env.NEXTAUTH_URL ||
        "https://ceilow.com"
      ).replace(/\/+$/, "");
      const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

      const sendTask = async () => {
        const res = await sendPasswordResetEmail({
          to: user.email,
          name: user.name,
          resetUrl,
        });
        if (!res.ok) {
          logger.warn("auth.forgot_password_email_failed", {
            user_id: user.id,
            reason: res.error,
          });
        }
      };

      try {
        after(sendTask);
      } catch {
        void sendTask();
      }

      await logAction({
        company_id: user.company_id,
        user_id: user.id,
        action: "CREATE",
        resource: "PasswordResetToken",
        resource_id: tokenId,
        ip_address: ip,
      });
    }

    return successJson(
      { sent: true },
      "Si un compte actif correspond a cette adresse e-mail, un lien de reinitialisation vient d'etre envoye."
    );
  } catch (err) {
    return handlePrismaError(err);
  }
}
