import { AdminUser, AdminRole } from "@prisma/client";
import { AdminPermission, hasPermission } from "./permissions";
import { verifyAdminToken, getAdminCookieName } from "./auth";
import { prisma } from "@/lib/prisma";
import { fail } from "./api-response";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getClientIp } from "@/lib/rate-limit";

export class AdminHttpError extends Error {
  public status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    Object.setPrototypeOf(this, AdminHttpError.prototype);
  }
}

export interface AdminAuthContext {
  admin: AdminUser;
  ip: string | null;
  userAgent: string | null;
}

export interface AdminRouteContext<TParams = Record<string, string>>
  extends AdminAuthContext {
  params: TParams;
}

/**
 * Server guard checking admin session in DB and role-based permissions.
 */
export async function requireAdminPermission(
  permission: AdminPermission,
  req?: Request
): Promise<AdminAuthContext> {
  let tokenStr: string | undefined;

  // 1. Try from Request headers/cookies if provided
  if (req) {
    const cookieHeader = req.headers.get("cookie") || "";
    const cookieName = getAdminCookieName();
    const match = cookieHeader
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${cookieName}=`));

    if (match) {
      tokenStr = match.substring(cookieName.length + 1);
    }

    if (!tokenStr) {
      const authHeader = req.headers.get("authorization");
      if (authHeader && authHeader.startsWith("Bearer ")) {
        tokenStr = authHeader.substring(7);
      }
    }
  }

  // 2. Fallback to Next.js cookies()
  if (!tokenStr) {
    try {
      const cookieStore = await cookies();
      tokenStr = cookieStore.get(getAdminCookieName())?.value;
    } catch {
      // Ignore if called outside of request context
    }
  }

  if (!tokenStr) {
    throw new AdminHttpError(401, "Session administrateur absente ou invalide.");
  }

  const payload = await verifyAdminToken(tokenStr);
  if (!payload) {
    throw new AdminHttpError(401, "Jeton administrateur expiré ou invalide.");
  }

  if (payload.twoFactorVerified !== true) {
    throw new AdminHttpError(403, "Validation 2FA requise.");
  }

  // 3. Reload AdminUser from database to guarantee real-time revocation
  const admin = await prisma.adminUser.findUnique({
    where: { id: payload.adminId },
  });

  if (!admin) {
    throw new AdminHttpError(401, "Compte administrateur introuvable.");
  }

  if (!admin.is_active) {
    throw new AdminHttpError(403, "Ce compte administrateur a été désactivé.");
  }

  if (admin.session_version !== payload.sessionVersion) {
    throw new AdminHttpError(401, "Session révoquée. Veuillez vous reconnecter.");
  }

  if (admin.locked_until && admin.locked_until > new Date()) {
    throw new AdminHttpError(
      423,
      `Compte verrouillé jusqu'à ${admin.locked_until.toLocaleTimeString("fr-FR")}.`
    );
  }

  // 4. Verify Role permission
  if (!hasPermission(admin.role as AdminRole, permission)) {
    throw new AdminHttpError(
      403,
      `Action non autorisée pour le rôle ${admin.role}. Permission requise : ${permission}.`
    );
  }

  const ip = req ? getClientIp(req) : null;
  const userAgent = req ? req.headers.get("user-agent") : null;

  return { admin, ip, userAgent };
}

/**
 * Route Handler wrapper applying requireAdminPermission and returning standard JSON response
 */
export function withAdmin<
  TParams extends Record<string, string> = Record<string, string>,
>(
  permission: AdminPermission,
  handler: (
    req: NextRequest,
    ctx: AdminRouteContext<TParams>
  ) => Promise<NextResponse<any>>
) {
  return async (
    req: NextRequest,
    routeContext?: { params?: Promise<TParams> | TParams }
  ): Promise<NextResponse> => {
    try {
      const ctx = await requireAdminPermission(permission, req);
      const resolvedParams = routeContext?.params
        ? await Promise.resolve(routeContext.params)
        : ({} as TParams);
      return await handler(req, { ...ctx, params: resolvedParams });
    } catch (err) {
      if (err instanceof AdminHttpError) {
        return fail(err.message, err.status);
      }
      console.error("[Admin API Unhandled Error]", err);
      return fail("Une erreur interne est survenue sur le serveur admin.", 500);
    }
  };
}
