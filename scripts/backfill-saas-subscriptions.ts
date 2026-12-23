import { prisma } from "@/lib/prisma";
import { SAAS_TRIAL_DAYS, PLAN_CAPABILITIES } from "@/constants/subscription-plans";

/**
 * Script idempotent de rattrapage des entreprises live existantes sans fiche Subscription.
 * Attribue par defaut un essai Pro de 14 jours a compter du lancement (Q3 Option A).
 *
 * Usage :
 *   npx tsx --env-file=.env scripts/backfill-saas-subscriptions.ts --dry-run
 *   npx tsx --env-file=.env scripts/backfill-saas-subscriptions.ts
 */
async function main() {
  const isDryRun = process.argv.includes("--dry-run");
  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + SAAS_TRIAL_DAYS * 24 * 60 * 60 * 1000);

  const companies = await prisma.company.findMany({
    where: {
      is_sandbox_tenant: false,
      subscription: { is: null },
    },
    select: {
      id: true,
      name: true,
      ifu: true,
      created_at: true,
    },
    orderBy: { created_at: "asc" },
  });

  console.log(
    `[backfill-saas-subscriptions] mode=${isDryRun ? "DRY_RUN" : "APPLY"} candidates=${companies.length}`
  );

  if (companies.length === 0) {
    console.log("BACKFILL_SAAS_COMPLETE: 0 entreprise(s) a rattraper.");
    return;
  }

  let migrated = 0;

  for (const company of companies) {
    const cleanIfu = (company.ifu || "").replace(/\s+/g, "").trim();

    if (isDryRun) {
      console.log(
        `  [DRY-RUN] ${company.name} (${company.id}, IFU=${cleanIfu || "N/A"}) -> pro / trialing jusqu'au ${trialEndsAt.toISOString()}`
      );
      migrated++;
      continue;
    }

    await prisma.$transaction(async (tx) => {
      const existing = await tx.subscription.findUnique({
        where: { company_id: company.id },
        select: { id: true },
      });
      if (existing) return;

      const sub = await tx.subscription.create({
        data: {
          company_id: company.id,
          plan: "pro",
          status: "trialing",
          billing_frequency: "monthly",
          current_period_start: now,
          current_period_end: trialEndsAt,
          trial_ends_at: trialEndsAt,
          amount_xof: PLAN_CAPABILITIES.pro.monthlyPriceXof,
          is_custom_price: false,
        },
      });

      if (cleanIfu) {
        await tx.saasIfuTrialRegistry.upsert({
          where: { ifu: cleanIfu },
          create: {
            ifu: cleanIfu,
            first_company_id: company.id,
            first_subscription_id: sub.id,
            trial_started_at: now,
            trial_ends_at: trialEndsAt,
          },
          update: {},
        });
      }
    });

    migrated++;
  }

  console.log(`BACKFILL_SAAS_COMPLETE: ${migrated} entreprise(s) migree(s).`);
}

main()
  .catch((err) => {
    console.error("[backfill-saas-subscriptions] Erreur :", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
