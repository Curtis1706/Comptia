import assert from "assert";
import {
  AdminRole,
  AdminPermission,
  ADMIN_PERMISSIONS,
  hasPermission,
  PERMISSIONS,
} from "../../lib/admin/permissions";

export async function testAdminPermissions() {
  console.log("  🧪 [TEST] Matrice des Permissions Super-Admin (Fiche 00 §3)");

  // 1. Super Admin has 100% permissions
  for (const perm of ADMIN_PERMISSIONS) {
    assert.strictEqual(
      hasPermission("super_admin", perm),
      true,
      `super_admin doit avoir la permission ${perm}`
    );
  }
  console.log("    ✅ super_admin possède les 25 permissions");

  // 2. Support role checks
  assert.strictEqual(hasPermission("support", "dashboard:read"), true);
  assert.strictEqual(hasPermission("support", "companies:read"), true);
  assert.strictEqual(hasPermission("support", "companies:suspend"), true);
  assert.strictEqual(hasPermission("support", "companies:activate"), true);
  assert.strictEqual(hasPermission("support", "companies:trial_extend"), true);
  assert.strictEqual(hasPermission("support", "companies:mecef_reset"), true);
  assert.strictEqual(hasPermission("support", "users:read"), true);
  assert.strictEqual(hasPermission("support", "users:reset_password"), true);
  assert.strictEqual(hasPermission("support", "users:force_logout"), true);
  assert.strictEqual(hasPermission("support", "users:deactivate"), true);
  assert.strictEqual(hasPermission("support", "mecef:read"), true);
  assert.strictEqual(hasPermission("support", "mecef:retry"), true);
  assert.strictEqual(hasPermission("support", "logs:read"), true);
  assert.strictEqual(hasPermission("support", "subscriptions:read"), true);
  assert.strictEqual(hasPermission("support", "notes:read"), true);
  assert.strictEqual(hasPermission("support", "notes:write"), true);
  assert.strictEqual(hasPermission("support", "metrics:read"), true);

  // Prohibitions for support
  assert.strictEqual(hasPermission("support", "companies:delete"), false);
  assert.strictEqual(hasPermission("support", "companies:plan_override"), false);
  assert.strictEqual(hasPermission("support", "users:role_change"), false);
  assert.strictEqual(hasPermission("support", "audit:read"), false);
  assert.strictEqual(hasPermission("support", "subscriptions:write"), false);
  assert.strictEqual(hasPermission("support", "system:read"), false);
  assert.strictEqual(hasPermission("support", "system:write"), false);
  assert.strictEqual(hasPermission("support", "admin_users:manage"), false);
  console.log("    ✅ Rôle support conforme à la matrice stricte");

  // 3. Billing Ops role checks
  assert.strictEqual(hasPermission("billing_ops", "companies:plan_override"), true);
  assert.strictEqual(hasPermission("billing_ops", "companies:trial_extend"), true);
  assert.strictEqual(hasPermission("billing_ops", "subscriptions:read"), true);
  assert.strictEqual(hasPermission("billing_ops", "subscriptions:write"), true);
  assert.strictEqual(hasPermission("billing_ops", "companies:suspend"), false);
  assert.strictEqual(hasPermission("billing_ops", "companies:delete"), false);
  assert.strictEqual(hasPermission("billing_ops", "users:read"), false);
  assert.strictEqual(hasPermission("billing_ops", "notes:write"), false);
  assert.strictEqual(hasPermission("billing_ops", "system:write"), false);
  console.log("    ✅ Rôle billing_ops conforme à la matrice");

  // 4. Auditor role checks (read only on specific areas, no write)
  assert.strictEqual(hasPermission("auditor", "dashboard:read"), true);
  assert.strictEqual(hasPermission("auditor", "companies:read"), true);
  assert.strictEqual(hasPermission("auditor", "users:read"), true);
  assert.strictEqual(hasPermission("auditor", "audit:read"), true);
  assert.strictEqual(hasPermission("auditor", "logs:read"), true);
  assert.strictEqual(hasPermission("auditor", "system:read"), true);

  // Auditor has zero write permissions
  for (const perm of ADMIN_PERMISSIONS) {
    if (
      perm.includes(":write") ||
      perm.includes(":suspend") ||
      perm.includes(":activate") ||
      perm.includes(":delete") ||
      perm.includes(":reset") ||
      perm.includes(":retry") ||
      perm.includes(":manage") ||
      perm.includes(":change") ||
      perm.includes(":force")
    ) {
      assert.strictEqual(
        hasPermission("auditor", perm),
        false,
        `auditor ne doit JAMAIS avoir ${perm}`
      );
    }
  }
  console.log("    ✅ Rôle auditor restreint à la lecture stricte");
}
