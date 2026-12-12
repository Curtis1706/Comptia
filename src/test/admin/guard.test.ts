import assert from "assert";
import { requireAdminPermission, AdminHttpError } from "../../lib/admin/guard";
import { signAdminToken, getAdminCookieName } from "../../lib/admin/auth";
import { prisma } from "../../lib/prisma";
import bcrypt from "bcryptjs";

export async function testGuardAndPermissions() {
  console.log("  🧪 [TEST] Garde Serveur requireAdminPermission & RBAC Réel");

  // Create a temporary test admin user in DB
  const testEmail = `guard_test_${Date.now()}@ceilow.com`;
  const hashedPassword = await bcrypt.hash("Password14Chars!", 10);

  const testAdmin = await prisma.adminUser.create({
    data: {
      email: testEmail,
      name: "Auditeur Test",
      password: hashedPassword,
      role: "auditor",
      is_active: true,
      two_factor_enabled: true,
      session_version: 1,
    },
  });

  try {
    // 1. Unauthenticated request -> throws 401
    let unauthThrown = false;
    try {
      await requireAdminPermission("dashboard:read", new Request("http://localhost/api/admin/dashboard"));
    } catch (err: any) {
      if (err instanceof AdminHttpError && err.status === 401) {
        unauthThrown = true;
      }
    }
    assert.strictEqual(unauthThrown, true, "Une requête sans session doit lever 401");

    // 2. Authenticated request with auditor role on read permission -> SUCCESS
    const validAuditorToken = await signAdminToken({
      adminId: testAdmin.id,
      email: testAdmin.email,
      name: testAdmin.name,
      role: testAdmin.role,
      sessionVersion: 1,
      twoFactorVerified: true,
    });

    const cookieHeader = `${getAdminCookieName()}=${validAuditorToken}`;
    const readReq = new Request("http://localhost/api/admin/dashboard", {
      headers: { cookie: cookieHeader },
    });

    const ctx = await requireAdminPermission("dashboard:read", readReq);
    assert.strictEqual(ctx.admin.id, testAdmin.id);
    console.log("    ✅ Accès en lecture autorisé pour le rôle auditor");

    // 3. Auditor attempting a mutation/write permission -> throws 403 Forbidden
    let forbiddenThrown = false;
    try {
      await requireAdminPermission("companies:suspend", readReq);
    } catch (err: any) {
      if (err instanceof AdminHttpError && err.status === 403) {
        forbiddenThrown = true;
      }
    }
    assert.strictEqual(
      forbiddenThrown,
      true,
      "L'auditeur doit être bloqué en 403 sur une action de suspension"
    );
    console.log("    ✅ Action destructive interdite et bloquée en 403 pour auditor");

    // 4. Session version mismatch (revoked session) -> throws 401
    const oldVersionToken = await signAdminToken({
      adminId: testAdmin.id,
      email: testAdmin.email,
      name: testAdmin.name,
      role: testAdmin.role,
      sessionVersion: 0, // Old version != 1
      twoFactorVerified: true,
    });
    const oldReq = new Request("http://localhost/api/admin/dashboard", {
      headers: { cookie: `${getAdminCookieName()}=${oldVersionToken}` },
    });

    let revokedThrown = false;
    try {
      await requireAdminPermission("dashboard:read", oldReq);
    } catch (err: any) {
      if (err instanceof AdminHttpError && err.status === 401) {
        revokedThrown = true;
      }
    }
    assert.strictEqual(revokedThrown, true, "Un jeton à version obsolète doit être révoqué en 401");
    console.log("    ✅ Révocation immédiate par session_version validée");

    // 5. Deactivated admin user -> throws 403
    await prisma.adminUser.update({
      where: { id: testAdmin.id },
      data: { is_active: false },
    });

    let deactivatedThrown = false;
    try {
      await requireAdminPermission("dashboard:read", readReq);
    } catch (err: any) {
      if (err instanceof AdminHttpError && err.status === 403) {
        deactivatedThrown = true;
      }
    }
    assert.strictEqual(deactivatedThrown, true, "Un administrateur désactivé doit être rejeté en 403");
    console.log("    ✅ Rejet immédiat en 403 d'un administrateur désactivé validé");
  } finally {
    // Cleanup test record
    await prisma.adminUser.delete({
      where: { id: testAdmin.id },
    }).catch(() => {});
  }
}
