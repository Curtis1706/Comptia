import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
  V1InvoiceCreateSchema,
  V1InvoiceConvertSchema,
  V1PaymentCreateSchema,
  V1ThirdPartyCreateSchema,
  V1ThirdPartyBatchSchema,
} from "@/lib/validators/api-v1";
import {
  buildMecefInvoicePayload,
  generateSimulatedSecurityElements,
  toMecefPrice,
} from "@/lib/mecef";
import {
  computeInvoiceTotals,
  serializeInvoiceV1,
} from "@/lib/services/invoice.service";
import { InvoicePDF } from "@/lib/pdf-templates/InvoicePDF";

export async function testUs1InvoicingMecef(): Promise<boolean> {
  // 1. Validation Tiers + Client inline + Decimal(15,4)
  const tpValid = V1ThirdPartyCreateSchema.safeParse({
    external_ref: "KILI-CLI-001",
    name: "Boulangerie Kilimandjaro SARL",
    type: "client",
    ifu: "3202612345678",
    email: "factures@kilimandjaro.bj",
    phone: "+2290197112233",
  });
  assert.equal(tpValid.success, true, "Tiers Kilimandjaro valide requis");

  const batchTooLarge = V1ThirdPartyBatchSchema.safeParse({
    items: Array.from({ length: 101 }, (_, i) => ({
      name: `Client ${i}`,
      type: "client",
      email: `client${i}@exemple.bj`,
    })),
  });
  assert.equal(batchTooLarge.success, false, "Batch tiers limite strictement a 100");

  // 2. Facture avec client inline + quantite decimale 4 chiffres + Mobile Money
  const invPayload = V1InvoiceCreateSchema.safeParse({
    type: "invoice",
    external_ref: "KILI-POS-001",
    client: {
      external_ref: "CLI-POS-99",
      name: "Hotel Cotonou Bay",
      ifu: "3202699988877",
      email: "compta@cotonoubay.bj",
    },
    issue_date: "2026-12-10",
    due_date: "2026-12-20",
    payment_method: "mobile_money_mtn",
    aib_rate: "rate_1",
    auto_normalize: true,
    normalization_mode: "sync",
    lines: [
      {
        description: "Pain complet artisanal",
        quantity: 2.5,
        unit_price: 1200,
        tax_group: "B",
      },
    ],
  });
  assert.equal(invPayload.success, true, "Facture Kilimandjaro valide requise");

  // Rejet > 4 decimales
  const invTooManyDecimals = V1InvoiceCreateSchema.safeParse({
    type: "invoice",
    client_id: "cli_1",
    issue_date: "2026-12-10",
    due_date: "2026-12-10",
    lines: [
      {
        description: "Farine kg",
        quantity: 1.12345,
        unit_price: 500,
        tax_group: "B",
      },
    ],
  });
  assert.equal(invTooManyDecimals.success, false, "Plus de 4 decimales doit etre rejete");

  // 3. Avoir exigeant reference_invoice_id
  const creditMissingOrig = V1InvoiceCreateSchema.safeParse({
    type: "credit_note",
    client_id: "cli_1",
    issue_date: "2026-12-10",
    due_date: "2026-12-10",
    lines: [{ description: "Retour", quantity: 1, unit_price: 1000, tax_group: "B" }],
  });
  assert.equal(creditMissingOrig.success, false, "Avoir sans reference_invoice_id doit echouer");

  // 4. Conversion proforma & paiement Mobile Money MTN (montant entier XOF)
  const convertOk = V1InvoiceConvertSchema.safeParse({
    auto_normalize: true,
    normalization_mode: "async",
  });
  assert.equal(convertOk.success, true);

  const paymentFloat = V1PaymentCreateSchema.safeParse({
    amount: 1000.5,
    payment_date: "2026-12-10",
    payment_method: "mobile_money_mtn",
  });
  assert.equal(paymentFloat.success, false, "Montant paiement XOF doit etre un entier");

  const paymentInt = V1PaymentCreateSchema.safeParse({
    amount: 3540,
    payment_date: "2026-12-10",
    payment_method: "mobile_money_celtiis",
    reference: "MOMO-2026-1",
  });
  assert.equal(paymentInt.success, true);

  // 5. Construction payload DGI e-MECeF (Mobile Money -> MOBILEMONEY, FA -> reference)
  const mecefReq = buildMecefInvoicePayload(
    {
      reference: "AVO-2026-00001",
      type: "credit_note",
      total_ttc: 11800,
      aib_rate: "rate_1",
      mecef_original_ref: "TEST-1111-2222-3333-4444-5555",
      payment_method: "mobile_money_mtn",
      lines: [
        { description: "Viennoiserie", unit_price: 10000, quantity: 1, vat_rate: 18, tax_group: "B" },
      ],
      client: { name: "Hotel Cotonou Bay", ifu: "3202699988877" },
    },
    "3202611111111"
  );
  assert.equal(mecefReq.type, "FA");
  assert.equal(mecefReq.reference, "TEST-1111-2222-3333-4444-5555");
  assert.equal(mecefReq.aib, "A");
  assert.equal(mecefReq.payment?.[0]?.name, "MOBILEMONEY");

  // 6. Elements de securite simules Sandbox + serialization + filigrane PDF
  const sim = await generateSimulatedSecurityElements({
    invoice: { type: "invoice", total_ttc: 11800 },
    nim: "TS01000001",
    ifu: "3202611111111",
    verificationUrl: "https://developper.impots.bj/sygmef-test/verification",
  });
  assert.match(sim.codeMECeFDGI, /^[A-Z0-9]{4}(-[A-Z0-9]{4}){5}$/);
  assert.ok(sim.qrCode.startsWith("data:image/png;base64,"));

  const serialized = serializeInvoiceV1({
    id: "inv_1",
    reference: "FAC-2026-00001",
    type: "invoice",
    status: "sent",
    client_id: "cli_1",
    issue_date: new Date(),
    due_date: new Date(),
    subtotal_ht: 10000,
    vat_amount: 1800,
    aib_rate: "none",
    aib_amount: 0,
    tourist_tax_amount: 0,
    total_ttc: 11800,
    mecef_state: "confirmed",
    mecef_status: "normalized",
    mecef_dgi_code: sim.codeMECeFDGI,
    mecef_nim: sim.nim,
    company: { is_sandbox_tenant: true },
    payments: [{ amount: 5000 }],
    lines: [],
    created_at: new Date(),
    updated_at: new Date(),
  });
  assert.equal(serialized.currency, "XOF");
  assert.equal(serialized.is_sandbox, true);
  assert.equal(serialized.amount_paid, 5000);
  assert.equal(serialized.amount_due, 6800);

  const pdfEl = InvoicePDF({
    invoice: serialized,
    company: { name: "Kilimandjaro", ifu: "3202611111111", is_sandbox_tenant: true },
    isSandbox: true,
  });
  const pdfJson = JSON.stringify(pdfEl);
  assert.ok(
    pdfJson.includes("SIMULATION - SANS VALEUR FISCALE"),
    "Le filigrane Sandbox doit figurer dans le PDF"
  );

  // Même si isSandbox=false, un code SIM1-... doit toujours déclencher le filigrane SIMULATION
  const simCodePdfEl = InvoicePDF({
    invoice: { ...serialized, mecef_dgi_code: "SIM1-AAAA-BBBB-CCCC-DDDD-EEEE" },
    company: { name: "Client Live", ifu: "3202611111111", is_sandbox_tenant: false },
    isSandbox: false,
  });
  assert.ok(
    JSON.stringify(simCodePdfEl).includes("SIMULATION - SANS VALEUR FISCALE"),
    "Un code SIM1- doit toujours afficher le filigrane SIMULATION dans le PDF"
  );

  // 7. Mode prix TTC natif (cas Djolio: 1 000 FCFA exact + balayage complet 500..2000 FCFA)
  const ttcInvoiceValid = V1InvoiceCreateSchema.safeParse({
    type: "invoice",
    price_mode: "tax_inclusive",
    client: {
      name: "Client Livraison Djolio",
      phone: "+2290197001122",
    },
    issue_date: "2026-12-22",
    due_date: "2026-12-22",
    lines: [
      {
        description: "Livraison Cotonou",
        quantity: 1,
        unit_price: 1000,
        tax_group: "B",
      },
    ],
  });
  assert.equal(ttcInvoiceValid.success, true, "Facture TTC sans email client doit etre valide");

  const ttcLineExplicitValid = V1InvoiceCreateSchema.safeParse({
    type: "invoice",
    client: {
      name: "Client Sans Email",
      email: "",
      phone: "+2290197001122",
    },
    issue_date: "2026-12-22",
    due_date: "2026-12-22",
    lines: [
      {
        description: "Livraison Express",
        quantity: 1,
        unit_price_ttc: 1000,
        tax_group: "B",
      },
    ],
  });
  assert.equal(ttcLineExplicitValid.success, true, "unit_price_ttc + email vide doit etre valide");

  const ttcBothRejected = V1InvoiceCreateSchema.safeParse({
    type: "invoice",
    client_id: "cli_1",
    issue_date: "2026-12-22",
    due_date: "2026-12-22",
    lines: [
      {
        description: "Ambigu",
        quantity: 1,
        unit_price: 847,
        unit_price_ttc: 1000,
        tax_group: "B",
      },
    ],
  });
  assert.equal(ttcBothRejected.success, false, "Fournir unit_price et unit_price_ttc ensemble doit echouer");

  const djolio1000 = computeInvoiceTotals(
    [{ description: "Livraison", quantity: 1, unit_price: 1000, tax_group: "B" }],
    false,
    "none",
    undefined,
    0,
    "tax_inclusive"
  );
  assert.equal(djolio1000.total_ttc, 1000, "1 000 F TTC doit rester exactement 1 000 F TTC");
  assert.equal(djolio1000.subtotal_ht, 847, "HT derive de 1 000 F a 18% doit valoir 847 F");
  assert.equal(djolio1000.vat_amount, 153, "TVA derivee de 1 000 F a 18% doit valoir 153 F");
  assert.equal(
    toMecefPrice(djolio1000.processedLines[0].unit_price, 18),
    1000,
    "Le prix transmis a e-MECeF doit valoir exactement 1 000 F"
  );

  // Verification exhaustive sur tous les entiers 500..2000 FCFA (zero saut 1/7)
  for (let exactTtc = 500; exactTtc <= 2000; exactTtc++) {
    const res = computeInvoiceTotals(
      [{ description: "Article", quantity: 1, unit_price_ttc: exactTtc, tax_group: "B" }],
      false
    );
    assert.equal(res.total_ttc, exactTtc, `TTC exact attendu pour ${exactTtc}`);
    assert.equal(res.subtotal_ht + res.vat_amount, exactTtc, `HT + TVA === TTC pour ${exactTtc}`);
    assert.equal(
      toMecefPrice(res.processedLines[0].unit_price, 18),
      exactTtc,
      `Prix DGI e-MECeF exact pour ${exactTtc}`
    );
  }

  // Panier multi-lignes TTC (2 x 1 000 F = 2 000 F -> aligne DGI hab=1695, vab=305)
  const multiLineTtc = computeInvoiceTotals(
    [
      { description: "Livraison 1", quantity: 1, unit_price: 1000, tax_group: "B" },
      { description: "Livraison 2", quantity: 1, unit_price: 1000, tax_group: "B" },
    ],
    false,
    "none",
    undefined,
    0,
    "tax_inclusive"
  );
  assert.equal(multiLineTtc.total_ttc, 2000);
  assert.equal(multiLineTtc.subtotal_ht, 1695);
  assert.equal(multiLineTtc.vat_amount, 305);

  // 8. Tiers sans email (telephone seul) + rejet email invalide non vide
  const tpPhoneOnly = V1ThirdPartyCreateSchema.safeParse({
    name: "Koffi Mensah",
    type: "client",
    phone: "+2290197223344",
  });
  assert.equal(tpPhoneOnly.success, true, "Tiers client sans email avec telephone seul doit reussir");

  const tpInvalidEmail = V1ThirdPartyCreateSchema.safeParse({
    name: "Koffi Mensah",
    type: "client",
    email: "pas-un-email",
  });
  assert.equal(tpInvalidEmail.success, false, "Un email non vide mais invalide doit etre rejete");

  const mecefPhoneOnly = buildMecefInvoicePayload(
    {
      reference: "FAC-2026-00099",
      type: "invoice",
      total_ttc: 1000,
      payment_method: "mobile_money_mtn",
      lines: [
        {
          description: "Livraison",
          unit_price: djolio1000.processedLines[0].unit_price,
          quantity: 1,
          vat_rate: 18,
          tax_group: "B",
        },
      ],
      client: { name: "Koffi Mensah", phone: "+2290197223344", email: "" },
    },
    "3202611111111"
  );
  assert.equal(mecefPhoneOnly.items[0].price, 1000, "DGI recoit exactement 1 000 F TTC");
  assert.equal(mecefPhoneOnly.client?.contact, "+2290197223344", "DGI recoit le telephone en contact");

  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  testUs1InvoicingMecef()
    .then(() => console.log("[PASS] US1: invoicing-mecef"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
