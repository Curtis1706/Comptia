import type { ApiEnvironment, JournalType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  calculateAccountBalance,
  calculateVatForPeriod,
  generateCreditNoteEntryLines,
  generatePaymentEntryLines,
  generateSalesEntryLines,
  getJournalForPaymentMethod,
  toNumber,
  validateDoubleEntry,
} from "@/lib/accounting";
import { nextFormattedReference } from "@/lib/sequence";
import { logAction } from "@/lib/audit";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { enqueueWebhookEvent, triggerWebhookDispatchAfterCommit } from "@/lib/services/webhook-outbox.service";

export interface AccountingActorContext {
  companyId: string;
  environment?: ApiEnvironment;
  actorType: "user" | "api_key" | "partner" | "system";
  userId?: string | null;
  apiKeyId?: string | null;
  partnerAppId?: string | null;
  requestId?: string | null;
}

const DEFAULT_SYSTEM_ACCOUNTS: Record<
  string,
  { name: string; type: "asset" | "liability" | "equity" | "revenue" | "expense" }
> = {
  "411": { name: "Clients", type: "asset" },
  "401": { name: "Fournisseurs, dettes en compte", type: "liability" },
  "701": { name: "Ventes de marchandises", type: "revenue" },
  "702": { name: "Ventes de produits finis", type: "revenue" },
  "706": { name: "Services vendus (Prestations de services)", type: "revenue" },
  "707": { name: "Produits accessoires", type: "revenue" },
  "4431": { name: "TVA facturée sur ventes", type: "liability" },
  "4452": { name: "TVA récupérable sur achats", type: "asset" },
  "446": { name: "Autres taxes sur le chiffre d'affaires", type: "liability" },
  "4471": { name: "AIB collecté à reverser", type: "liability" },
  "511": { name: "Effets à encaisser", type: "asset" },
  "521": { name: "Banques locales en monnaie nationale", type: "asset" },
  "571": { name: "Caisse siège social", type: "asset" },
  "585": { name: "Mobile Money / Transferts électroniques", type: "asset" },
};

const JOURNAL_PREFIX: Record<JournalType, string> = {
  sales: "VTE",
  purchases: "ACH",
  bank: "BQ",
  cash: "CAI",
  payroll: "PAIE",
  od: "OD",
};

export class AccountingService {
  static async assertFiscalPeriodOpen(
    tx: Prisma.TransactionClient | typeof prisma,
    companyId: string,
    date: Date
  ): Promise<void> {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;

    const closed = await tx.fiscalPeriod.findFirst({
      where: {
        company_id: companyId,
        year,
        is_closed: true,
        month: { in: [0, month] },
      },
      select: { month: true, year: true },
    });

    if (closed) {
      const label =
        closed.month === 0
          ? `Exercice ${closed.year}`
          : `${String(closed.month).padStart(2, "0")}/${closed.year}`;
      throw new ApiV1DomainError(
        `Periode fiscale cloturee (${label}) : impossible d'enregistrer ou modifier une ecriture comptable sur cette date.`,
        "FISCAL_PERIOD_CLOSED",
        422
      );
    }
  }

  static async ensureAccountsExist(
    tx: Prisma.TransactionClient | typeof prisma,
    companyId: string,
    codes: string[]
  ): Promise<void> {
    const uniqueCodes = [...new Set(codes)];
    const existing = await tx.account.findMany({
      where: { company_id: companyId, code: { in: uniqueCodes } },
      select: { code: true },
    });
    const existingSet = new Set(existing.map((e) => e.code));

    for (const code of uniqueCodes) {
      if (existingSet.has(code)) continue;
      const def = DEFAULT_SYSTEM_ACCOUNTS[code];
      if (!def) {
        throw new ApiV1DomainError(
          `Compte comptable '${code}' inexistant dans le plan de l'entreprise.`,
          "VALIDATION_ERROR",
          422
        );
      }
      await tx.account.upsert({
        where: { code_company_id: { code, company_id: companyId } },
        create: { code, name: def.name, type: def.type, company_id: companyId },
        update: {},
      });
    }
  }

  static async createJournalEntry(
    ctx: AccountingActorContext,
    input: {
      external_ref?: string;
      date: Date;
      journal: JournalType;
      reference?: string;
      description: string;
      lines: Array<{
        account_code: string;
        debit: number;
        credit: number;
        description?: string;
        maturity_date?: Date;
        third_party?: string;
      }>;
      auto_validate?: boolean;
      document_id?: string;
    },
    txOverride?: Prisma.TransactionClient
  ) {
    const validation = validateDoubleEntry(input.lines);
    if (!validation.isValid) {
      const msg = !validation.isBalanced
        ? `Ecriture comptable desequilibree : ecart de ${validation.difference} FCFA`
        : "Le montant total de l'ecriture doit etre superieur a 0 FCFA";
      throw new ApiV1DomainError(msg, "UNBALANCED_JOURNAL_ENTRY", 422);
    }

    const execute = async (tx: Prisma.TransactionClient) => {
      await this.assertFiscalPeriodOpen(tx, ctx.companyId, input.date);

      if (input.external_ref) {
        const dup = await tx.journalEntry.findUnique({
          where: {
            company_id_external_ref: {
              company_id: ctx.companyId,
              external_ref: input.external_ref,
            },
          },
        });
        if (dup) {
          throw new ApiV1DomainError(
            `Une ecriture existe deja avec external_ref '${input.external_ref}'`,
            "DUPLICATE_EXTERNAL_REF",
            409
          );
        }
      }

      await this.ensureAccountsExist(
        tx,
        ctx.companyId,
        input.lines.map((l) => l.account_code)
      );

      const reference =
        input.reference ||
        (await nextFormattedReference(
          tx,
          ctx.companyId,
          JOURNAL_PREFIX[input.journal] || "OD",
          input.date
        ));

      const entry = await tx.journalEntry.create({
        data: {
          company_id: ctx.companyId,
          external_ref: input.external_ref ?? null,
          reference,
          date: input.date,
          description: input.description,
          journal: input.journal,
          status: input.auto_validate ? "validated" : "draft",
          document_id: input.document_id ?? null,
          created_by: ctx.userId ?? null,
          api_key_id: ctx.apiKeyId ?? null,
          partner_app_id: ctx.partnerAppId ?? null,
          lines: {
            create: input.lines.map((l) => ({
              company_id: ctx.companyId,
              account_code: l.account_code,
              debit: l.debit,
              credit: l.credit,
              description: l.description || input.description,
              maturity_date: l.maturity_date ?? null,
              third_party: l.third_party ?? null,
            })),
          },
        },
        include: { lines: { include: { account: true } } },
      });

      if (input.auto_validate && ctx.environment) {
        await enqueueWebhookEvent(tx, {
          companyId: ctx.companyId,
          environment: ctx.environment,
          event: "accounting_entry.validated",
          data: {
            entry_id: entry.id,
            reference: entry.reference,
            journal: entry.journal,
            date: entry.date.toISOString(),
            total: Math.round(validation.totalDebit),
          },
        });
      }

      return entry;
    };

    const entry = txOverride
      ? await execute(txOverride)
      : await prisma.$transaction(execute);

    if (!txOverride && input.auto_validate && ctx.environment) {
      triggerWebhookDispatchAfterCommit(1);
    }

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      request_id: ctx.requestId,
      action: "CREATE",
      resource: "JournalEntry",
      resource_id: entry.id,
      new_data: { reference: entry.reference, journal: entry.journal, status: entry.status },
    });

    return entry;
  }

  static async validateEntry(ctx: AccountingActorContext, entryId: string) {
    const entry = await prisma.journalEntry.findFirst({
      where: { id: entryId, company_id: ctx.companyId },
      include: { lines: true },
    });
    if (!entry) {
      throw new ApiV1DomainError("Ecriture comptable introuvable", "RESOURCE_NOT_FOUND", 404);
    }
    if (entry.status === "validated") {
      return entry;
    }

    const validatedTx = await prisma.$transaction(async (tx) => {
      await this.assertFiscalPeriodOpen(tx, ctx.companyId, entry.date);
      const upd = await tx.journalEntry.update({
        where: { id: entry.id },
        data: { status: "validated" },
        include: { lines: { include: { account: true } } },
      });

      let enqueued = 0;
      if (ctx.environment) {
        const total = entry.lines.reduce((s, l) => s + toNumber(l.debit), 0);
        enqueued = await enqueueWebhookEvent(tx, {
          companyId: ctx.companyId,
          environment: ctx.environment,
          event: "accounting_entry.validated",
          data: {
            entry_id: upd.id,
            reference: upd.reference,
            journal: upd.journal,
            date: upd.date.toISOString(),
            total: Math.round(total),
          },
        });
      }

      return { upd, enqueued };
    });

    const updated = validatedTx.upd;
    triggerWebhookDispatchAfterCommit(validatedTx.enqueued);

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      request_id: ctx.requestId,
      action: "VALIDATE",
      resource: "JournalEntry",
      resource_id: updated.id,
      new_data: { reference: updated.reference, status: "validated" },
    });

    return updated;
  }

  static async reverseEntry(ctx: AccountingActorContext, entryId: string) {
    const entry = await prisma.journalEntry.findFirst({
      where: { id: entryId, company_id: ctx.companyId },
      include: { lines: true },
    });
    if (!entry) {
      throw new ApiV1DomainError("Ecriture comptable introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const extRef = `EXT-${entry.reference}`;
    const existingExt = await prisma.journalEntry.findFirst({
      where: { company_id: ctx.companyId, reference: extRef },
    });
    if (existingExt) {
      throw new ApiV1DomainError(
        "Cette ecriture a deja ete extournee",
        "DUPLICATE_EXTERNAL_REF",
        409
      );
    }

    const reversalDate = new Date();
    const reversed = await prisma.$transaction(async (tx) => {
      await this.assertFiscalPeriodOpen(tx, ctx.companyId, reversalDate);
      return tx.journalEntry.create({
        data: {
          company_id: ctx.companyId,
          created_by: ctx.userId ?? null,
          api_key_id: ctx.apiKeyId ?? null,
          partner_app_id: ctx.partnerAppId ?? null,
          date: reversalDate,
          reference: extRef,
          description: `Extourne : ${entry.description}`,
          journal: entry.journal,
          status: "draft",
          lines: {
            create: entry.lines.map((l) => ({
              company_id: ctx.companyId,
              account_code: l.account_code,
              description: `Extourne ${l.description || entry.description}`,
              debit: l.credit,
              credit: l.debit,
              third_party: l.third_party,
            })),
          },
        },
        include: { lines: { include: { account: true } } },
      });
    });

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      request_id: ctx.requestId,
      action: "REVERSE",
      resource: "JournalEntry",
      resource_id: reversed.id,
      new_data: { original_entry_id: entry.id, reverse_reference: extRef },
    });

    return reversed;
  }

  /**
   * Genere ou valide l'ecriture comptable de vente/avoir lors de la confirmation DGI.
   * Respecte strictement la clarification Q2 (ecriture validee uniquement apres confirmation DGI)
   * et Q4 (comptabilisation SYSCOHADA toujours automatique).
   */
  static async ensureSalesEntryValidatedOnConfirm(
    tx: Prisma.TransactionClient,
    params: {
      companyId: string;
      environment: ApiEnvironment;
      invoice: {
        id: string;
        reference: string;
        type: string;
        client_id: string;
        issue_date: Date;
        subtotal_ht: unknown;
        vat_amount: unknown;
        total_ttc: unknown;
        aib_amount?: unknown;
        lines: Array<{ accounting_account?: string | null }>;
        client?: { name?: string | null } | null;
      };
      userId?: string | null;
      apiKeyId?: string | null;
      partnerAppId?: string | null;
    }
  ) {
    if (params.invoice.type === "quote") return null;

    const prefix = params.invoice.type === "credit_note" ? "AVO" : "VTE";
    const expectedRef = `${prefix}-${params.invoice.reference}`;

    const existing = await tx.journalEntry.findFirst({
      where: {
        company_id: params.companyId,
        reference: { startsWith: expectedRef },
      },
    });

    if (existing) {
      if (existing.status === "validated") return existing;
      const upd = await tx.journalEntry.update({
        where: { id: existing.id },
        data: { status: "validated" },
      });
      await enqueueWebhookEvent(tx, {
        companyId: params.companyId,
        environment: params.environment,
        event: "accounting_entry.validated",
        data: {
          entry_id: upd.id,
          reference: upd.reference,
          journal: upd.journal,
          date: upd.date.toISOString(),
          invoice_id: params.invoice.id,
        },
      });
      return upd;
    }

    const linePayload = {
      client_id: params.invoice.client_id,
      subtotal_ht: toNumber(params.invoice.subtotal_ht),
      vat_amount: toNumber(params.invoice.vat_amount),
      total_ttc: toNumber(params.invoice.total_ttc),
      aib_amount: toNumber(params.invoice.aib_amount),
      lines: params.invoice.lines.map((l) => ({
        accounting_account: l.accounting_account ?? undefined,
      })),
    };

    const entryLines =
      params.invoice.type === "credit_note"
        ? generateCreditNoteEntryLines(linePayload)
        : generateSalesEntryLines(linePayload);

    await this.ensureAccountsExist(
      tx,
      params.companyId,
      entryLines.map((l) => l.account_code)
    );

    const created = await tx.journalEntry.create({
      data: {
        company_id: params.companyId,
        date: params.invoice.issue_date,
        reference: expectedRef,
        description: `${params.invoice.type === "credit_note" ? "Avoir" : "Vente"} - ${params.invoice.reference} - ${params.invoice.client?.name || "Client"}`,
        journal: "sales",
        status: "validated",
        created_by: params.userId ?? null,
        api_key_id: params.apiKeyId ?? null,
        partner_app_id: params.partnerAppId ?? null,
        lines: {
          create: entryLines.map((l) => ({
            company_id: params.companyId,
            account_code: l.account_code,
            debit: l.debit,
            credit: l.credit,
            description: l.description,
            third_party: l.third_party ?? null,
          })),
        },
      },
    });

    await enqueueWebhookEvent(tx, {
      companyId: params.companyId,
      environment: params.environment,
      event: "accounting_entry.validated",
      data: {
        entry_id: created.id,
        reference: created.reference,
        journal: created.journal,
        date: created.date.toISOString(),
        invoice_id: params.invoice.id,
      },
    });

    return created;
  }

  static async recordPaymentEntry(
    tx: Prisma.TransactionClient,
    params: {
      companyId: string;
      invoiceReference: string;
      clientId: string;
      amount: number;
      paymentDate: Date;
      paymentMethod: string;
      userId?: string | null;
      apiKeyId?: string | null;
      partnerAppId?: string | null;
    }
  ) {
    await this.assertFiscalPeriodOpen(tx, params.companyId, params.paymentDate);

    const entryLines = generatePaymentEntryLines({
      amount: params.amount,
      client_id: params.clientId,
      payment_method: params.paymentMethod,
    });

    await this.ensureAccountsExist(
      tx,
      params.companyId,
      entryLines.map((l) => l.account_code)
    );

    const journalType = getJournalForPaymentMethod(params.paymentMethod);
    const ref = await nextFormattedReference(tx, params.companyId, "PAY", params.paymentDate);

    return tx.journalEntry.create({
      data: {
        company_id: params.companyId,
        date: params.paymentDate,
        reference: ref,
        description: `Paiement facture ${params.invoiceReference}`,
        journal: journalType,
        status: "validated",
        created_by: params.userId ?? null,
        api_key_id: params.apiKeyId ?? null,
        partner_app_id: params.partnerAppId ?? null,
        lines: {
          create: entryLines.map((l) => ({
            company_id: params.companyId,
            account_code: l.account_code,
            debit: l.debit,
            credit: l.credit,
            description: l.description,
            third_party: params.clientId,
          })),
        },
      },
    });
  }

  static async listEntries(params: {
    companyId: string;
    journal?: JournalType;
    status?: "draft" | "posted" | "validated";
    from?: Date;
    to?: Date;
    cursor?: string;
    limit?: number;
  }) {
    const limit = Math.min(100, Math.max(1, params.limit ?? 50));
    const where: Prisma.JournalEntryWhereInput = {
      company_id: params.companyId,
      ...(params.journal ? { journal: params.journal } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...((params.from || params.to)
        ? {
            date: {
              ...(params.from ? { gte: params.from } : {}),
              ...(params.to ? { lte: params.to } : {}),
            },
          }
        : {}),
    };

    const items = await prisma.journalEntry.findMany({
      where,
      include: { lines: { include: { account: { select: { code: true, name: true, type: true } } } } },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
    });

    const hasMore = items.length > limit;
    const sliced = hasMore ? items.slice(0, limit) : items;
    const nextCursor = hasMore ? sliced[sliced.length - 1]?.id ?? null : null;

    return {
      items: sliced,
      meta: {
        next_cursor: nextCursor,
        has_more: hasMore,
        limit,
      },
    };
  }

  static async listAccounts(companyId: string, accountClass?: string, activeOnly = true) {
    return prisma.account.findMany({
      where: {
        company_id: companyId,
        ...(activeOnly ? { is_active: true } : {}),
        ...(accountClass ? { code: { startsWith: accountClass } } : {}),
      },
      orderBy: { code: "asc" },
    });
  }

  static async createAccount(
    ctx: AccountingActorContext,
    input: {
      code: string;
      name: string;
      type: "asset" | "liability" | "equity" | "revenue" | "expense";
      parent_code?: string;
      is_postable?: boolean;
    }
  ) {
    const existing = await prisma.account.findUnique({
      where: { code_company_id: { code: input.code, company_id: ctx.companyId } },
    });
    if (existing) {
      return { account: existing, created: false };
    }

    const account = await prisma.account.create({
      data: {
        company_id: ctx.companyId,
        code: input.code,
        name: input.name,
        type: input.type,
        parent_code: input.parent_code ?? null,
        is_postable: input.is_postable ?? true,
        is_active: true,
      },
    });

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      request_id: ctx.requestId,
      action: "CREATE",
      resource: "Account",
      resource_id: account.id,
      new_data: account,
    });

    return { account, created: true };
  }

  static async getAccountBalance(params: {
    companyId: string;
    code: string;
    from?: Date;
    to?: Date;
  }) {
    const account = await prisma.account.findUnique({
      where: { code_company_id: { code: params.code, company_id: params.companyId } },
    });
    if (!account) {
      throw new ApiV1DomainError(
        `Compte comptable '${params.code}' introuvable`,
        "RESOURCE_NOT_FOUND",
        404
      );
    }

    const agg = await prisma.journalLine.aggregate({
      where: {
        company_id: params.companyId,
        account_code: params.code,
        entry: {
          status: { in: ["posted", "validated"] },
          ...((params.from || params.to)
            ? {
                date: {
                  ...(params.from ? { gte: params.from } : {}),
                  ...(params.to ? { lte: params.to } : {}),
                },
              }
            : {}),
        },
      },
      _sum: { debit: true, credit: true },
    });

    const debit = Math.round(toNumber(agg._sum.debit));
    const credit = Math.round(toNumber(agg._sum.credit));
    const netBalance = Math.round(calculateAccountBalance(account.type, debit, credit));

    return {
      code: account.code,
      name: account.name,
      type: account.type,
      currency: "XOF",
      debit_total: debit,
      credit_total: credit,
      net_balance: netBalance,
    };
  }

  static async getVatPreview(companyId: string, start: Date, end: Date) {
    const data = await calculateVatForPeriod(prisma, companyId, start, end);
    return {
      ...data,
      ca_ht: Math.round(data.ca_ht),
      vat_collected: Math.round(data.vat_collected),
      purchases_ht: Math.round(data.purchases_ht),
      vat_deductible: Math.round(data.vat_deductible),
      vat_due: Math.round(data.vat_due),
      vat_credit: Math.round(data.vat_credit),
      currency: "XOF",
    };
  }

  static async getBalanceSheet(companyId: string, asOf: Date = new Date()) {
    const lines = await prisma.journalLine.findMany({
      where: {
        company_id: companyId,
        entry: {
          status: { in: ["posted", "validated"] },
          date: { lte: asOf },
        },
      },
      include: {
        account: { select: { code: true, name: true, type: true } },
      },
    });

    const byCode = new Map<
      string,
      { code: string; name: string; type: string; debit: number; credit: number }
    >();

    for (const l of lines) {
      const cur = byCode.get(l.account_code) ?? {
        code: l.account_code,
        name: l.account.name,
        type: l.account.type,
        debit: 0,
        credit: 0,
      };
      cur.debit += toNumber(l.debit);
      cur.credit += toNumber(l.credit);
      byCode.set(l.account_code, cur);
    }

    const assets: Array<{ code: string; name: string; amount: number }> = [];
    const liabilities: Array<{ code: string; name: string; amount: number }> = [];
    const equity: Array<{ code: string; name: string; amount: number }> = [];
    let revenueTotal = 0;
    let expenseTotal = 0;

    for (const row of byCode.values()) {
      const cls = row.code.charAt(0);
      if (cls === "2" || cls === "3" || (cls === "5" && row.debit >= row.credit) || (cls === "4" && row.type === "asset")) {
        const net = Math.round(row.debit - row.credit);
        if (net !== 0) assets.push({ code: row.code, name: row.name, amount: net });
      } else if (cls === "1" && row.type === "equity") {
        const net = Math.round(row.credit - row.debit);
        if (net !== 0) equity.push({ code: row.code, name: row.name, amount: net });
      } else if (cls === "1" || cls === "4" || cls === "5") {
        const net = Math.round(row.credit - row.debit);
        if (net !== 0) liabilities.push({ code: row.code, name: row.name, amount: net });
      } else if (cls === "7" || (cls === "8" && row.type === "revenue")) {
        revenueTotal += row.credit - row.debit;
      } else if (cls === "6" || (cls === "8" && row.type === "expense")) {
        expenseTotal += row.debit - row.credit;
      }
    }

    const netIncome = Math.round(revenueTotal - expenseTotal);
    const totalAssets = assets.reduce((s, a) => s + a.amount, 0);
    const totalEquity = equity.reduce((s, e) => s + e.amount, 0) + netIncome;
    const totalLiabilities = liabilities.reduce((s, l) => s + l.amount, 0);

    return {
      as_of: asOf.toISOString(),
      currency: "XOF",
      assets: assets.sort((a, b) => a.code.localeCompare(b.code)),
      equity: equity.sort((a, b) => a.code.localeCompare(b.code)),
      liabilities: liabilities.sort((a, b) => a.code.localeCompare(b.code)),
      net_income: netIncome,
      totals: {
        assets: totalAssets,
        equity_and_liabilities: totalEquity + totalLiabilities,
        balanced: Math.abs(totalAssets - (totalEquity + totalLiabilities)) <= 1,
      },
    };
  }

  static async getProfitLoss(companyId: string, start: Date, end: Date) {
    const lines = await prisma.journalLine.findMany({
      where: {
        company_id: companyId,
        OR: [
          { account_code: { startsWith: "6" } },
          { account_code: { startsWith: "7" } },
          { account_code: { startsWith: "8" } },
        ],
        entry: {
          status: { in: ["posted", "validated"] },
          date: { gte: start, lte: end },
        },
      },
      include: {
        account: { select: { code: true, name: true, type: true } },
      },
    });

    const revenuesMap = new Map<string, { code: string; name: string; amount: number }>();
    const expensesMap = new Map<string, { code: string; name: string; amount: number }>();

    for (const l of lines) {
      const debit = toNumber(l.debit);
      const credit = toNumber(l.credit);
      if (l.account.type === "revenue" || l.account_code.startsWith("7")) {
        const cur = revenuesMap.get(l.account_code) ?? {
          code: l.account_code,
          name: l.account.name,
          amount: 0,
        };
        cur.amount += credit - debit;
        revenuesMap.set(l.account_code, cur);
      } else {
        const cur = expensesMap.get(l.account_code) ?? {
          code: l.account_code,
          name: l.account.name,
          amount: 0,
        };
        cur.amount += debit - credit;
        expensesMap.set(l.account_code, cur);
      }
    }

    const revenues = [...revenuesMap.values()]
      .map((r) => ({ ...r, amount: Math.round(r.amount) }))
      .sort((a, b) => a.code.localeCompare(b.code));
    const expenses = [...expensesMap.values()]
      .map((e) => ({ ...e, amount: Math.round(e.amount) }))
      .sort((a, b) => a.code.localeCompare(b.code));

    const totalRevenues = revenues.reduce((s, r) => s + r.amount, 0);
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);

    return {
      period_start: start.toISOString(),
      period_end: end.toISOString(),
      currency: "XOF",
      revenues,
      expenses,
      totals: {
        revenues: totalRevenues,
        expenses: totalExpenses,
        net_result: totalRevenues - totalExpenses,
      },
    };
  }

  static async listFiscalPeriods(companyId: string) {
    return prisma.fiscalPeriod.findMany({
      where: { company_id: companyId },
      orderBy: [{ year: "desc" }, { month: "asc" }],
    });
  }

  static async closeFiscalPeriod(ctx: AccountingActorContext, year: number, month: number) {
    const period = await prisma.fiscalPeriod.upsert({
      where: { company_id_year_month: { company_id: ctx.companyId, year, month } },
      create: {
        company_id: ctx.companyId,
        year,
        month,
        is_closed: true,
        closed_at: new Date(),
        closed_by_id: ctx.userId ?? null,
      },
      update: {
        is_closed: true,
        closed_at: new Date(),
        closed_by_id: ctx.userId ?? null,
        reopen_reason: null,
      },
    });

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      action: "VALIDATE",
      resource: "FiscalPeriod",
      resource_id: period.id,
      new_data: { year, month, is_closed: true },
    });

    return period;
  }

  static async reopenFiscalPeriod(ctx: AccountingActorContext, periodId: string, reason: string) {
    const period = await prisma.fiscalPeriod.findFirst({
      where: { id: periodId, company_id: ctx.companyId },
    });
    if (!period) {
      throw new ApiV1DomainError("Periode fiscale introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const updated = await prisma.fiscalPeriod.update({
      where: { id: period.id },
      data: {
        is_closed: false,
        reopen_reason: reason,
      },
    });

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      action: "UPDATE",
      resource: "FiscalPeriod",
      resource_id: updated.id,
      old_data: { is_closed: period.is_closed },
      new_data: { is_closed: false, reopen_reason: reason },
    });

    return updated;
  }
}
