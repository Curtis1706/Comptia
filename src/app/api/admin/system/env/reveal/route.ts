import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { runAdminMutation } from "@/lib/admin/audit";
import { AdminAuditAction } from "@prisma/client";
import { ENV_WHITELIST } from "../route";
import { verifyTotpToken, decryptSecret } from "@/lib/admin/totp";

const revealSchema = z.object({
  key: z.string().min(1, "La clé de variable est requise"),
  totp: z.string().length(6, "Le code TOTP doit comporter 6 chiffres"),
});

export const POST = withAdmin(
  "system:read",
  async (req: NextRequest, { admin }: { admin: any }) => {
    try {
      if (admin.role !== "super_admin") {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "Seul un super administrateur peut révéler une variable d'environnement",
          },
          { status: 403 }
        );
      }

      const body = await req.json();
      const parsed = revealSchema.safeParse(body);

      if (!parsed.success) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: parsed.error.issues[0]?.message || "Données invalides",
          },
          { status: 400 }
        );
      }

      const { key, totp } = parsed.data;

      // 1. Vérification de la liste blanche stricte
      const isWhitelisted = (ENV_WHITELIST as readonly string[]).includes(key);
      if (!isWhitelisted) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: `La variable "${key}" ne figure pas dans la liste blanche autorisée`,
          },
          { status: 403 }
        );
      }

      // 2. Vérification du 2FA TOTP de l'administrateur avec protection anti-rejeu
      if (!admin.two_factor_secret) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "Votre compte administrateur ne dispose pas d'un 2FA actif",
          },
          { status: 400 }
        );
      }

      let plainSecret: string;
      try {
        plainSecret = decryptSecret(admin.two_factor_secret);
      } catch {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "Erreur lors du déchiffrement du secret 2FA",
          },
          { status: 500 }
        );
      }

      const totpCheck = verifyTotpToken({
        secret: plainSecret,
        code: totp,
        lastAcceptedStep: admin.last_totp_step,
      });

      if (!totpCheck.valid || totpCheck.acceptedStep === undefined) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: totpCheck.reason || "Code TOTP invalide ou déjà utilisé",
          },
          { status: 401 }
        );
      }

      // 3. Mise à jour de last_totp_step pour interdire le rejeu du code TOTP
      await prisma.adminUser.update({
        where: { id: admin.id },
        data: { last_totp_step: totpCheck.acceptedStep },
      });

      // 4. Audit immuable SANS écrire la valeur de la variable dans les logs
      await runAdminMutation({
        adminId: admin.id,
        action: AdminAuditAction.ENV_REVEAL,
        targetType: "EnvVariable",
        targetId: key,
        reason: `Révélation sécurisée de la variable d'infrastructure ${key} avec vérification TOTP`,
        req,
        mutation: async () => {
          return {
            result: { revealed: true, key },
            targetId: key,
            previousState: null,
            newState: { key, timestamp: new Date().toISOString() },
          };
        },
      });

      // 5. Renvoyer la valeur avec no-store
      const value = process.env[key] || "";

      const response = NextResponse.json({
        success: true,
        data: {
          key,
          value,
        },
        error: null,
      });

      response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
      response.headers.set("Pragma", "no-cache");

      return response;
    } catch (err: any) {
      return NextResponse.json(
        { success: false, data: null, error: err.message || "Erreur interne" },
        { status: 500 }
      );
    }
  }
);
