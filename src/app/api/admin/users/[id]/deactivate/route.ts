import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { DeactivateUserSchema } from "@/lib/admin/user-validators";
import { AdminAuditAction } from "@prisma/client";

/**
 * POST /api/admin/users/[id]/deactivate
 * Désactive un utilisateur et révoque ses sessions.
 * Interdit la désactivation du dernier administrateur/propriétaire actif de l'entreprise.
 * Permission requise : users:deactivate
 */
export const POST = withAdmin(
  "users:deactivate",
  async (req: NextRequest, { admin, params }) => {
    const id = params?.id;
    if (!id) return adminErrorResponse("Identifiant utilisateur manquant", 400);

    const body = await req.json().catch(() => null);
    const parsed = DeactivateUserSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        "Paramètres invalides : " + parsed.error.errors.map((e) => e.message).join(", "),
        400
      );
    }

    const { reason } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        company_id: true,
        is_active: true,
        session_version: true,
      },
    });

    if (!user) {
      return adminErrorResponse("Utilisateur introuvable", 404);
    }

    if (!user.is_active) {
      return adminErrorResponse("Cet utilisateur est déjà inactif", 409);
    }

    // Protection : vérifier si c'est le dernier propriétaire/administrateur actif de l'entreprise
    if (user.role === "owner" || user.role === "admin") {
      const activeAdminsCount = await prisma.user.count({
        where: {
          company_id: user.company_id,
          role: { in: ["owner", "admin"] },
          is_active: true,
          id: { not: id },
        },
      });

      if (activeAdminsCount === 0) {
        return adminErrorResponse(
          "Opération refusée : cet utilisateur est le seul administrateur/propriétaire actif de l'entreprise. Désignation préalable d'un nouvel administrateur obligatoire.",
          409
        );
      }
    }

    const previousState = {
      is_active: user.is_active,
      session_version: user.session_version,
    };

    const newState = {
      is_active: false,
      session_version: user.session_version + 1,
    };

    const updated = await runAdminMutation(
      admin.id,
      AdminAuditAction.USER_DEACTIVATE,
      "user",
      id,
      async (tx) => {
        return tx.user.update({
          where: { id },
          data: {
            is_active: false,
            session_version: { increment: 1 },
          },
          select: {
            id: true,
            name: true,
            email: true,
            is_active: true,
            session_version: true,
          },
        });
      },
      {
        previous_state: previousState,
        new_state: newState,
        reason,
        req,
      }
    );

    return adminSuccessResponse(
      updated,
      `L'utilisateur ${user.name} a été désactivé et déconnecté de force.`
    );
  }
);
