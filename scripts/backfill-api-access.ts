/**
 * Script idempotent de reprise des acces API Production existants (FR-019).
 * Execution : npx tsx --env-file=.env scripts/backfill-api-access.ts
 *
 * Regle :
 * - Toute entreprise reelle (is_sandbox_tenant = false) possedant au moins une ApiKey live non revoquee
 *   OU un PartnerCompanyLink actif recoit une ApiAccessSubscription en statut `approved` et `active`
 *   avec une periode initiale de 30 jours afin qu'aucun pilote en cours ne soit coupe.
 * - Toutes les autres entreprises conservent l'etat `none` (Production verrouillee sur demande).
 */
import { prisma } from "../src/lib/prisma";
import {
  addDays,
  DEFAULT_ANNUAL_FEE_XOF,
  DEFAULT_INCLUDED_MONTHLY_INVOICES,
  DEFAULT_MONTHLY_FEE_XOF,
  DEFAULT_OVERAGE_UNIT_FEE_XOF,
  DEFAULT_SANDBOX_DAILY_LIMIT,
} from "../src/lib/services/api-access.service";

async function main() {
  const now = new Date();
  const periodEnd = addDays(now, 30);

  const companies = await prisma.company.findMany({
    where: {
      is_sandbox_tenant: false,
      OR: [
        { api_keys_owned: { some: { environment: "live", revoked_at: null } } },
        { partner_links: { some: { status: "active", revoked_at: null } } },
      ],
    },
    select: {
      id: true,
      name: true,
      ifu: true,
      api_access_subscription: { select: { id: true, access_status: true } },
      partner_links: {
        where: { status: "active", revoked_at: null },
        orderBy: { created_at: "asc" },
        take: 1,
        select: { partner_app_id: true },
      },
    },
  });

  let created = 0;
  let skipped = 0;

  for (const company of companies) {
    if (company.api_access_subscription) {
      skipped++;
      continue;
    }

    const partnerLink = company.partner_links[0] ?? null;

    await prisma.apiAccessSubscription.create({
      data: {
        company_id: company.id,
        access_status: "approved",
        billing_status: "active",
        billing_mode: partnerLink ? "partner" : "direct",
        partner_app_id: partnerLink?.partner_app_id ?? null,
        billing_frequency: "monthly",
        monthly_fee_xof: DEFAULT_MONTHLY_FEE_XOF,
        annual_fee_xof: DEFAULT_ANNUAL_FEE_XOF,
        included_monthly_invoices: DEFAULT_INCLUDED_MONTHLY_INVOICES,
        overage_unit_fee_xof: DEFAULT_OVERAGE_UNIT_FEE_XOF,
        sandbox_daily_limit: DEFAULT_SANDBOX_DAILY_LIMIT,
        production_enabled_at: now,
        current_period_start: now,
        current_period_end: periodEnd,
        decision_reason: "Reprise automatique compte API actif existant (FR-019)",
      },
    });

    created++;
    console.log(
      `[backfill-api-access] Migre : ${company.name} (${company.ifu}) -> approved/active (30j)`
    );
  }

  console.log(
    `BACKFILL_COMPLETE: ${created} entreprise(s) migree(s), ${skipped} deja configuree(s), ${companies.length} analysee(s).`
  );
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("[backfill-api-access] Erreur :", err);
  process.exit(1);
});
