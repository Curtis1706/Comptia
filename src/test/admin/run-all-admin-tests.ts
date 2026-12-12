import "dotenv/config";
import { testAdminPermissions } from "./permissions.test";
import { testTotpAndSecurity } from "./totp.test";
import { testAuditAndMasking } from "./audit.test";
import { testAuthFlowAndLockout } from "./auth-flow.test";
import { testGuardAndPermissions } from "./guard.test";
import { testAuditImmutabilityDatabase } from "./immutability.test";
import { runJalon2Tests } from "./jalon2.test";
import { testObservabilityJalon3 } from "./jalon3.test";
import { testJalon4MonetizationSupportStrategy } from "./jalon4.test";

async function runAdminTestSuite() {
  console.log("\n================================================================");
  console.log("CEILOW — SUITE DE TESTS GLOBALE BACK OFFICE (JALONS 1 À 4)");
  console.log("================================================================\n");

  let passed = 0;
  let failed = 0;

  const runTest = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      passed++;
    } catch (err: any) {
      console.error(`\n❌ ÉCHEC DU TEST : ${name}`);
      console.error(err.message || err);
      failed++;
    }
  };

  // Jalon 1
  await runTest("Jalon 1 — Matrice des Permissions RBAC Admin", testAdminPermissions);
  await runTest("Jalon 1 — Moteur TOTP RFC 6238 & Chiffrement AES-256-GCM", testTotpAndSecurity);
  await runTest("Jalon 1 — Audit Log & Masquage Récursif", testAuditAndMasking);
  await runTest("Jalon 1 — Flux Authentification JWT, Cookies & Verrouillage", testAuthFlowAndLockout);
  await runTest("Jalon 1 — Garde Serveur & Révocation de Session", testGuardAndPermissions);
  await runTest("Jalon 1 — Immuabilité Base de Données (Trigger PostgreSQL)", testAuditImmutabilityDatabase);

  // Jalon 2
  await runTest("Jalon 2 — Opérations Immédiates, Déblocage Métier & Régulation MECeF", runJalon2Tests);

  // Jalon 3
  await runTest("Jalon 3 — Observabilité, Traceurs, Percentiles & Diagnostic Avancé", testObservabilityJalon3);

  // Jalon 4
  await runTest("Jalon 4 — Monétisation, Support & Pilotage Stratégique", testJalon4MonetizationSupportStrategy);

  console.log("\n================================================================");
  if (failed === 0) {
    console.log(`🎉 RÉSULTAT GLOBAL ADMIN : ${passed}/${passed} SUITES TESTÉES ET VALIDÉES AVEC SUCCÈS ! (100%)`);
    console.log("================================================================\n");
  } else {
    console.error(`💥 RÉSULTAT GLOBAL ADMIN : ${failed} tests ont échoué sur ${passed + failed}.`);
    console.log("================================================================\n");
    process.exit(1);
  }
}

runAdminTestSuite();
