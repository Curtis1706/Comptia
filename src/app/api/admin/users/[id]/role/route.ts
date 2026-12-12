import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { ChangeUserRoleSchema } from "@/lib/admin/user-validators";
import { AdminAuditAction, UserRole } from "@prisma/client";

/**
 * PATCH /api/admin/users/[id]/role
 * Modifie le rôle RBAC d'un utilisateur au sein de son entreprise.
 * Réservé exclusivement au rôle super_admin.
 * Interdit de retirer le dernier propriétaire (owner) actif de l'entreprise.
 * Permission requise : users:role_change
 */
export const PATCH = withAdmin(
  "users:role_change",
  async (req: NextRequest, { admin, params }) => {
    // Vérification du rôle super_admin stricte
    if (admin.role !== "super_admin") {
      return adminErrorResponse(
        "Seul un super-administrateur peut modifier le rôle d'un utilisateur.",
        403
      );
    }

    const id = params?.id;
    if (!id) return adminErrorResponse("Identifiant utilisateur manquant", 400);

    const body = await req.json().catch(() => null);
    const parsed = ChangeUserRoleSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        "Paramètres invalides : " + parsed.error.errors.map((e) => e.message).join(", "),
        400
      );
    }

    const { role: newRole, reason } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        company_id: true,
        is_active: true,
      },
    });

    if (!user) {
      return adminErrorResponse("Utilisateur introuvable", 404);
    }

    if (user.role === newRole) {
      return adminErrorResponse("Le rôle demandé est déjà assigné à cet utilisateur", 409);
    }

    // Protection : si l'utilisateur est actuellement 'owner' et qu'on lui retire ce rôle,
    // vérifier qu'il reste au moins un autre 'owner' actif dans la même entreprise
    if (user.role === "owner" && newRole !== "owner") {
      const otherOwnersCount = await prisma.user.count({
        where: {
          company_id: user.company_id,
          role: "owner",
          is_active: true,
          id: { not: id },
        },
      });

      if (otherOwnersCount === 0) {
        return adminErrorResponse(
          "Opération impossible : cet utilisateur est le seul propriétaire actif de l'entreprise. Un autre propriétaire doit être désigné avant ce changement.",
          409
        );
      }
    }

    const previousRole = user.role;

    const updated = await runAdminMutation(
      admin.id,
      AdminAuditAction.USER_ROLE_CHANGE,
      "user",
      id,
      async (tx) => {
        return tx.user.update({
          where: { id },
          data: {
            role: newRole as UserRole,
          },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        });
      },
      {
        previous_state: { role: previousRole },
        new_state: { role: newRole },
        reason,
        req,
      }
    );

    return adminSuccessResponse(
      updated,
      `Le rôle de ${user.name} a été changé de "${previousRole}" vers "${newRole}".`
    );
  }
);
