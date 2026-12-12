import "dotenv/config";
import assert from "assert";
import { prisma } from "@/lib/prisma";
import { redact } from "@/lib/observability/redact";
import {
  computeErrorFingerprint,
  normalizeErrorMessage,
  normalizeStackTrace,
} from "@/lib/observability/fingerprint";
import { logEvent, appLogger as logger, flushLogs } from "@/lib/observability/logger";
import { captureError } from "@/lib/observability/capture-error";
import { withObservability, normalizeRoutePattern } from "@/lib/observability/wrapper";
import { getConnectionPoolStats } from "@/lib/observability/pool-stats";
import { hasPermission } from "@/lib/admin/permissions";
import { ErrorGroupStatus, LogLevel } from "@prisma/client";

export async function testObservabilityJalon3() {
  console.log("----------------------------------------------------------------");
  console.log("🧪 TEST JALON 3 : OBSERVABILITÉ, TRACEURS & DIAGNOSTIC AVANCÉ");
  console.log("----------------------------------------------------------------");

  // =========================================================================
  // 1. TEST DU MASQUAGE RÉCURSIF (redact)
  // =========================================================================
  console.log("\n[1/8] Test du masquage récursif des données sensibles (redact)...");
  const sensitivePayload = {
    user: "comptable@ceilow.bj",
    password: "SuperSecretPassword123!",
    api_token: "sk_live_abcdef123456",
    nested: {
      authorization: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.doNotLeakThisToken",
      credit_card: "4532-1234-5678-9012",
      public_key: "pub_allowed_value",
      cvv: "123",
    },
    message: "Appel DGI avec carte 4532 1234 5678 9012 validée",
  };

  const redacted = redact(sensitivePayload);
  assert.strictEqual(redacted.user, "comptable@ceilow.bj", "Le nom d'utilisateur public doit être préservé");
  assert.strictEqual(redacted.password, "[CONFIDENTIEL_MASQUÉ]", "Le mot de passe doit être masqué");
  assert.strictEqual(redacted.api_token, "[CONFIDENTIEL_MASQUÉ]", "Le token doit être masqué");
  assert.strictEqual(redacted.nested.authorization, "[CONFIDENTIEL_MASQUÉ]", "L'authorization doit être masquée");
  assert.strictEqual(redacted.nested.cvv, "[CONFIDENTIEL_MASQUÉ]", "Le code CVV doit être masqué");
  assert.strictEqual(redacted.nested.public_key, "pub_allowed_value", "Les champs non sensibles doivent être conservés");
  assert.ok(!redacted.message.includes("4532 1234 5678 9012"), "Le numéro de carte dans la chaîne doit être masqué");
  assert.ok(redacted.message.includes("[CARTE_MASQUÉE]"), "Le tag [CARTE_MASQUÉE] doit être présent");
  console.log("  ✓ Masquage récursif validé avec succès (mots de passe, tokens, cartes, CVV).");

  // =========================================================================
  // 2. TEST DE L'EMPREINTE D'ERREUR (computeErrorFingerprint)
  // =========================================================================
  console.log("\n[2/8] Test de l'empreinte normalisée d'erreur (fingerprint)...");

  // Deux erreurs avec des UUIDs et numéros de lignes différents mais même cause racine
  const error1 = new Error("Échec de connexion client 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d à la ligne 45");
  error1.stack = `Error: Échec de connexion client 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d à la ligne 45
    at normalizeInvoice (C:\\Projects\\brightbook-studio\\src\\lib\\mecef.ts:123:45)
    at POST (C:\\Projects\\brightbook-studio\\src\\app\\api\\invoices\\route.ts:285:12)`;

  const error2 = new Error("Échec de connexion client c1112223-4444-5555-6666-777788889999 à la ligne 99");
  error2.stack = `Error: Échec de connexion client c1112223-4444-5555-6666-777788889999 à la ligne 99
    at normalizeInvoice (/var/app/current/src/lib/mecef.ts:123:45)
    at POST (/var/app/current/src/app/api/invoices/route.ts:285:12)`;

  const fp1 = computeErrorFingerprint(error1);
  const fp2 = computeErrorFingerprint(error2);

  assert.strictEqual(fp1.fingerprint, fp2.fingerprint, "Deux occurrences de la même erreur avec IDs volatils différents doivent produire la même empreinte SHA-256");

  // Une erreur d'une autre nature doit produire une empreinte différente
  const differentError = new TypeError("Cannot read properties of undefined (reading 'tax_group')");
  const fpDiff = computeErrorFingerprint(differentError);
  assert.notStrictEqual(fp1.fingerprint, fpDiff.fingerprint, "Deux erreurs de causes distinctes doivent avoir des empreintes différentes");
  console.log("  ✓ Stabilité et discrimination des empreintes normalisées validées (SHA-256 stable).");

  // =========================================================================
  // 3. TEST DE CAPTURE D'ERREUR & CYCLE DE VIE (captureError)
  // =========================================================================
  console.log("\n[3/8] Test du cycle de vie ErrorGroup & ErrorOccurrence (captureError)...");

  const testError = new Error("Test Erreur Unitaire Jalon 3 — Division par zéro simulée");
  const groupId1 = await captureError(testError, {
    route: "/api/invoices",
    source: "unit-test",
  });
  assert.ok(groupId1, "captureError doit retourner un ID de groupe d'erreur");

  const groupBefore = await prisma.errorGroup.findUnique({
    where: { id: groupId1 },
  });
  assert.ok(groupBefore, "Le groupe d'erreur doit être créé en base");
  assert.strictEqual(groupBefore.status, ErrorGroupStatus.nouveau, "Le statut initial doit être 'nouveau'");
  const initialOccurrences = groupBefore.occurrences;

  // Deuxième occurrence : doit incrémenter le groupe existant
  await captureError(testError, { route: "/api/invoices" });
  const groupAfter = await prisma.errorGroup.findUnique({
    where: { id: groupId1 },
  });
  assert.strictEqual(groupAfter?.occurrences, initialOccurrences + 1, "Le compteur d'occurrences doit être incrémenté atomiquement");

  // Simulation d'une régression : marquage résolu, puis nouvelle occurrence
  await prisma.errorGroup.update({
    where: { id: groupId1 },
    data: { status: ErrorGroupStatus.resolu, resolved_at: new Date() },
  });

  // Nouvelle occurrence : l'erreur doit repasser en statut 'nouveau'
  await captureError(testError, { route: "/api/invoices" });
  const groupReopened = await prisma.errorGroup.findUnique({
    where: { id: groupId1 },
  });
  assert.strictEqual(groupReopened?.status, ErrorGroupStatus.nouveau, "Une erreur résolue qui réapparaît doit repasser en 'nouveau' (régression)");
  assert.strictEqual(groupReopened?.resolved_at, null, "resolved_at doit être remis à null lors d'une réouverture");
  console.log("  ✓ Cycle de vie ErrorGroup (création, incrémentation, réouverture régression) validé.");

  // =========================================================================
  // 4. TEST DU LOGGER ASYNCHRONE NON BLOQUANT (logger & flushLogs)
  // =========================================================================
  console.log("\n[4/8] Test du logger asynchrone par lots (logger & flushLogs)...");
  logger.info("Message informatif de test jalon 3", { source: "test" });
  logger.warning("Message d'avertissement de test jalon 3", { source: "test" });
  logger.error("Message d'erreur de test jalon 3", {
    context: { secret_token: "secret_12345" },
  });

  // Forcer le flush en base
  await flushLogs();

  const loggedItem = await prisma.appLog.findFirst({
    where: { message: "Message d'erreur de test jalon 3" },
  });
  assert.ok(loggedItem, "Le log doit être écrit en base après flush");
  assert.strictEqual((loggedItem.context as any)?.secret_token, "[CONFIDENTIEL_MASQUÉ]", "Le contexte dans AppLog doit être masqué");
  console.log("  ✓ Logger par lots asynchrone avec masquage validé.");

  // =========================================================================
  // 5. TEST DU WRAPPER D'OBSERVABILITÉ (withObservability & normalisation route)
  // =========================================================================
  console.log("\n[5/8] Test du wrapper d'observabilité (withObservability & normalisation route)...");

  assert.strictEqual(
    normalizeRoutePattern("/api/invoices/9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d"),
    "/api/invoices/[id]",
    "Les UUIDs dans les routes doivent être remplacés par [id]"
  );
  assert.strictEqual(
    normalizeRoutePattern("/api/companies/cjld2cjxh0000qzrmn831i7rn/users"),
    "/api/companies/[id]/users",
    "Les cuids dans les routes doivent être remplacés par [id]"
  );

  // Exécution d'un handler protégé par withObservability
  let handlerExecuted = false;
  const sampleHandler = async () => {
    handlerExecuted = true;
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  const instrumented = withObservability(sampleHandler, "/api/test-route");
  const mockReq = { method: "GET", url: "http://localhost:3000/api/test-route" } as any;
  const res = await instrumented(mockReq);

  assert.strictEqual(handlerExecuted, true, "Le handler métier doit être exécuté");
  assert.strictEqual(res.status, 200, "Le statut renvoyé doit correspondre au handler");

  // Attendre l'écriture asynchrone non-bloquante de RequestMetric
  await new Promise((resolve) => setTimeout(resolve, 500));
  const recordedMetric = await prisma.requestMetric.findFirst({
    where: { route: "/api/test-route" },
    orderBy: { created_at: "desc" },
  });
  assert.ok(recordedMetric, "RequestMetric doit consigner la route instrumentée");
  assert.strictEqual(recordedMetric.method, "GET");
  assert.strictEqual(recordedMetric.status, 200);
  console.log("  ✓ Wrapper d'observabilité validé (mesure latence, gabarit de route normalisé).");

  // =========================================================================
  // 6. TEST DU CALCUL DES PERCENTILES SQL (p50, p95, p99)
  // =========================================================================
  console.log("\n[6/8] Test du calcul SQL des percentiles de latence (p50, p95, p99)...");

  // Insertion d'un jeu de 100 métriques avec durées connues (1ms à 100ms)
  const testBatch = Array.from({ length: 100 }, (_, i) => ({
    route: "/api/test-percentiles",
    method: "GET",
    status: 200,
    duration_ms: i + 1, // de 1 ms à 100 ms
    created_at: new Date(),
  }));

  await prisma.requestMetric.createMany({ data: testBatch });

  const percentiles = await prisma.$queryRaw<Array<{
    p50: number;
    p95: number;
    p99: number;
  }>>`
    SELECT
      PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY duration_ms)::int as p50,
      PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_ms)::int as p95,
      PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY duration_ms)::int as p99
    FROM "RequestMetric"
    WHERE route = '/api/test-percentiles'
  `;

  const pStats = percentiles[0];
  assert.ok(pStats, "Le calcul des percentiles SQL doit retourner un résultat");
  // Sur 1 à 100 : p50 attendu ≈ 50-51, p95 attendu ≈ 95, p99 attendu ≈ 99
  assert.ok(pStats.p50 >= 50 && pStats.p50 <= 51, `p50 attendu ≈ 50, reçu : ${pStats.p50}`);
  assert.ok(pStats.p95 >= 95 && pStats.p95 <= 96, `p95 attendu ≈ 95, reçu : ${pStats.p95}`);
  assert.ok(pStats.p99 >= 99 && pStats.p99 <= 100, `p99 attendu ≈ 99, reçu : ${pStats.p99}`);
  console.log(`  ✓ Percentiles SQL validés : p50=${pStats.p50}ms, p95=${pStats.p95}ms, p99=${pStats.p99}ms.`);

  // Nettoyage des métriques de test
  await prisma.requestMetric.deleteMany({ where: { route: "/api/test-percentiles" } });

  // =========================================================================
  // 7. TEST DU POOL DE CONNEXIONS POSTGRESQL
  // =========================================================================
  console.log("\n[7/8] Test des métriques de connexion PostgreSQL (getConnectionPoolStats)...");
  const pool = await getConnectionPoolStats();
  assert.ok(pool.activeConnections >= 1, "Il doit y avoir au moins 1 connexion active");
  assert.ok(pool.maxConnections > 0, "maxConnections doit être un entier positif");
  assert.ok(pool.usagePercent >= 0 && pool.usagePercent <= 100, "Le taux d'usage du pool doit être compris entre 0 et 100%");
  console.log(`  ✓ Statistiques Pool DB lues : ${pool.activeConnections}/${pool.maxConnections} (${pool.usagePercent}%, statut: ${pool.status}).`);

  // =========================================================================
  // 8. TEST DES PERMISSIONS RBAC DU JALON 3 (RBAC Isolation)
  // =========================================================================
  console.log("\n[8/8] Test des permissions RBAC pour le Jalon 3...");

  // Règle 1 : support ne doit PAS voir l'audit admin
  assert.strictEqual(
    hasPermission("support", "audit:read"),
    false,
    "Le rôle support ne doit pas avoir la permission audit:read"
  );

  // Règle 2 : billing_ops ne doit PAS voir les logs applicatifs
  assert.strictEqual(
    hasPermission("billing_ops", "logs:read"),
    false,
    "Le rôle billing_ops ne doit pas avoir la permission logs:read"
  );

  // Règle 3 : auditor a audit:read et logs:read mais PAS logs:write (lecture seule stricte)
  assert.strictEqual(hasPermission("auditor", "audit:read"), true, "Auditor doit avoir audit:read");
  assert.strictEqual(hasPermission("auditor", "logs:read"), true, "Auditor doit avoir logs:read");
  assert.strictEqual(hasPermission("auditor", "logs:write"), false, "Auditor ne doit pas avoir logs:write");

  // Règle 4 : super_admin et support ont logs:write
  assert.strictEqual(hasPermission("super_admin", "logs:write"), true, "Super_admin doit avoir logs:write");
  assert.strictEqual(hasPermission("support", "logs:write"), true, "Support doit avoir logs:write");

  console.log("  ✓ Matrice des permissions RBAC conforme aux spécifications d'isolation.");

  console.log("\n================================================================");
  console.log("🎉 TOUS LES TESTS DU JALON 3 SONT PASSÉS AVEC SUCCÈS ! (100%)");
  console.log("================================================================\n");
}

if (process.argv[1]?.endsWith("jalon3.test.ts")) {
  testObservabilityJalon3()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Échec des tests Jalon 3 :", err);
      process.exit(1);
    });
}
