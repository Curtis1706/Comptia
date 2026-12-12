import { ok } from "@/lib/admin/api-response";
import {
  verifyAdminToken,
  getAdminCookieName,
  clearAdminSessionCookie,
  clearPre2faCookie,
} from "@/lib/admin/auth";
import { writeAdminAudit } from "@/lib/admin/audit";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const cookieHeader = req.headers.get("cookie") || "";
  const cookieName = getAdminCookieName();
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${cookieName}=`));

  const sessionToken = match ? match.substring(cookieName.length + 1) : null;

  if (sessionToken) {
    const payload = await verifyAdminToken(sessionToken);
    if (payload?.adminId) {
      try {
        await prisma.$transaction(async (tx) => {
          await writeAdminAudit(tx, {
            adminId: payload.adminId,
            action: "ADMIN_LOGOUT",
            targetType: "AdminUser",
            targetId: payload.adminId,
            reason: "Déconnexion manuelle initiée par l'administrateur",
            ip,
            userAgent: req.headers.get("user-agent"),
          });
        });
      } catch (err) {
        console.error("[Admin Logout Audit Error]", err);
      }
    }
  }

  const response = ok({ message: "Déconnexion réussie." });
  clearAdminSessionCookie(response);
  clearPre2faCookie(response);
  return response;
}
