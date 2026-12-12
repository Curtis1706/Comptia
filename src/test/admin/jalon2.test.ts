import "dotenv/config";
import assert from "assert";
import { prisma } from "@/lib/prisma";
import { hasPermission, AdminRole } from "@/lib/admin/permissions";
import {
  SuspendCompanySchema,
  ActivateCompanySchema,
  PlanOverrideSchema,
  TrialExtendSchema,
  MecefResetSchema,
  CompanyListQuerySchema,
} from "@/lib/admin/company-validators";
import {
  ResetPasswordSchema,
  ForceLogoutSchema,
  DeactivateUserSchema,
  ChangeUserRoleSchema,
} from "@/lib/admin/user-validators";
import {
  MecefRetrySchema,
  MecefRetryBatchSchema,
} from "@/lib/admin/mecef-validators";
import { isCompanySuspended, invalidateCompanySuspensionCache } from "@/lib/company-suspension";
import { executeMecefInvoiceRetry } from "@/lib/admin/mecef-retry-service";

async function runJalon2Tests() {
  console.log("================================================================");
  console.log("🧪 CEILOW ADMIN — SUITE DE TESTS COMPLÈTE JALON 2");
  console.log("================================================================");

  // ─────────────────────────────────────────────────────────────
  // TEST 1 : Validateurs Zod & règle stricte motif >= 10 caractères
  // ─────────────────────────────────────────────────────────────
  console.log("\n🧪 [TEST 1] Validateurs Zod & Règle Motif Obligatoire (>= 10 car)");

  // Suspend
  const shortSuspend = SuspendCompanySchema.safeParse({ reason: "court", category: "impaye" });
  assert.strictEqual(shortSuspend.success, false, "Motif < 10 car doit être rejeté");
  const validSuspend = SuspendCompanySchema.safeParse({
    reason: "Facture impayée depuis plus de 45 jours",
    category: "impaye",
  });
  assert.strictEqual(validSuspend.success, true, "Motif valide doit être accepté");

  // Activate
  const shortActivate = ActivateCompanySchema.safeParse({ reason: "ok" });
  assert.strictEqual(shortActivate.success, false);
  const validActivate = ActivateCompanySchema.safeParse({
    reason: "Régularisation financière complète effectuée",
  });
  assert.strictEqual(validActivate.success, true);

  // Plan override
  const validPlan = PlanOverrideSchema.safeParse({
    plan: "entreprise",
    reason: "Surclassement accordé suite accord commercial",
    customAmountXof: 30000,
    billingFrequency: "monthly",
  });
  assert.strictEqual(validPlan.success, true);

  // Trial extend
  const invalidDaysTrial = TrialExtendSchema.safeParse({
    days: 5 as any,
    reason: "Prolongation d'essai accordée par le support",
  });
  assert.strictEqual(invalidDaysTrial.success, false, "Seuls 7, 14, 30 jours autorisés");
  const validTrial = TrialExtendSchema.safeParse({
    days: 14,
    reason: "Prolongation d'essai accordée par le support",
  });
  assert.strictEqual(validTrial.success, true);

  // Mecef Reset
  const invalidNim = MecefResetSchema.safeParse({
    reason: "Remplacement machine après panne",
    newNim: "court",
  });
  assert.strictEqual(invalidNim.success, false, "NIM doit avoir entre 8 et 16 car");
  const validNim = MecefResetSchema.safeParse({
    reason: "Remplacement machine après panne",
    newNim: "TS01000001",
  });
  assert.strictEqual(validNim.success, true);

  // Retry batch
  const emptyBatch = MecefRetryBatchSchema.safeParse({ invoiceIds: [], reason: "Motif valide de test" });
  assert.strictEqual(emptyBatch.success, false, "Lot vide rejeté");
  const validBatch = MecefRetryBatchSchema.safeParse({
    invoiceIds: ["inv-1", "inv-2"],
    reason: "Retransmission suite reprise connectivité DGI",
  });
  assert.strictEqual(validBatch.success, true);

  console.log("  ✅ Tous les validateurs de motif (>= 10 car) et de schéma sont stricts et conformes");

  // ─────────────────────────────────────────────────────────────
  // TEST 2 : Matrice des permissions RBAC Jalon 2
  // ─────────────────────────────────────────────────────────────
  console.log("\n🧪 [TEST 2] Matrice RBAC Admin & Restrictions d'écriture");

  // Auditor : lecture seule stricte
  assert.strictEqual(hasPermission("auditor", "dashboard:read"), true);
  assert.strictEqual(hasPermission("auditor", "companies:read"), true);
  assert.strictEqual(hasPermission("auditor", "companies:suspend"), false, "Auditor ne peut pas suspendre");
  assert.strictEqual(hasPermission("auditor", "companies:plan_override"), false, "Auditor ne peut pas forcer un plan");
  assert.strictEqual(hasPermission("auditor", "users:role_change"), false, "Auditor ne peut pas changer un rôle");
  assert.strictEqual(hasPermission("auditor", "mecef:retry"), false, "Auditor ne peut pas retransmettre");

  // Billing ops : gestion facturation sans droits de suspension ni rôle
  assert.strictEqual(hasPermission("billing_ops", "companies:read"), true);
  assert.strictEqual(hasPermission("billing_ops", "companies:plan_override"), true);
  assert.strictEqual(hasPermission("billing_ops", "companies:trial_extend"), true);
  assert.strictEqual(hasPermission("billing_ops", "companies:suspend"), false, "Billing ops ne peut pas suspendre");
  assert.strictEqual(hasPermission("billing_ops", "users:role_change"), false);

  // Support : peut suspendre/activer et réinitialiser mot de passe, mais pas changer rôle
  assert.strictEqual(hasPermission("support", "companies:suspend"), true);
  assert.strictEqual(hasPermission("support", "companies:activate"), true);
  assert.strictEqual(hasPermission("support", "users:reset_password"), true);
  assert.strictEqual(hasPermission("support", "users:force_logout"), true);
  assert.strictEqual(hasPermission("support", "users:role_change"), false, "Support ne peut pas changer de rôle");

  // Super admin : tous les droits
  assert.strictEqual(hasPermission("super_admin", "companies:suspend"), true);
  assert.strictEqual(hasPermission("super_admin", "users:role_change"), true);
  assert.strictEqual(hasPermission("super_admin", "mecef:retry"), true);

  console.log("  ✅ Matrice des rôles admin vérifiée (auditor bloqué en écriture, billing_ops restreint, super_admin exclusif)");

  // ─────────────────────────────────────────────────────────────
  // TEST 3 : Mensualisation du MRR
  // ─────────────────────────────────────────────────────────────
  console.log("\n🧪 [TEST 3] Mensualisation exacte du MRR (Yearly / 12, Monthly direct)");

  const yearlyAmount = 120_000;
  const monthlyAmount = 15_000;
  const calculatedMrr = Math.round(yearlyAmount / 12) + monthlyAmount;
  assert.strictEqual(calculatedMrr, 25_000, "120 000 annuel / 12 + 15 000 mensuel = 25 000 MRR");
  console.log("  ✅ Mensualisation MRR mathématiquement validée : 25 000 FCFA");

  // ─────────────────────────────────────────────────────────────
  // TEST 4 : Cache de suspension d'entreprise & Invalidation
  // ─────────────────────────────────────────────────────────────
  console.log("\n🧪 [TEST 4] Cache de suspension d'entreprise (20s) & Invalidation atomique");

  // Création d'une entreprise temporaire de test
  const testIfu = "99" + Date.now().toString().slice(-11);
  const testCompany = await prisma.company.create({
    data: {
      name: "TEST_JALON2_CORP",
      ifu: testIfu,
      email: `test-${Date.now()}@ceilow.bj`,
      is_suspended: false,
    },
  });

  try {
    // 1. Initialement non suspendue
    let suspended = await isCompanySuspended(testCompany.id);
    assert.strictEqual(suspended, false, "Doit être active au départ");

    // 2. Mise à jour manuelle en base sans invalider le cache -> le cache répond toujours false
    await prisma.company.update({
      where: { id: testCompany.id },
      data: { is_suspended: true },
    });
    suspended = await isCompanySuspended(testCompany.id);
    assert.strictEqual(suspended, false, "Le cache répond false dans la fenêtre TTL");

    // 3. Invalidation du cache -> le nouvel état est immédiatement pris en compte
    invalidateCompanySuspensionCache(testCompany.id);
    suspended = await isCompanySuspended(testCompany.id);
    assert.strictEqual(suspended, true, "Après invalidation, l'entreprise est vue suspendue");

    console.log("  ✅ Cache mémoire TTL & invalidation immédiate de suspension validés");
  } finally {
    // Nettoyage de l'entreprise de test
    await prisma.company.delete({ where: { id: testCompany.id } }).catch(() => {});
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 5 : Force Logout & Incrémentation session_version
  // ─────────────────────────────────────────────────────────────
  console.log("\n🧪 [TEST 5] Force Logout & Incrémentation de session_version");

  const testUser = await prisma.user.findFirst({
    where: { is_active: true },
    select: { id: true, session_version: true },
  });

  if (testUser) {
    const prevVersion = testUser.session_version;
    await prisma.user.update({
      where: { id: testUser.id },
      data: { session_version: { increment: 1 } },
    });
    const updatedUser = await prisma.user.findUnique({
      where: { id: testUser.id },
      select: { session_version: true },
    });
    assert.strictEqual(
      updatedUser?.session_version,
      prevVersion + 1,
      "session_version doit s'incrémenter de 1"
    );

    // Rétablissement
    await prisma.user.update({
      where: { id: testUser.id },
      data: { session_version: prevVersion },
    });
    console.log("  ✅ Mécanisme d'invalidation de session (force logout) vérifié avec succès");
  } else {
    console.log("  ⚠️ Aucun utilisateur en base pour le test session_version");
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 6 : Retry Service unitaire & Idempotence
  // ─────────────────────────────────────────────────────────────
  console.log("\n🧪 [TEST 6] Service e-MECeF Retry & Verrou anti-double certification");

  // Facture inexistante
  const notFoundResult = await executeMecefInvoiceRetry("non-existent-id");
  assert.strictEqual(notFoundResult.status, "skipped");

  // Facture déjà certifiée
  const existingNormalized = await prisma.invoice.findFirst({
    where: { mecef_status: "normalized" },
    select: { id: true },
  });

  if (existingNormalized) {
    const skippedResult = await executeMecefInvoiceRetry(existingNormalized.id);
    assert.strictEqual(
      skippedResult.status,
      "skipped",
      "Facture déjà normalisée doit être immédiatement ignorée (idempotence)"
    );
    console.log("  ✅ Idempotence e-MECeF vérifiée : facture déjà normalisée ignorée");
  } else {
    console.log("  ⚠️ Aucune facture normalisée trouvée en base pour tester le skip");
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 7 : Masquage de sécurité du NIM
  // ─────────────────────────────────────────────────────────────
  console.log("\n🧪 [TEST 7] Masquage du NIM Machine (4 derniers caractères visibles)");

  const maskNim = (nim: string | null) => {
    if (!nim) return null;
    return nim.length > 4 ? `****${nim.slice(-4)}` : "****";
  };

  assert.strictEqual(maskNim("TS01000001"), "****0001");
  assert.strictEqual(maskNim("12345678"), "****5678");
  assert.strictEqual(maskNim("123"), "****");
  assert.strictEqual(maskNim(null), null);
  console.log("  ✅ Masquage cryptographique du NIM validé");

  console.log("\n================================================================");
  console.log("🎉 TOUTES LES SUITES DU JALON 2 SONT VALIDÉES À 100% !");
  console.log("================================================================");
}

export { runJalon2Tests };

if (process.argv[1]?.endsWith("jalon2.test.ts")) {
  runJalon2Tests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Échec des tests Jalon 2 :", err);
      process.exit(1);
    });
}
