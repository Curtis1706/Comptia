import { testPayrollEngine } from "./unit/payroll.test";
import { testVatAndAccountingEngine } from "./unit/vat.test";
import { testMecefEngine } from "./unit/mecef.test";
import { testSectorModules } from "./unit/sector-modules.test";
import { testFiscalAlerts } from "./unit/fiscal-alerts.test";
import { testAuthConfiguration } from "./unit/auth.test";
import { testDsfEngine } from "./unit/dsf.test";
import { testPermissionsMatrix } from "./unit/permissions.test";
import { testCharacterizationInvoicesWeb } from "./characterization/invoices-web.test";
import { testCharacterizationAccountingThirdPartiesWeb } from "./characterization/accounting-third-parties-web.test";
import { testUs1InvoicingMecef } from "./api-v1/us1-invoicing-mecef.test";
import { testConcurrencyAndIdempotency } from "./api-v1/concurrency-idempotency.test";
import { testAntiIdorAndIsolation } from "./api-v1/anti-idor-isolation.test";
import { testUs2SettingsSandboxRbac } from "./api-v1/us2-settings-sandbox-rbac.test";
import { testUs3AccountingReporting } from "./api-v1/us3-accounting-reporting.test";
import { testUs4WebhooksSsrfAndOpenApi } from "./api-v1/us4-webhooks-ssrf-openapi.test";
import { testUs5PartnerOAuth } from "./api-v1/us5-partner-oauth.test";
import { testSecretLeakAudit } from "./api-v1/secret-leak-audit.test";

async function runTestSuite() {
  console.log("================================================================");
  console.log("CEILOW — SUITE DE TESTS UNITAIRES & CONFORMITE BENIN / OHADA");
  console.log("================================================================");

  let passed = 0;
  let failed = 0;

  const runTest = async (name: string, fn: () => any) => {
    try {
      await fn();
      passed++;
    } catch (err: any) {
      console.error(`\n[FAIL] ECHEC DU TEST : ${name}`);
      console.error(err.message || err);
      failed++;
    }
  };

  await runTest("Authentification NextAuth v5 & Validations", testAuthConfiguration);
  await runTest("Matrice de Permissions & Roles RBAC", testPermissionsMatrix);
  await runTest("Moteur de Paie & Bareme IPTS Benin", testPayrollEngine);
  await runTest("TVA Benin 18% & Ecritures SYSCOHADA", testVatAndAccountingEngine);
  await runTest("Integration API e-MECeF DGI Benin", testMecefEngine);
  await runTest("Modules Conditionnels par Secteur", testSectorModules);
  await runTest("Calendrier & Alertes Fiscales DGI", testFiscalAlerts);
  await runTest("Etats Financiers DSF SYSCOHADA & TAFIRE", testDsfEngine);
  await runTest("Verification des 8 Bugs Corriges (B1-B8)", async () => {
    await import("./test-bug-fixes");
  });

  // Caracterisation & API Publique Ceilow (v1)
  await runTest("Caracterisation Web : Facturation & e-MECeF", testCharacterizationInvoicesWeb);
  await runTest("Caracterisation Web : Comptabilite & Tiers", testCharacterizationAccountingThirdPartiesWeb);
  await runTest("API v1 US1 : Facturation e-MECeF, Avoirs, Paiements & PDF", testUs1InvoicingMecef);
  await runTest("API v1 US1 : Concurrence DGI, Rate Limit & Idempotence", testConcurrencyAndIdempotency);
  await runTest("API v1 US1 : Isolation Anti-IDOR, Maintenance & CORS", testAntiIdorAndIsolation);
  await runTest("API v1 US2 : RBAC Parametres, Chiffrement & Multi-Cles", testUs2SettingsSandboxRbac);
  await runTest("API v1 US3 : Comptabilite SYSCOHADA, Journal OD & Periodes Fiscales", testUs3AccountingReporting);
  await runTest("API v1 US4 : Webhooks Anti-SSRF, HMAC, Backoff & OpenAPI 3.1", testUs4WebhooksSsrfAndOpenApi);
  await runTest("API v1 US5 : Partenaires OAuth 2.0 & PKCE", testUs5PartnerOAuth);
  await runTest("API v1 Audit : Non-Fuite des Secrets", testSecretLeakAudit);

  console.log("\n================================================================");
  if (failed === 0) {
    console.log(`[PASS] RESULTAT : ${passed}/${passed} MODULES TESTES ET VALIDES AVEC SUCCES ! (100%)`);
    console.log("================================================================\n");
  } else {
    console.error(`[FAIL] RESULTAT : ${failed} tests ont echoue sur ${passed + failed}.`);
    console.log("================================================================\n");
    process.exit(1);
  }
}

runTestSuite();
