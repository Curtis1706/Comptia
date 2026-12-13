import assert from "node:assert/strict";
import { prisma } from "@/lib/prisma";
import { verifyDgiTokenAgainstIfu, generateSimulatedSecurityElements } from "@/lib/mecef";
import { InvoiceService } from "@/lib/services/invoice.service";
import { PdfService } from "@/lib/services/pdf.service";
import { ApiPublicLinkService } from "@/lib/services/api-public-link.service";

async function main() {
  // 1. Verifier tables & colonnes 004 sur Coolify PostgreSQL
  const tables = await prisma.$queryRaw<Array<{ table_name: string }>>`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN ('ApiFiscalProfile', 'ApiInvoicePublicLink', 'ApiProfileMonthlyUsage')
    ORDER BY table_name
  `;
  assert.deepEqual(
    tables.map((t) => t.table_name),
    ["ApiFiscalProfile", "ApiInvoicePublicLink", "ApiProfileMonthlyUsage"]
  );

  const cols = await prisma.$queryRaw<Array<{ table_name: string; column_name: string }>>`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND (
        (table_name = 'ApiKey' AND column_name = 'fiscal_profile_id')
        OR (table_name = 'Invoice' AND column_name IN ('fiscal_profile_id', 'branch_name', 'operator_name', 'mecef_qr_raw', 'is_web_accounting_synced'))
        OR (table_name = 'ApiPaymentProof' AND column_name = 'fiscal_profile_id')
      )
  `;
  assert.equal(cols.length, 7, `Attendu 7 nouvelles colonnes, trouve ${cols.length}`);
  console.log("CHECK_1_SCHEMA_OK", { tables: tables.length, cols: cols.length });

  // 2. Verifier MECEF_IFU_MISMATCH + remediation_steps
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({ status: true, ifu: "3209999999999", nim: "IN01009999" }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    )) as typeof fetch;

  let mismatchCaught: any = null;
  try {
    await verifyDgiTokenAgainstIfu({
      token: "dummy-jwt-token",
      mode: "sandbox",
      expectedIfu: "3201111111111",
    });
  } catch (err) {
    mismatchCaught = err;
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.ok(mismatchCaught, "Un mismatch IFU doit lever une erreur");
  assert.equal(mismatchCaught.code, "MECEF_IFU_MISMATCH");
  assert.ok(
    Array.isArray(mismatchCaught.details?.remediation_steps) &&
      mismatchCaught.details.remediation_steps.length >= 2
  );
  console.log("CHECK_2_IFU_MISMATCH_OK", {
    code: mismatchCaught.code,
    steps: mismatchCaught.details.remediation_steps.length,
  });

  // 3-5. Test E2E isole avec nettoyage strict en base Coolify
  const stamp = Date.now();
  const ownerIfu = `9${String(stamp).slice(-12).padStart(12, "0")}`;
  const sandboxCompanyId = `e2e_sb_${stamp}`;
  const liveOwnerId = `e2e_owner_${stamp}`;
  const profileAId = `e2e_profa_${stamp}`;
  const profileBId = `e2e_profb_${stamp}`;

  try {
    await prisma.company.create({
      data: {
        id: sandboxCompanyId,
        name: `E2E Sandbox ${stamp}`,
        ifu: ownerIfu,
        email: `sb-${stamp}@ceilow.test`,
        country: "Benin",
        tax_regime: "reel",
        is_sandbox_tenant: true,
      },
    });

    await prisma.company.create({
      data: {
        id: liveOwnerId,
        name: `E2E Owner ${stamp}`,
        ifu: ownerIfu,
        email: `owner-${stamp}@ceilow.test`,
        country: "Benin",
        tax_regime: "reel",
        is_sandbox_tenant: false,
      },
    });

    await prisma.apiFiscalProfile.createMany({
      data: [
        {
          id: profileAId,
          owner_company_id: liveOwnerId,
          profile_type: "establishment",
          name: "E2E Etablissement A",
          branch_name: "Boutique Cotonou",
          ifu: "3202222222222",
          tax_regime: "reel",
          mecef_mode: "sandbox",
          mecef_token_source: "dedicated",
          sync_to_web_accounting: false,
          billing_status: "active",
          is_active: true,
        },
        {
          id: profileBId,
          owner_company_id: liveOwnerId,
          profile_type: "establishment",
          name: "E2E Etablissement B",
          branch_name: "Boutique Calavi",
          ifu: "3203333333333",
          tax_regime: "reel",
          mecef_mode: "sandbox",
          mecef_token_source: "dedicated",
          sync_to_web_accounting: false,
          billing_status: "active",
          is_active: true,
        },
      ],
    });

    // Verifier simulateur pur + QR brut
    const sim = await generateSimulatedSecurityElements({
      invoice: { type: "invoice", total_ttc: 2360 },
      nim: "TS01000001",
      ifu: ownerIfu,
      verificationUrl: "https://developper.impots.bj/sygmef-test/Verification",
    });
    assert.ok(sim.codeMECeFDGI.startsWith("SIM1-"));
    assert.ok(sim.qrCodeRaw?.includes(ownerIfu));

    // Creer et normaliser une facture Sandbox avec branch_name et operator_name
    const sbCreated = await InvoiceService.create(
      {
        companyId: sandboxCompanyId,
        environment: "test",
        actorType: "user",
      },
      {
        type: "invoice",
        client: { name: "Client E2E", email: "e2e@ceilow.test" },
        issue_date: new Date(),
        due_date: new Date(Date.now() + 86400000),
        lines: [{ description: "Produit test", quantity: 1, unit_price: 2000, vat_rate: 18, tax_group: "B" }],
        payment_method: "cash",
        branch_name: "Caisse E2E 1",
        operator_name: "Caissier Jean",
        auto_normalize: true,
        normalization_mode: "sync",
      },
      { createDraftAccountingEntryImmediately: false, requireCompanyMecefTokenInLive: false }
    );
    assert.ok(sbCreated.invoice.mecef_dgi_code?.startsWith("SIM1-"));
    assert.ok(sbCreated.invoice.mecef_qr_raw);

    const [pdf80, pdf58, pdfA4] = await Promise.all([
      PdfService.getOrGenerateInvoicePdf(sandboxCompanyId, sbCreated.invoice.id, "ticket"),
      PdfService.getOrGenerateInvoicePdf(sandboxCompanyId, sbCreated.invoice.id, "ticket58"),
      PdfService.getOrGenerateInvoicePdf(sandboxCompanyId, sbCreated.invoice.id, "a4"),
    ]);
    assert.ok(pdf80.buffer.length > 1000 && pdf58.buffer.length > 1000 && pdfA4.buffer.length > 1000);
    console.log("CHECK_3_SANDBOX_PDFS_OK", {
      ticket80: pdf80.buffer.length,
      ticket58: pdf58.buffer.length,
      a4: pdfA4.buffer.length,
    });

    // Test liens publics temporaires : create -> resolve -> revoke -> expired
    const pub = await ApiPublicLinkService.createLink({
      companyId: sandboxCompanyId,
      invoiceId: sbCreated.invoice.id,
      format: "ticket58",
      expiresInMinutes: 60,
    });
    const pubToken = pub.url.split("/").pop() || "";
    const resolvedActive = await ApiPublicLinkService.resolveValidLink(pubToken);
    assert.equal(resolvedActive.status, "ok");
    if (resolvedActive.status === "ok") {
      assert.equal(resolvedActive.defaultFormat, "ticket58");
    }
    await ApiPublicLinkService.revokeLink({
      companyId: sandboxCompanyId,
      invoiceId: sbCreated.invoice.id,
      linkId: pub.link_id,
    });
    const resolvedAfterRevoke = await ApiPublicLinkService.resolveValidLink(pubToken);
    assert.equal(resolvedAfterRevoke.status, "expired");
    console.log("CHECK_4_PUBLIC_LINK_LIFECYCLE_OK");

    // Test isolation C1 + FR-013 (is_web_accounting_synced=false si IFU etranger)
    const liveForeignCreated = await InvoiceService.create(
      {
        companyId: liveOwnerId,
        environment: "live",
        actorType: "api_key",
        fiscalProfileId: profileAId,
      },
      {
        type: "invoice",
        client: { name: "Client Profil A", email: "a@ceilow.test" },
        issue_date: new Date(),
        due_date: new Date(Date.now() + 86400000),
        lines: [{ description: "Article A", quantity: 1, unit_price: 5000, vat_rate: 18, tax_group: "B" }],
        payment_method: "cash",
        auto_normalize: false,
      },
      { createDraftAccountingEntryImmediately: false }
    );
    assert.equal(liveForeignCreated.invoice.fiscal_profile_id, profileAId);
    assert.equal(liveForeignCreated.invoice.is_web_accounting_synced, false);

    let crossProfileBlocked = false;
    try {
      await InvoiceService.getById(liveOwnerId, liveForeignCreated.invoice.id, profileBId);
    } catch (err: any) {
      if (err?.status === 404) crossProfileBlocked = true;
    }
    assert.ok(crossProfileBlocked, "C1 isolation doit rejeter l'acces depuis un autre profil");

    const webVisible = await InvoiceService.list({
      companyId: liveOwnerId,
      onlyWebSynced: true,
    });
    assert.ok(!webVisible.items.some((it: any) => it.id === liveForeignCreated.invoice.id));
    console.log("CHECK_5_ISOLATION_C1_FR013_OK");
  } finally {
    await prisma.apiInvoicePublicLink.deleteMany({
      where: { company_id: { startsWith: "e2e_" } },
    });
    await prisma.mecefLog.deleteMany({
      where: { company_id: { startsWith: "e2e_" } },
    });
    await prisma.auditLog.deleteMany({
      where: { company_id: { startsWith: "e2e_" } },
    });
    await prisma.journalLine.deleteMany({
      where: { company_id: { startsWith: "e2e_" } },
    });
    await prisma.journalEntry.deleteMany({
      where: { company_id: { startsWith: "e2e_" } },
    });
    await prisma.invoice.deleteMany({
      where: { company_id: { startsWith: "e2e_" } },
    });
    await prisma.thirdParty.deleteMany({
      where: { company_id: { startsWith: "e2e_" } },
    });
    await prisma.account.deleteMany({
      where: { company_id: { startsWith: "e2e_" } },
    });
    await prisma.fiscalPeriod.deleteMany({
      where: { company_id: { startsWith: "e2e_" } },
    });
    await prisma.apiFiscalProfile.deleteMany({
      where: { owner_company_id: { startsWith: "e2e_" } },
    });
    await prisma.company.deleteMany({
      where: { id: { startsWith: "e2e_" } },
    });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("E2E_FAILED:", err);
  process.exit(1);
});
