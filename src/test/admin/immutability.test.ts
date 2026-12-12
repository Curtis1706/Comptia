import assert from "assert";
import { prisma } from "../../lib/prisma";
import bcrypt from "bcryptjs";

export async function testAuditImmutabilityDatabase() {
  console.log("  🧪 [TEST] Immuabilité PostgreSQL (Trigger) sur AdminAuditLog");

  const testEmail = `immutability_${Date.now()}@ceilow.com`;
  const hashedPassword = await bcrypt.hash("Password14Chars!", 10);

  const testAdmin = await prisma.adminUser.create({
    data: {
      email: testEmail,
      name: "Admin Immuabilité",
      password: hashedPassword,
      role: "super_admin",
      is_active: true,
      two_factor_enabled: true,
    },
  });

  let auditId: string | null = null;

  try {
    // 1. Insert a log entry
    const log = await prisma.adminAuditLog.create({
      data: {
        admin_id: testAdmin.id,
        action: "ADMIN_LOGIN",
        target_type: "AdminUser",
        target_id: testAdmin.id,
        reason: "Test initial d'insertion",
      },
    });
    auditId = log.id;
    assert.ok(auditId, "L'enregistrement d'audit doit être inséré avec succès");

    // 2. Attempt raw SQL UPDATE -> PostgreSQL Trigger must block it
    let updateSqlBlocked = false;
    try {
      await prisma.$executeRawUnsafe(
        `UPDATE "AdminAuditLog" SET "reason" = 'altération frauduleuse' WHERE "id" = '${auditId}'`
      );
    } catch (err: any) {
      if (err.message.includes("append-only") || err.message.includes("prohibited")) {
        updateSqlBlocked = true;
      }
    }
    assert.strictEqual(
      updateSqlBlocked,
      true,
      "Le trigger PostgreSQL doit formellement interdire tout UPDATE sur AdminAuditLog"
    );
    console.log("    ✅ Trigger PostgreSQL : UPDATE bloqué par exception 'AdminAuditLog is append-only'");

    // 3. Attempt raw SQL DELETE -> PostgreSQL Trigger must block it
    let deleteSqlBlocked = false;
    try {
      await prisma.$executeRawUnsafe(
        `DELETE FROM "AdminAuditLog" WHERE "id" = '${auditId}'`
      );
    } catch (err: any) {
      if (err.message.includes("append-only") || err.message.includes("prohibited")) {
        deleteSqlBlocked = true;
      }
    }
    assert.strictEqual(
      deleteSqlBlocked,
      true,
      "Le trigger PostgreSQL doit formellement interdire tout DELETE sur AdminAuditLog"
    );
    console.log("    ✅ Trigger PostgreSQL : DELETE bloqué par exception 'AdminAuditLog is append-only'");
  } finally {
    // Note: Since auditLog cannot be deleted, we keep the audit entry (which proves immutability!)
    // but we can deactivate or delete the admin user if needed (except onDelete: Restrict protects it).
  }
}
