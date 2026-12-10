import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
  V1AccountCreateSchema,
  V1AccountBatchSchema,
  V1JournalEntryCreateSchema,
  SettingsFiscalPeriodCreateSchema,
  SettingsFiscalPeriodReopenSchema,
} from "@/lib/validators/api-v1";
import {
  calculateAccountBalance,
  calculateVatDue,
  calculateVatCredit,
  validateDoubleEntry,
} from "@/lib/accounting";

export function testUs3AccountingReporting(): boolean {
  // 1. Plan comptable SYSCOHADA (classes 1 a 8 uniquement)
  const accOk = V1AccountCreateSchema.safeParse({
    code: "7061",
    name: "Prestations digitales B2B",
    type: "revenue",
    parent_code: "706",
  });
  assert.equal(accOk.success, true);

  const accInvalidClass = V1AccountCreateSchema.safeParse({
    code: "999",
    name: "Classe invalide",
    type: "expense",
  });
  assert.equal(accInvalidClass.success, false, "Classe comptable hors 1..8 doit echouer");

  const accBatch = V1AccountBatchSchema.safeParse({
    items: [
      { code: "6241", name: "Maintenance logiciels", type: "expense" },
      { code: "4011", name: "Fournisseurs locaux", type: "liability" },
    ],
  });
  assert.equal(accBatch.success, true);

  // 2. Journal OD + equilibre partie double strict
  const odBalanced = V1JournalEntryCreateSchema.safeParse({
    external_ref: "ODOO-OD-2026-01",
    date: "2026-12-10",
    journal: "od",
    description: "Dotation amortissement materiel",
    auto_validate: true,
    lines: [
      { account_code: "681", debit: 125000, credit: 0 },
      { account_code: "284", debit: 0, credit: 125000 },
    ],
  });
  assert.equal(odBalanced.success, true, "Le journal od equilibre doit etre accepte");

  const odUnbalanced = V1JournalEntryCreateSchema.safeParse({
    date: "2026-12-10",
    journal: "od",
    description: "Ecriture OD desequilibree",
    lines: [
      { account_code: "681", debit: 125000, credit: 0 },
      { account_code: "284", debit: 0, credit: 120000 },
    ],
  });
  assert.equal(odUnbalanced.success, false, "Ecriture OD desequilibree doit echouer");

  const doubleCheck = validateDoubleEntry([
    { debit: 100000, credit: 0 },
    { debit: 0, credit: 95000 },
  ]);
  assert.equal(doubleCheck.isBalanced, false);
  assert.equal(doubleCheck.difference, 5000);

  // 3. Periodes fiscales (cloture / reouverture avec motif obligatoire)
  const fpValid = SettingsFiscalPeriodCreateSchema.safeParse({ year: 2026, month: 11 });
  assert.equal(fpValid.success, true);

  const fpAnnual = SettingsFiscalPeriodCreateSchema.safeParse({ year: 2025, month: 0 });
  assert.equal(fpAnnual.success, true);

  const reopenNoReason = SettingsFiscalPeriodReopenSchema.safeParse({ reason: "" });
  assert.equal(reopenNoReason.success, false, "Motif obligatoire pour reouverture de periode");

  const reopenOk = SettingsFiscalPeriodReopenSchema.safeParse({
    reason: "Correction facture fournisseur avant liasse DSF",
  });
  assert.equal(reopenOk.success, true);

  // 4. Soldes SYSCOHADA & Apercu TVA
  assert.equal(calculateAccountBalance("asset", 350000, 100000), 250000);
  assert.equal(calculateAccountBalance("revenue", 10000, 410000), 400000);
  assert.equal(calculateVatDue(360000, 120000), 240000);
  assert.equal(calculateVatCredit(120000, 360000), 240000);

  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  testUs3AccountingReporting();
  console.log("[PASS] US3: accounting-reporting");
}
