import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
  validateDoubleEntry,
  calculateAccountBalance,
  calculateVatDue,
  calculateVatCredit,
  getJournalForPaymentMethod,
} from "@/lib/accounting";
import { CreateJournalEntrySchema, CreateThirdPartySchema } from "@/lib/validators";

export function testCharacterizationAccountingThirdPartiesWeb(): boolean {
  // 1. Validation partie double
  const balanced = validateDoubleEntry([
    { debit: 150000, credit: 0 },
    { debit: 0, credit: 150000 },
  ]);
  assert.equal(balanced.isValid, true);
  assert.equal(balanced.isBalanced, true);
  assert.equal(balanced.difference, 0);

  const unbalanced = validateDoubleEntry([
    { debit: 150000, credit: 0 },
    { debit: 0, credit: 140000 },
  ]);
  assert.equal(unbalanced.isValid, false);
  assert.equal(unbalanced.isBalanced, false);
  assert.equal(unbalanced.difference, 10000);

  const zeroEntry = validateDoubleEntry([
    { debit: 0, credit: 0 },
    { debit: 0, credit: 0 },
  ]);
  assert.equal(zeroEntry.isValid, false);
  assert.equal(zeroEntry.isNonZero, false);

  // 2. Schéma Zod écriture comptable
  const validEntry = CreateJournalEntrySchema.safeParse({
    date: "2026-12-10",
    reference: "BQ-2026-00001",
    description: "Virement fournisseur",
    journal: "bank",
    lines: [
      { account_code: "401", debit: 100000, credit: 0 },
      { account_code: "521", debit: 0, credit: 100000 },
    ],
  });
  assert.equal(validEntry.success, true);

  const badEntry = CreateJournalEntrySchema.safeParse({
    date: "2026-12-10",
    reference: "BQ-2026-00002",
    description: "Ecriture desequilibree",
    journal: "bank",
    lines: [
      { account_code: "401", debit: 100000, credit: 0 },
      { account_code: "521", debit: 0, credit: 90000 },
    ],
  });
  assert.equal(badEntry.success, false);

  // 3. Schéma Zod Tiers
  const validThirdParty = CreateThirdPartySchema.safeParse({
    name: "Societe Kilimandjaro SARL",
    type: "client",
    ifu: "3202612345678",
    email: "compta@kilimandjaro.bj",
    phone: "+2290197000000",
    country: "Bénin",
  });
  assert.equal(validThirdParty.success, true);

  // 4. Soldes & TVA
  assert.equal(calculateAccountBalance("asset", 200000, 50000), 150000);
  assert.equal(calculateAccountBalance("liability", 20000, 100000), 80000);
  assert.equal(calculateVatDue(180000, 100000), 80000);
  assert.equal(calculateVatDue(50000, 100000), 0);
  assert.equal(calculateVatCredit(50000, 100000), 50000);
  assert.equal(getJournalForPaymentMethod("cash"), "cash");
  assert.equal(getJournalForPaymentMethod("mobile_money_mtn"), "bank");

  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  testCharacterizationAccountingThirdPartiesWeb();
  console.log("[PASS] Characterization: accounting-third-parties-web");
}
