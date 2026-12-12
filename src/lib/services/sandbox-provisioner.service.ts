import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { seedAccountsForCompany } from "@/lib/syscohada-seed";
import { logger } from "@/lib/observability/logger";

export interface SandboxResetSummary {
  sandbox_company_id: string;
  deleted_invoices: number;
  deleted_third_parties: number;
  deleted_journal_entries: number;
  deleted_logs: number;
  reseeded_accounts: number;
}

/**
 * Retourne (ou cree de maniere idempotente) l'entreprise fantome Sandbox rattachee
 * a l'entreprise reelle `liveCompanyId`. Toutes les donnees Sandbox vivent dans
 * ce tenant isole (is_sandbox_tenant = true) sans jamais toucher aux ecritures Live.
 */
export async function getOrCreateSandboxCompany(liveCompanyId: string) {
  const existing = await prisma.company.findUnique({
    where: { parent_company_id: liveCompanyId },
  });
  if (existing) {
    return existing;
  }

  const liveCompany = await prisma.company.findUnique({
    where: { id: liveCompanyId },
  });
  if (!liveCompany) {
    throw new Error("Entreprise parente introuvable pour le provisionnement Sandbox");
  }
  if (liveCompany.is_sandbox_tenant) {
    return liveCompany;
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const again = await tx.company.findUnique({
        where: { parent_company_id: liveCompanyId },
      });
      if (again) return again;

      const sandbox = await tx.company.create({
        data: {
          name: `${liveCompany.name} (Sandbox)`,
          ifu: liveCompany.ifu,
          rccm: liveCompany.rccm,
          type: liveCompany.type,
          tax_regime: liveCompany.tax_regime,
          sector: liveCompany.sector,
          address: liveCompany.address,
          postal_code: liveCompany.postal_code,
          city: liveCompany.city,
          country: liveCompany.country,
          currency: liveCompany.currency,
          phone: liveCompany.phone,
          email: liveCompany.email,
          website: liveCompany.website,
          logo_url: liveCompany.logo_url,
          fiscal_year_end: liveCompany.fiscal_year_end,
          is_sandbox_tenant: true,
          parent_company_id: liveCompany.id,
          mecef_mode_override: "sandbox",
        },
      });

      await seedAccountsForCompany(tx, sandbox.id);

      logger.info("sandbox.provisioned", {
        live_company_id: liveCompanyId,
        sandbox_company_id: sandbox.id,
      });

      return sandbox;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const createdByConcurrent = await prisma.company.findUnique({
        where: { parent_company_id: liveCompanyId },
      });
      if (createdByConcurrent) return createdByConcurrent;
    }
    throw err;
  }
}

/**
 * Reinitialise integralement le tenant Sandbox fantome sans affecter la Production.
 */
export async function resetSandboxCompany(liveCompanyId: string): Promise<SandboxResetSummary> {
  const sandbox = await getOrCreateSandboxCompany(liveCompanyId);

  return prisma.$transaction(async (tx) => {
    const [
      delPayments,
      delInvoices,
      delEntries,
      delThirdParties,
      delCounters,
      delIdempotency,
      delLogs,
      delWebhookDeliveries,
      delPeriods,
    ] = await Promise.all([
      tx.invoicePayment.deleteMany({ where: { company_id: sandbox.id } }),
      tx.invoice.deleteMany({ where: { company_id: sandbox.id } }),
      tx.journalEntry.deleteMany({ where: { company_id: sandbox.id } }),
      tx.thirdParty.deleteMany({ where: { company_id: sandbox.id } }),
      tx.sequenceCounter.deleteMany({ where: { company_id: sandbox.id } }),
      tx.idempotencyRecord.deleteMany({ where: { company_id: sandbox.id } }),
      tx.mecefLog.deleteMany({ where: { company_id: sandbox.id } }),
      tx.webhookDelivery.deleteMany({ where: { company_id: sandbox.id } }),
      tx.fiscalPeriod.deleteMany({ where: { company_id: sandbox.id } }),
    ]);

    void delPayments;
    void delCounters;
    void delIdempotency;
    void delWebhookDeliveries;
    void delPeriods;

    await tx.account.deleteMany({ where: { company_id: sandbox.id } });
    const seeded = await seedAccountsForCompany(tx, sandbox.id);

    await tx.company.update({
      where: { id: sandbox.id },
      data: { updated_at: new Date() },
    });

    return {
      sandbox_company_id: sandbox.id,
      deleted_invoices: delInvoices.count,
      deleted_third_parties: delThirdParties.count,
      deleted_journal_entries: delEntries.count,
      deleted_logs: delLogs.count,
      reseeded_accounts: seeded.count,
    };
  });
}

/**
 * Purge les donnees de tenants Sandbox inactifs depuis plus de `inactivityDays` jours.
 */
export async function purgeInactiveSandboxes(inactivityDays = 45): Promise<number> {
  const cutoff = new Date(Date.now() - inactivityDays * 24 * 60 * 60 * 1000);
  const staleSandboxes = await prisma.company.findMany({
    where: {
      is_sandbox_tenant: true,
      updated_at: { lt: cutoff },
      invoices: {
        none: {
          created_at: { gte: cutoff },
        },
      },
    },
    select: { id: true, parent_company_id: true },
    take: 20,
  });

  let purged = 0;
  for (const sb of staleSandboxes) {
    if (sb.parent_company_id) {
      await resetSandboxCompany(sb.parent_company_id).catch((err) => {
        logger.warn("sandbox.auto_purge_failed", {
          sandbox_id: sb.id,
          reason: err instanceof Error ? err.message : String(err),
        });
      });
      purged++;
    }
  }
  return purged;
}
