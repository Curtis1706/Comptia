import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { successJson, errorResponse, zodErrorResponse, handlePrismaError } from "@/lib/api-response";
import { rateLimit, RATE_LIMITS, getClientIp } from "@/lib/rate-limit";
import { sha256Hex } from "@/lib/crypto";
import { logAction } from "@/lib/audit";

const ResetPasswordSchema = z.object({
  token: z.string({ required_error: "Jeton manquant" }).min(16, "Jeton invalide"),
  password: z
    .string({ required_error: "Le mot de passe est obligatoire" })
    .min(8, "Mot de passe : 8 caracteres minimum")
    .regex(/[A-Z]/, "Le mot de passe doit contenir au moins une majuscule")
    .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre"),
});

interface ResetTokenRow {
  id: string;
  user_id: string;
  expires_at: Date;
  used_at: Date | null;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`reset_pwd:${ip}`, RATE_LIMITS.auth);
  if (!rl.success) {
    return errorResponse("Trop de tentatives. Réessayez dans 15 minutes.", 429);
  }

  try {
    const body = await req.json();
    const parsed = ResetPasswordSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const tokenHash = sha256Hex(parsed.data.token.trim());
    const rows = await prisma.$queryRaw<ResetTokenRow[]>`
      SELECT "id", "user_id", "expires_at", "used_at"
      FROM "PasswordResetToken"
      WHERE "token_hash" = ${tokenHash}
      LIMIT 1
    `;

    const record = rows[0];
    if (!record || record.used_at !== null || new Date(record.expires_at).getTime() <= Date.now()) {
      return errorResponse(
        "Ce lien de reinitialisation est invalide ou expire. Faites une nouvelle demande.",
        400
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: record.user_id },
      select: { id: true, company_id: true, is_active: true },
    });

    if (!user || !user.is_active) {
      return errorResponse("Compte utilisateur introuvable ou inactif.", 404);
    }

    const hashedPassword = await bcrypt.hash(parsed.data.password, 12);

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        UPDATE "PasswordResetToken"
        SET "used_at" = NOW()
        WHERE "id" = ${record.id} AND "used_at" IS NULL
      `;

      await tx.$executeRaw`
        UPDATE "User"
        SET "password" = ${hashedPassword},
            "session_version" = "session_version" + 1,
            "updated_at" = NOW()
        WHERE "id" = ${user.id}
      `;
    });

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "UPDATE",
      resource: "PasswordReset",
      resource_id: user.id,
      ip_address: ip,
    });

    return successJson(
      { reset: true },
      "Mot de passe mis a jour avec succes. Vous pouvez maintenant vous connecter."
    );
  } catch (err) {
    return handlePrismaError(err);
  }
}
