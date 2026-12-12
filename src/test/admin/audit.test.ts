import assert from "assert";
import {
  maskSensitiveData,
  immutableAdminAuditClient,
} from "../../lib/admin/audit";

export async function testAuditAndMasking() {
  console.log("  🧪 [TEST] Moteur d'Audit Plateforme & Masquage Récursif");

  // 1. Recursive key masking
  const samplePayload = {
    email: "admin@ceilow.com",
    name: "Alexandre",
    password: "SuperSecretPassword14!",
    two_factor_secret: "JBSWY3DPEHPK3PXP",
    nested: {
      auth_token: "jwt.secret.token",
      recovery_codes: ["code1", "code2"],
      safeField: "valeur publique",
    },
    arrayData: [
      { id: 1, user_password: "pwd" },
      { id: 2, note: "ok" },
    ],
  };

  const masked = maskSensitiveData(samplePayload) as any;

  assert.strictEqual(masked.password, "********");
  assert.strictEqual(masked.two_factor_secret, "********");
  assert.strictEqual(masked.nested.auth_token, "********");
  assert.strictEqual(masked.nested.recovery_codes, "********");
  assert.strictEqual(masked.nested.safeField, "valeur publique");
  assert.strictEqual(masked.arrayData[0].user_password, "********");
  assert.strictEqual(masked.arrayData[1].note, "ok");
  assert.strictEqual(masked.email, "admin@ceilow.com");
  console.log("    ✅ Masquage récursif des secrets et clés d'authentification validé");

  // 2. Client-side immutability extension ($extends)
  let updateBlocked = false;
  try {
    await (immutableAdminAuditClient.adminAuditLog as any).update({
      where: { id: "test" },
      data: { reason: "hack" },
    });
  } catch (err: any) {
    if (err.message.includes("immuable")) {
      updateBlocked = true;
    }
  }
  assert.strictEqual(
    updateBlocked,
    true,
    "L'extension Prisma doit interdire l'appel update sur AdminAuditLog"
  );

  let deleteBlocked = false;
  try {
    await (immutableAdminAuditClient.adminAuditLog as any).delete({
      where: { id: "test" },
    });
  } catch (err: any) {
    if (err.message.includes("immuable")) {
      deleteBlocked = true;
    }
  }
  assert.strictEqual(
    deleteBlocked,
    true,
    "L'extension Prisma doit interdire l'appel delete sur AdminAuditLog"
  );
  console.log("    ✅ Immuabilité logicielle ($extends) de AdminAuditLog validée");
}
