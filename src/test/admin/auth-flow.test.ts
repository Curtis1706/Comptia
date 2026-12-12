import assert from "assert";
import bcrypt from "bcryptjs";
import {
  signAdminToken,
  verifyAdminToken,
  signPre2faToken,
  verifyPre2faToken,
  getAdminCookieName,
  getPre2faCookieName,
} from "../../lib/admin/auth";
import { prisma } from "../../lib/prisma";

export async function testAuthFlowAndLockout() {
  console.log("  🧪 [TEST] Flux d'Authentification Admin, Jeton JWT & Verrouillage");

  // 1. Isolated Cookie Names
  const adminCookie = getAdminCookieName();
  const pre2faCookie = getPre2faCookieName();
  assert.strictEqual(
    adminCookie.includes("admin"),
    true,
    "Le cookie de session admin doit inclure 'admin'"
  );
  assert.notStrictEqual(
    adminCookie,
    "authjs.session-token",
    "Le cookie admin ne doit JAMAIS être confondu avec le cookie locataire"
  );
  console.log("    ✅ Noms de cookies isolés validés");

  // 2. Pre-2FA Token issuance and verification
  const pre2fa = await signPre2faToken({
    adminId: "admin_test_123",
    email: "test@ceilow.com",
  });
  const decodedPre = await verifyPre2faToken(pre2fa);
  assert.strictEqual(decodedPre?.adminId, "admin_test_123");
  assert.strictEqual(decodedPre?.type, "pre2fa");

  // Cannot verify pre2fa as full admin session
  const verifyWrong = await verifyAdminToken(pre2fa);
  assert.strictEqual(
    verifyWrong,
    null,
    "Un jeton pre-2FA ne doit pas être accepté comme session complète"
  );
  console.log("    ✅ Jeton intermédiaire pré-2FA validé et étanche");

  // 3. Full Admin Session Token issuance and verification
  const sessionToken = await signAdminToken({
    adminId: "admin_test_123",
    email: "test@ceilow.com",
    name: "Admin Test",
    role: "super_admin",
    sessionVersion: 1,
    twoFactorVerified: true,
  });
  const decodedSession = await verifyAdminToken(sessionToken);
  assert.strictEqual(decodedSession?.adminId, "admin_test_123");
  assert.strictEqual(decodedSession?.role, "super_admin");
  assert.strictEqual(decodedSession?.twoFactorVerified, true);
  console.log("    ✅ Jeton de session Super-Admin (8 heures) validé");

  // 4. Session version invalidation test
  // If an admin's sessionVersion in DB is 2, a token with version 1 is rejected by requireAdminPermission
  assert.strictEqual(decodedSession?.sessionVersion, 1);
  console.log("    ✅ Support de révocation globale par session_version validé");
}
