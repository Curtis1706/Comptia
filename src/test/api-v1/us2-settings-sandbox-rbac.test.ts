import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { requireRole, type AuthenticatedUser } from "@/lib/auth-guard";
import { decryptSecret, encryptSecret, maskLast4 } from "@/lib/crypto";
import {
  SettingsApiKeyCreateSchema,
  SettingsMecefUpdateSchema,
} from "@/lib/validators/api-v1";

function fakeUser(role: AuthenticatedUser["role"]): AuthenticatedUser {
  return {
    id: `usr_${role}`,
    email: `${role}@ceilow.bj`,
    name: `Test ${role}`,
    role,
    company_id: "cmp_real_01",
  };
}

export function testUs2SettingsSandboxRbac(): boolean {
  // 1. Clarification Q3 : seuls owner et admin autorises ; autres roles -> 403
  assert.equal(requireRole(fakeUser("owner"), ["owner", "admin"]), null);
  assert.equal(requireRole(fakeUser("admin"), ["owner", "admin"]), null);

  for (const deniedRole of ["accountant", "cashier", "hr", "expert", "viewer"] as const) {
    const res = requireRole(fakeUser(deniedRole), ["owner", "admin"]);
    assert.ok(res !== null, `Role ${deniedRole} doit etre rejete`);
    assert.equal(res?.status, 403);
  }

  // 2. Chiffrement AAD jeton e-MECeF + masquage ****1234
  const companyId = "cmp_kilimandjaro_1";
  const rawToken = "dgi-token-super-secret-9876";
  const encrypted = encryptSecret(rawToken, companyId, "mecef");
  assert.ok(encrypted.startsWith("v1:"), "Le payload chiffre doit etre versionne v1:");
  assert.equal(encrypted.includes(rawToken), false);
  assert.equal(decryptSecret(encrypted, companyId, "mecef"), rawToken);
  assert.throws(() => decryptSecret(encrypted, "cmp_autre_entreprise", "mecef"), "AAD different doit echouer");
  assert.equal(maskLast4(rawToken), "****9876");

  // 3. Reconfirmation mot de passe obligatoire sur configuration jeton e-MECeF
  const noPwd = SettingsMecefUpdateSchema.safeParse({
    token: rawToken,
    mode: "production",
  });
  assert.equal(noPwd.success, false, "Mot de passe obligatoire pour modifier le jeton fiscal");

  const withPwd = SettingsMecefUpdateSchema.safeParse({
    token: rawToken,
    mode: "production",
    current_password: "MonPassword123",
  });
  assert.equal(withPwd.success, true);

  // 4. Clarification Q5 : expires_at nullable par defaut + coexistence plusieurs cles
  const keyNoExp = SettingsApiKeyCreateSchema.safeParse({
    name: "Caisse Principale",
    environment: "test",
    preset: "pos",
  });
  assert.equal(keyNoExp.success, true);
  if (keyNoExp.success) {
    assert.equal(keyNoExp.data.expires_at, undefined);
  }

  const keyWithExp = SettingsApiKeyCreateSchema.safeParse({
    name: "Caisse Temporaire",
    environment: "live",
    preset: "erp_full",
    expires_at: "2027-01-01T00:00:00.000Z",
    ip_allowlist: ["197.234.221.10/24"],
  });
  assert.equal(keyWithExp.success, true);

  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  testUs2SettingsSandboxRbac();
  console.log("[PASS] US2: settings-sandbox-rbac");
}
