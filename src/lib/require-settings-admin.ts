import { getCurrentUser, requireRole, type AuthenticatedUser } from "@/lib/auth-guard";
import { errorResponse } from "@/lib/api-response";
import { NextResponse } from "next/server";

export type SettingsAdminCheckResult =
  | { ok: true; user: AuthenticatedUser; response?: undefined }
  | { ok: false; response: NextResponse; user?: undefined };

/**
 * Verifie que l'utilisateur connecte appartient strictement au role 'owner' ou 'admin'.
 * Conforme a la Clarification Q3 (parametres API, DGI e-MECeF, Webhooks, Sandbox, Partenaires, Cloture).
 */
export async function requireSettingsOwnerOrAdmin(
  req: Request
): Promise<SettingsAdminCheckResult> {
  const user = await getCurrentUser(req);
  if (!user) {
    return {
      ok: false,
      response: errorResponse("Session invalide ou compte suspendu", 401),
    };
  }

  const roleError = requireRole(user, ["owner", "admin"]);
  if (roleError) {
    return {
      ok: false,
      response: errorResponse(
        "Acces refuse : seuls les roles Dirigeant (owner) et Administrateur (admin) peuvent gerer ces parametres.",
        403
      ),
    };
  }

  return { ok: true, user };
}
