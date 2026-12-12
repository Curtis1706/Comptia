import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { ForceLogoutSchema } from "@/lib/admin/user-validators";
import { AdminAuditAction } from "@prisma/client";

/**
 * POST /api/admin/users/[id]/force-logout
 * Invalide immédiatement toutes les sessions actives d'un utilisateur
 * en incrémentant sa session_version.
 * Permission requise : users:force_logout
 */
export const POST = withAdmin(
  "users:force_logout",
  async (req: NextRequest, { admin, params }) => {
    const id = params?.id;
    if (!id) return adminErrorResponse("Identifiant utilisateur manquant", 400);

    const body = await req.json().catch(() => null);
    const parsed = ForceLogoutSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        "Paramètres invalides : " + parsed.error.errors.map((e) => e.message).join(", "),
        400
      );
    }

    const { reason } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, session_version: true },
    });

    if (!user) {
      return adminErrorResponse("Utilisateur introuvable", 404);
    }

    const previousVersion = user.session_version;
    const newVersion = previousVersion + 1;

    const updated = await runAdminMutation(
      admin.id,
      AdminAuditAction.USER_FORCE_LOGOUT,
      "user",
      id,
      async (tx) => {
        return tx.user.update({
          where: { id },
          data: {
            session_version: { increment: 1 },
          },
          select: {
            id: true,
            name: true,
            email: true,
            session_version: true,
          },
        });
      },
      {
        previous_state: { session_version: previousVersion },
        new_state: { session_version: newVersion },
        reason,
        req,
      }
    );

    return adminSuccessResponse(
      updated,
      `Toutes les sessions actives de ${user.name} ont été révoquées avec succès (version ${newVersion}).`
    );
  }
);
