import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { SubscriptionPlan, SubscriptionStatus, BillingFrequency, Prisma } from "@prisma/client";

/**
 * Script idempotent de backfill des souscriptions pour toutes les entreprises existantes sans souscription.
 * Mode --dry-run par défaut pour prévisualiser les changements.
 * Utiliser --apply pour exécuter les écritures en base.
 */
async function backfillSubscriptions() {
  const isApply = process.argv.includes("--apply") || process.argv.includes("--execute");
  const mode = isApply ? "APPLICATION RÉELLE (--apply)" : "SIMULATION (--dry-run)";

  console.log("================================================================");
  console.log(`SCRIPT DE BACKFILL DES SOUSCRIPTIONS CEILOW — Mode: ${mode}`);
  console.log("================================================================\n");

  // Récupérer toutes les entreprises sans souscription
  const companiesWithoutSub = await prisma.company.findMany({
    where: {
      subscription: null,
    },
    select: {
      id: true,
      name: true,
      ifu: true,
      created_at: true,
      is_suspended: true,
    },
    orderBy: { created_at: "asc" },
  });

  const total = companiesWithoutSub.length;
  console.log(`Entreprises identifiées sans souscription : ${total}`);

  if (total === 0) {
    console.log("Toutes les entreprises possèdent déjà une souscription valide. Aucune action requise.");
    process.exit(0);
  }

  const now = new Date();
  const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

  let createdCount = 0;
  let trialingCount = 0;
  let activeFreeCount = 0;

  for (const comp of companiesWithoutSub) {
    const ageMs = now.getTime() - comp.created_at.getTime();
    const isWithinTrialPeriod = ageMs < FOURTEEN_DAYS_MS;

    let plan: SubscriptionPlan = SubscriptionPlan.gratuit;
    let status: SubscriptionStatus;
    let trialEndsAt: Date | null = null;
    let periodStart: Date = comp.created_at;
    let periodEnd: Date;
    const amountXof = new Prisma.Decimal(0);

    if (isWithinTrialPeriod) {
      status = SubscriptionStatus.trialing;
      trialEndsAt = new Date(comp.created_at.getTime() + FOURTEEN_DAYS_MS);
      periodEnd = trialEndsAt;
      trialingCount++;
    } else {
      status = SubscriptionStatus.active;
      periodEnd = new Date(now.getTime() + THIRTY_DAYS_MS);
      activeFreeCount++;
    }

    console.log(
      `  - Entreprise: ${comp.name} (#${comp.id.slice(0, 8)}) -> Plan: ${plan}, Statut: ${status}, Fin essai: ${
        trialEndsAt ? trialEndsAt.toISOString().slice(0, 10) : "N/A"
      }`
    );

    if (isApply) {
      await prisma.subscription.create({
        data: {
          company_id: comp.id,
          plan,
          status,
          billing_frequency: BillingFrequency.monthly,
          current_period_start: periodStart,
          current_period_end: periodEnd,
          trial_ends_at: trialEndsAt,
          amount_xof: amountXof,
          is_custom_price: false,
        },
      });
      createdCount++;
    }
  }

  console.log("\n----------------------------------------------------------------");
  console.log("RÉSUMÉ DU BACKFILL :");
  console.log(`Total traité : ${total}`);
  console.log(`Période d'essai en cours (trialing) : ${trialingCount}`);
  console.log(`Plan gratuit actif (active) : ${activeFreeCount}`);

  if (isApply) {
    console.log(`Souscriptions créées avec succès en base : ${createdCount}`);
  } else {
    console.log("Mode DRY-RUN : Aucune écriture effectuée. Pour appliquer, lancez avec le flag --apply.");
  }
  console.log("----------------------------------------------------------------\n");
}

backfillSubscriptions()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Erreur lors du backfill :", err);
    process.exit(1);
  });
