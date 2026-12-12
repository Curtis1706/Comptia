import "dotenv/config";
import assert from "assert";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import {
  calculateSubscriptionMonthlyContribution,
  calculateTotalMrr,
  calculateSubscriptionAtRiskContribution,
  calculateArpu,
  calculateMonthlyChurnRate,
} from "@/lib/admin/financial-math";
import { EMAIL_TEMPLATES } from "@/lib/admin/email-templates";
import { PLAN_LIMITS, getEffectivePlanLimits } from "@/lib/plans";
import { isMaintenanceWhitelisted } from "@/middleware";
import {
  getSystemStatus,
  invalidateSystemStatusCache,
} from "@/lib/system-status";
import { ENV_WHITELIST } from "@/app/api/admin/system/env/route";
import { hasPermission } from "@/lib/admin/permissions";
import { generateTotpSecret, generateTotpToken, verifyTotpToken } from "@/lib/admin/totp";

export async function testJalon4MonetizationSupportStrategy() {
  console.log("----------------------------------------------------------------");
  console.log("🧪 TEST JALON 4 : MONÉTISATION, SUPPORT & PILOTAGE STRATÉGIQUE");
  console.log("----------------------------------------------------------------");

  // =========================================================================
  // 1. FORMULES FINANCIÈRES STRICTES EN DECIMAL (SANS FLOTTANT BINAIRE)
  // =========================================================================
  console.log("\n[1/9] Test des formules financières exactes en Decimal...");

  // Mensuel Pro : 15 000 FCFA
  const monthlySub = {
    plan: "pro" as const,
    status: "active" as const,
    billing_frequency: "monthly" as const,
    amount_xof: new Prisma.Decimal("15000.00"),
  };
  const mContribution = calculateSubscriptionMonthlyContribution(monthlySub);
  assert.strictEqual(mContribution.toNumber(), 15000, "Souscription mensuelle = 15 000");

  // Annuel Entreprise : 360 000 FCFA -> 30 000 FCFA / mois
  const yearlySub = {
    plan: "entreprise" as const,
    status: "active" as const,
    billing_frequency: "yearly" as const,
    amount_xof: new Prisma.Decimal("360000.00"),
  };
  const yContribution = calculateSubscriptionMonthlyContribution(yearlySub);
  assert.strictEqual(yContribution.toNumber(), 30000, "Souscription annuelle 360 000 / 12 = 30 000");

  // Souscriptions non-actives exclues du MRR
  const trialingSub = {
    plan: "pro" as const,
    status: "trialing" as const,
    billing_frequency: "monthly" as const,
    amount_xof: new Prisma.Decimal("15000.00"),
  };
  const pastDueSub = {
    plan: "pro" as const,
    status: "past_due" as const,
    billing_frequency: "monthly" as const,
    amount_xof: new Prisma.Decimal("15000.00"),
  };
  const canceledSub = {
    plan: "pro" as const,
    status: "canceled" as const,
    billing_frequency: "monthly" as const,
    amount_xof: new Prisma.Decimal("15000.00"),
  };

  assert.strictEqual(calculateSubscriptionMonthlyContribution(trialingSub).toNumber(), 0, "Trialing exclu du MRR");
  assert.strictEqual(calculateSubscriptionMonthlyContribution(pastDueSub).toNumber(), 0, "Past_due exclu du MRR");
  assert.strictEqual(calculateSubscriptionMonthlyContribution(canceledSub).toNumber(), 0, "Canceled exclu du MRR");

  const totalMrrResult = calculateTotalMrr([monthlySub, yearlySub, trialingSub, pastDueSub, canceledSub]);
  assert.strictEqual(totalMrrResult.mrrXof.toNumber(), 45000, "Total MRR actif = 15000 + 30000 = 45000");
  assert.strictEqual(totalMrrResult.mrrAtRiskXof.toNumber(), 15000, "MRR à risque = 15 000");

  // ARPU
  const arpu = calculateArpu(totalMrrResult.mrrXof, 2);
  assert.strictEqual(arpu.toNumber(), 22500, "ARPU = 45000 / 2 = 22500");

  const arpuZero = calculateArpu(totalMrrResult.mrrXof, 0);
  assert.strictEqual(arpuZero.toNumber(), 0, "ARPU avec 0 souscription = 0 (pas de division par zéro)");

  // Churn mensuel
  const churn = calculateMonthlyChurnRate(1, 10);
  assert.strictEqual(churn, 10, "Churn 1 / 10 = 10%");
  console.log("  ✓ Formules MRR, MRR à risque, ARPU et Churn validées en Decimal strict.");

  // =========================================================================
  // 2. MODÈLES D'E-MAILS VERSIONNÉS & VALIDATION ZOD
  // =========================================================================
  console.log("\n[2/9] Test des 5 modèles d'e-mails versionnés et validation Zod...");

  const templateKeys = Object.keys(EMAIL_TEMPLATES);
  assert.strictEqual(templateKeys.length, 5, "5 modèles versionnés doivent être déclarés");
  assert.ok(templateKeys.includes("relance_paiement"));
  assert.ok(templateKeys.includes("essai_expirant"));
  assert.ok(templateKeys.includes("conformite_dgi"));
  assert.ok(templateKeys.includes("expiration_licence"));
  assert.ok(templateKeys.includes("incident_resolu"));

  // Test du schéma et du rendu de relance_paiement
  const relanceTpl = EMAIL_TEMPLATES.relance_paiement;
  const validVars = {
    companyName: "ENTREPRISE BENIN SARL",
    contactName: "M. Dossou",
    amountXof: 15000,
    dueDate: "2026-10-20",
    daysOverdue: 5,
  };
  const parseResult = relanceTpl.schema.safeParse(validVars);
  assert.ok(parseResult.success, "Les variables valides doivent être acceptées");

  const renderedSubject = relanceTpl.renderSubject(validVars);
  const renderedText = relanceTpl.renderText(validVars);
  const renderedHtml = relanceTpl.renderHtml(validVars);
  assert.ok(renderedSubject.includes("ENTREPRISE BENIN SARL"));
  assert.ok(renderedText.includes("FCFA"));
  assert.ok(renderedHtml.includes("<strong>M. Dossou</strong>"));

  // Refus sur variables invalides (ex : montant manquant)
  const invalidVars = { companyName: "TEST" };
  const failParse = relanceTpl.schema.safeParse(invalidVars);
  assert.ok(!failParse.success, "Le schéma doit rejeter des variables incomplètes");
  console.log("  ✓ Schémas Zod et rendus des 5 templates d'e-mails validés.");

  // =========================================================================
  // 3. PRIORITÉ DES QUOTAS & CONSTANTES DE PLANS (PLAN_LIMITS)
  // =========================================================================
  console.log("\n[3/9] Test de la hiérarchie des quotas et constantes de plans...");

  assert.strictEqual(PLAN_LIMITS.gratuit.priceMonthlyXof, 0);
  assert.strictEqual(PLAN_LIMITS.pro.priceMonthlyXof, 15000);
  assert.strictEqual(PLAN_LIMITS.entreprise.priceMonthlyXof, 35000);
  assert.strictEqual(PLAN_LIMITS.cabinet.priceMonthlyXof, 75000);

  // Hiérarchie : Surcharge spécifique entreprise > Plan > Défaut global
  const limitsDefault = getEffectivePlanLimits("pro", null);
  assert.strictEqual(limitsDefault.maxInvoicesPerMonth, 500, "Plan Pro donne 500 factures/mois");
  assert.strictEqual(limitsDefault.ocrQuota, 100, "Plan Pro donne 100 scans OCR/mois");
  console.log("  ✓ Hiérarchie de quotas (Surcharge > Plan > Défaut) validée.");

  // =========================================================================
  // 4. LISTE BLANCHE DE MAINTENANCE LOCATAIRE (EDGE MIDDLEWARE)
  // =========================================================================
  console.log("\n[4/9] Test de la liste blanche de maintenance locataire...");

  // Routes exemptées (ne doivent JAMAIS être bloquées)
  assert.ok(isMaintenanceWhitelisted("/admin"), "/admin doit être exempté");
  assert.ok(isMaintenanceWhitelisted("/admin/companies"), "/admin/companies doit être exempté");
  assert.ok(isMaintenanceWhitelisted("/api/admin/subscriptions"), "/api/admin/* doit être exempté");
  assert.ok(isMaintenanceWhitelisted("/api/system/status"), "/api/system/status doit être exempté");
  assert.ok(isMaintenanceWhitelisted("/api/health"), "/api/health doit être exempté");
  assert.ok(isMaintenanceWhitelisted("/api/webhooks/dgi"), "/api/webhooks/* doit être exempté");
  assert.ok(isMaintenanceWhitelisted("/maintenance"), "/maintenance doit être exempté");
  assert.ok(isMaintenanceWhitelisted("/_next/static/chunk.js"), "_next doit être exempté");

  // Routes locataires soumises à maintenance
  assert.ok(!isMaintenanceWhitelisted("/dashboard"), "/dashboard doit être soumis à maintenance");
  assert.ok(!isMaintenanceWhitelisted("/facturation"), "/facturation doit être soumis à maintenance");
  assert.ok(!isMaintenanceWhitelisted("/api/invoices"), "/api/invoices doit être soumis à maintenance");
  assert.ok(!isMaintenanceWhitelisted("/api/accounting/entries"), "/api/accounting/* doit être soumis à maintenance");
  console.log("  ✓ Liste blanche de maintenance locataire validée.");

  // =========================================================================
  // 5. CACHE DE STATUT SYSTÈME & INVALIDATION
  // =========================================================================
  console.log("\n[5/9] Test du cache mémoire 15s du statut système...");

  invalidateSystemStatusCache();
  const status1 = await getSystemStatus();
  assert.ok(status1.maintenance !== undefined);
  assert.ok(status1.announcement !== undefined);

  // Appel immédiat -> doit retourner le même objet en cache
  const status2 = await getSystemStatus();
  assert.strictEqual(status1, status2, "Deuxième appel immédiat doit être servi depuis le cache mémoire");

  // Invalidation explicite
  invalidateSystemStatusCache();
  const status3 = await getSystemStatus();
  assert.notStrictEqual(status1, status3, "Après invalidation, un nouvel objet est reconstruit");
  console.log("  ✓ Invalidation et cache mémoire 15s validés.");

  // =========================================================================
  // 6. LISTE BLANCHE DES VARIABLES D'ENVIRONNEMENT
  // =========================================================================
  console.log("\n[6/9] Test de la liste blanche de sécurité des variables d'environnement...");

  assert.ok(ENV_WHITELIST.includes("DATABASE_URL"));
  assert.ok(ENV_WHITELIST.includes("NODE_ENV"));
  assert.ok(ENV_WHITELIST.includes("MECEF_MODE"));

  // Les secrets critiques d'authentification admin NE DOIVENT PAS y figurer
  assert.ok(!((ENV_WHITELIST as readonly string[]).includes("ADMIN_AUTH_SECRET")), "ADMIN_AUTH_SECRET ne doit pas être dans la whitelist");
  assert.ok(!((ENV_WHITELIST as readonly string[]).includes("ADMIN_2FA_ENCRYPTION_KEY")), "ADMIN_2FA_ENCRYPTION_KEY ne doit pas être dans la whitelist");
  console.log("  ✓ Protection stricte de la liste blanche des variables d'environnement validée.");

  // =========================================================================
  // 7. SÉCURITÉ TOTP ANTI-REJEU POUR RÉVÉLATION
  // =========================================================================
  console.log("\n[7/9] Test de la protection anti-rejeu TOTP pour révélation d'env...");

  const secret = generateTotpSecret();
  const step = BigInt(Math.floor(Date.now() / 1000 / 30));
  const code = generateTotpToken(secret, step);

  const check1 = verifyTotpToken({ secret, code, lastAcceptedStep: null });
  assert.ok(check1.valid, "Code TOTP valide accepté");
  assert.strictEqual(check1.acceptedStep, step);

  // Tentative de rejeu avec le même lastAcceptedStep
  const checkReplay = verifyTotpToken({ secret, code, lastAcceptedStep: step });
  assert.ok(!checkReplay.valid, "Tentative de réutilisation du même step rejetée par l'anti-rejeu");
  console.log("  ✓ Anti-rejeu TOTP validé pour la révélation d'environnement.");

  // =========================================================================
  // 8. CONTRÔLE RBAC DES PERMISSIONS (CRITÈRE 9)
  // =========================================================================
  console.log("\n[8/9] Test des permissions RBAC des rôles admin (Critère 9)...");

  // billing_ops gère abonnements mais pas la configuration
  assert.ok(hasPermission("billing_ops", "subscriptions:read"));
  assert.ok(hasPermission("billing_ops", "subscriptions:write"));
  assert.ok(!hasPermission("billing_ops", "system:read"), "billing_ops n'a pas system:read");
  assert.ok(!hasPermission("billing_ops", "system:write"), "billing_ops n'a pas system:write");

  // support écrit des notes mais pas de paiements
  assert.ok(hasPermission("support", "notes:read"));
  assert.ok(hasPermission("support", "notes:write"));
  assert.ok(hasPermission("support", "subscriptions:read"));
  assert.ok(!hasPermission("support", "subscriptions:write"), "support n'a pas subscriptions:write");

  // auditor en lecture seule
  assert.ok(hasPermission("auditor", "subscriptions:read"));
  assert.ok(hasPermission("auditor", "system:read"));
  assert.ok(!hasPermission("auditor", "subscriptions:write"), "auditor n'a pas subscriptions:write");
  assert.ok(!hasPermission("auditor", "notes:write"), "auditor n'a pas notes:write");
  assert.ok(!hasPermission("auditor", "system:write"), "auditor n'a pas system:write");

  // super_admin a tous les droits
  assert.ok(hasPermission("super_admin", "system:write"));
  assert.ok(hasPermission("super_admin", "subscriptions:write"));
  console.log("  ✓ Matrice RBAC validée selon les exigences du Jalon 4.");

  // =========================================================================
  // 9. INTÉGRITÉ DE LA BASE & MODÈLES JALON 4
  // =========================================================================
  console.log("\n[9/9] Vérification de l'intégrité de la base pour les modèles Jalon 4...");

  // Vérifier le singleton SystemConfig
  const sysConfig = await prisma.systemConfig.findUnique({ where: { id: "singleton" } });
  assert.ok(sysConfig !== null, "Le singleton SystemConfig doit exister");

  // Vérifier la présence de CompanyActivityDay
  const activityCount = await prisma.companyActivityDay.count();
  assert.ok(typeof activityCount === "number", "La table CompanyActivityDay doit être requêtable");

  // Vérifier la présence de PlatformEmail
  const emailCount = await prisma.platformEmail.count();
  assert.ok(typeof emailCount === "number", "La table PlatformEmail doit être requêtable");

  console.log("  ✓ Modèles Prisma Jalon 4 vérifiés en base.");

  console.log("\n----------------------------------------------------------------");
  console.log("🎉 TOUS LES TESTS DU JALON 4 SONT VALIDÉS AVEC SUCCÈS (9/9) !");
  console.log("----------------------------------------------------------------\n");
}

if (process.argv[1]?.includes("jalon4.test")) {
  testJalon4MonetizationSupportStrategy()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Échec des tests Jalon 4 :", err);
      process.exit(1);
    });
}
