import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { CreateInvoiceSchema, RecordPaymentSchema } from "@/lib/validators";
import {
  generateInvoiceReference,
  generateSalesEntryLines,
  generateCreditNoteEntryLines,
  generatePaymentEntryLines,
  getTreasuryAccountForPaymentMethod,
} from "@/lib/accounting";
import { toMecefPrice, deriveTaxGroup, deriveAibRate } from "@/lib/mecef-mapping";

export function testCharacterizationInvoicesWeb(): boolean {
  // 1. Validation CreateInvoiceSchema (facture standard + avoir + proforma)
  const validInvoice = CreateInvoiceSchema.safeParse({
    type: "invoice",
    client_id: "cmi1234567890123456789012",
    issue_date: "2026-12-01",
    due_date: "2026-12-31",
    payment_method: "mobile_money_mtn",
    lines: [
      {
        description: "Prestation conseil",
        quantity: 2,
        unit_price: 50000,
        vat_rate: 18,
        tax_group: "B",
      },
    ],
  });
  assert.equal(validInvoice.success, true, "CreateInvoiceSchema doit accepter une facture valide");

  // 2. Exigence e-MECeF si statut normalized declare manuellement
  const invalidNormalized = CreateInvoiceSchema.safeParse({
    type: "invoice",
    client_id: "cmi1234567890123456789012",
    issue_date: "2026-12-01",
    due_date: "2026-12-31",
    mecef_status: "normalized",
    lines: [{ description: "Produit", quantity: 1, unit_price: 1000, vat_rate: 18 }],
  });
  assert.equal(invalidNormalized.success, false, "Une facture normalized exige code DGI et NIM");

  // 3. Validation RecordPaymentSchema avec Mobile Money Benin
  const validPayment = RecordPaymentSchema.safeParse({
    amount: 59000,
    payment_date: "2026-12-05",
    payment_method: "mobile_money_celtiis",
    reference: "TXN-CELTIIS-01",
  });
  assert.equal(validPayment.success, true, "RecordPaymentSchema doit accepter mobile_money_celtiis");

  // 4. References et ecritures SYSCOHADA
  assert.equal(generateInvoiceReference("FAC", 42, 2026), "FAC-2026-00042");
  assert.equal(generateInvoiceReference("AVO", 7, 2026), "AVO-2026-00007");
  assert.equal(generateInvoiceReference("DEV", 1, 2026), "DEV-2026-00001");

  const sales = generateSalesEntryLines({
    client_id: "cli_1",
    subtotal_ht: 100000,
    vat_amount: 18000,
    total_ttc: 118000,
    aib_amount: 1000,
    lines: [{ accounting_account: "706" }],
  });
  const salesDebit = sales.reduce((s, l) => s + l.debit, 0);
  const salesCredit = sales.reduce((s, l) => s + l.credit, 0);
  assert.equal(salesDebit, salesCredit, "Ecriture de vente avec AIB doit etre equilibree");
  assert.ok(sales.some((l) => l.account_code === "4471" && l.credit === 1000), "Compte AIB 4471 attendu");

  const creditNote = generateCreditNoteEntryLines({
    client_id: "cli_1",
    subtotal_ht: 50000,
    vat_amount: 9000,
    total_ttc: 59000,
    lines: [{ accounting_account: "706" }],
  });
  assert.equal(
    creditNote.reduce((s, l) => s + l.debit, 0),
    creditNote.reduce((s, l) => s + l.credit, 0),
    "Ecriture d'avoir doit etre equilibree"
  );

  // 5. Comptes de tresorerie par mode de paiement
  assert.equal(getTreasuryAccountForPaymentMethod("cash"), "571");
  assert.equal(getTreasuryAccountForPaymentMethod("check"), "511");
  assert.equal(getTreasuryAccountForPaymentMethod("mobile_money_mtn"), "585");
  assert.equal(getTreasuryAccountForPaymentMethod("mobile_money_moov"), "585");
  assert.equal(getTreasuryAccountForPaymentMethod("mobile_money_celtiis"), "585");
  assert.equal(getTreasuryAccountForPaymentMethod("bank_transfer"), "521");

  const paymentLines = generatePaymentEntryLines({
    amount: 25000,
    client_id: "cli_1",
    payment_method: "mobile_money_moov",
  });
  assert.equal(paymentLines[0]?.account_code, "585");
  assert.equal(paymentLines[1]?.account_code, "411");

  // 6. Mapping e-MECeF
  assert.equal(toMecefPrice(1000, 18), 1180);
  assert.equal(deriveTaxGroup(18, false, false), "B");
  assert.equal(deriveAibRate("3201987456123"), "rate_1");

  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  testCharacterizationInvoicesWeb();
  console.log("[PASS] Characterization: invoices-web");
}
