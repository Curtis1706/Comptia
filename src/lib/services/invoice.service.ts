import QRCode from "qrcode";
import type { ApiEnvironment, InvoiceStatus, InvoiceType, MecefAibRate, MecefTaxGroup, PaymentMethod, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { toNumber } from "@/lib/accounting";
import { nextFormattedReference } from "@/lib/sequence";
import { logAction } from "@/lib/audit";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { getSandboxDailyLimit } from "@/lib/services/api-access.service";
import { countSandboxInvoicesToday } from "@/lib/services/api-usage.service";
import { AccountingService } from "@/lib/services/accounting.service";
import { MecefStateMachineService } from "@/lib/services/mecef-state-machine.service";
import { enqueueWebhookEvent, triggerWebhookDispatchAfterCommit } from "@/lib/services/webhook-outbox.service";
import { redactSecrets } from "@/lib/crypto";
import { toMecefPrice } from "@/lib/mecef-mapping";

export interface InvoiceActorContext {
  companyId: string;
  fiscalProfileId?: string | null;
  environment: ApiEnvironment;
  actorType: "user" | "api_key" | "partner" | "system";
  userId?: string | null;
  apiKeyId?: string | null;
  partnerAppId?: string | null;
  requestId?: string | null;
}

export type InvoicePriceMode = "tax_exclusive" | "tax_inclusive";

export interface CreateInvoiceLineInput {
  description: string;
  quantity: number;
  unit_price?: number;
  unit_price_ttc?: number;
  vat_rate?: number;
  tax_group?: MecefTaxGroup;
  tax_specific?: number;
  accounting_account?: string;
}

export interface CreateInvoiceInput {
  type: InvoiceType;
  price_mode?: InvoicePriceMode;
  external_ref?: string;
  client_id?: string;
  client?: {
    external_ref?: string;
    name: string;
    ifu?: string;
    rccm?: string;
    address?: string;
    city?: string;
    country?: string;
    email?: string | null;
    phone?: string;
  };
  reference_invoice_id?: string;
  issue_date: Date;
  due_date: Date;
  lines: CreateInvoiceLineInput[];
  payment_method?: PaymentMethod;
  aib_rate?: MecefAibRate;
  aib_amount?: number;
  tourist_tax_amount?: number;
  notes?: string;
  additional_description?: string;
  commercial_message?: string;
  operator_name?: string;
  cashier_name?: string;
  branch_name?: string;
  auto_normalize?: boolean;
  normalization_mode?: "sync" | "async";
  mecef_dgi_code?: string;
  mecef_nim?: string;
  mecef_status?: "draft" | "awaiting_manual_normalization" | "normalized" | "verification_failed";
  mecef_uid?: string;
  mecef_original_ref?: string;
}

function getDefaultVatRateForGroup(group: MecefTaxGroup): number {
  return group === "B" || group === "D" ? 18 : 0;
}

export function computeInvoiceTotals(
  lines: CreateInvoiceLineInput[],
  isTps: boolean,
  aibRate: MecefAibRate = "none",
  explicitAibAmount?: number,
  touristTaxAmount = 0,
  priceMode: InvoicePriceMode = "tax_exclusive"
) {
  let hasAnyTtcLine = priceMode === "tax_inclusive";

  const processedLines = lines.map((line) => {
    const taxGroup: MecefTaxGroup = isTps
      ? "E"
      : line.tax_group || (line.vat_rate === 0 ? "A" : "B");
    const vatRate =
      isTps
        ? 0
        : line.vat_rate !== undefined
        ? line.vat_rate
        : getDefaultVatRateForGroup(taxGroup);

    const isLineTtc =
      line.unit_price_ttc !== undefined || priceMode === "tax_inclusive";
    if (isLineTtc) {
      hasAnyTtcLine = true;
    }

    const taxSpecific = line.tax_specific ? Math.round(line.tax_specific) : null;

    if (isLineTtc) {
      const unitPriceTtc = line.unit_price_ttc ?? line.unit_price ?? 0;
      const divisor = 1 + vatRate / 100;
      // Stocker le P.U. HT a 4 decimales : garantit toMecefPrice(unit_price, vatRate) === Math.round(unitPriceTtc)
      const unitPriceHt =
        vatRate > 0 ? Number((unitPriceTtc / divisor).toFixed(4)) : unitPriceTtc;
      const lineTtc = Math.round(line.quantity * unitPriceTtc);
      const amountHt = vatRate > 0 ? Math.round(lineTtc / divisor) : lineTtc;
      const vatAmount = lineTtc - amountHt;

      return {
        description: line.description,
        quantity: line.quantity,
        unit_price: unitPriceHt,
        unit_price_ttc: Math.round(unitPriceTtc),
        vat_rate: vatRate,
        amount: amountHt,
        amount_ttc: lineTtc,
        vat: vatAmount,
        tax_group: taxGroup,
        tax_specific: taxSpecific,
        accounting_account: line.accounting_account ?? null,
      };
    }

    const unitPriceHt = line.unit_price ?? 0;
    const amountHt = Math.round(line.quantity * unitPriceHt);
    const vatAmount = Math.round(amountHt * (vatRate / 100));
    const lineTtc = amountHt + vatAmount;

    return {
      description: line.description,
      quantity: line.quantity,
      unit_price: unitPriceHt,
      unit_price_ttc: toMecefPrice(unitPriceHt, vatRate),
      vat_rate: vatRate,
      amount: amountHt,
      amount_ttc: lineTtc,
      vat: vatAmount,
      tax_group: taxGroup,
      tax_specific: taxSpecific,
      accounting_account: line.accounting_account ?? null,
    };
  });

  let subtotal_ht: number;
  let vat_amount: number;

  if (hasAnyTtcLine) {
    // Ventilation par taux de TVA strictement alignee avec la DGI e-MECeF et InvoicePDF
    const ttcByRate = new Map<number, number>();
    for (const l of processedLines) {
      ttcByRate.set(l.vat_rate, (ttcByRate.get(l.vat_rate) || 0) + l.amount_ttc);
    }
    let aggHt = 0;
    let aggVat = 0;
    for (const [rate, groupTtc] of ttcByRate.entries()) {
      if (rate > 0) {
        const groupHt = Math.round(groupTtc / (1 + rate / 100));
        aggHt += groupHt;
        aggVat += groupTtc - groupHt;
      } else {
        aggHt += groupTtc;
      }
    }
    subtotal_ht = Math.round(aggHt);
    vat_amount = Math.round(aggVat);
  } else {
    subtotal_ht = Math.round(processedLines.reduce((s, l) => s + l.amount, 0));
    vat_amount = Math.round(processedLines.reduce((s, l) => s + l.vat, 0));
  }

  const specific_tax_total = Math.round(
    processedLines.reduce((s, l) => s + (l.tax_specific || 0), 0)
  );
  const aib_amount =
    explicitAibAmount !== undefined && explicitAibAmount > 0
      ? Math.round(explicitAibAmount)
      : aibRate === "rate_1"
      ? Math.round(subtotal_ht * 0.01)
      : aibRate === "rate_5"
      ? Math.round(subtotal_ht * 0.05)
      : 0;
  const total_ttc = Math.round(
    subtotal_ht + vat_amount + specific_tax_total + aib_amount + (touristTaxAmount || 0)
  );

  return {
    processedLines,
    subtotal_ht,
    vat_amount,
    aib_amount,
    total_ttc,
  };
}

const COMPANY_ISSUER_SELECT = {
  id: true,
  name: true,
  ifu: true,
  rccm: true,
  address: true,
  city: true,
  country: true,
  phone: true,
  email: true,
  website: true,
  logo_url: true,
  is_sandbox_tenant: true,
} as const;

const FISCAL_PROFILE_ISSUER_SELECT = {
  id: true,
  name: true,
  branch_name: true,
  ifu: true,
  rccm: true,
  address: true,
  city: true,
  country: true,
  phone: true,
  email: true,
  website: true,
  logo_url: true,
  tax_regime: true,
} as const;

export function encodeProfileExternalRef(
  externalRef: string | undefined,
  fiscalProfileId?: string | null
): string | null {
  if (!externalRef) return null;
  if (!fiscalProfileId) return externalRef;
  return `${fiscalProfileId}:${externalRef}`;
}

export function decodeProfileExternalRef(
  stored: string | null | undefined,
  fiscalProfileId?: string | null
): string | null {
  if (!stored) return null;
  if (fiscalProfileId && stored.startsWith(`${fiscalProfileId}:`)) {
    return stored.slice(fiscalProfileId.length + 1);
  }
  return stored;
}

export function buildInvoiceVerificationUrl(
  dgiCode: string | null | undefined,
  nim: string | null | undefined,
  isSandbox: boolean
): string | null {
  if (!dgiCode) return null;
  const baseVerify = isSandbox
    ? "https://developper.impots.bj/sygmef-test/verification"
    : "https://mecef.impots.bj/verify";
  return `${baseVerify}?code=${encodeURIComponent(dgiCode)}&nim=${encodeURIComponent(nim || "")}`;
}

export function buildRawQrContentFromInvoice(invoice: {
  mecef_qr_raw?: string | null;
  mecef_dgi_code?: string | null;
  mecef_nim?: string | null;
  mecef_datetime?: Date | string | null;
  company?: { ifu?: string | null; is_sandbox_tenant?: boolean | null } | null;
  fiscal_profile?: { ifu?: string | null } | null;
}): string | null {
  if (invoice.mecef_qr_raw) return invoice.mecef_qr_raw;
  if (!invoice.mecef_dgi_code) return null;

  const isSandbox = Boolean(
    invoice.company?.is_sandbox_tenant ||
      invoice.mecef_dgi_code.startsWith("SIM1-") ||
      invoice.mecef_dgi_code.startsWith("TEST-")
  );
  const effectiveIfu = invoice.fiscal_profile?.ifu || invoice.company?.ifu || "";

  if (invoice.mecef_nim && effectiveIfu) {
    const codeClean = invoice.mecef_dgi_code.replace(/-/g, "");
    const dt = invoice.mecef_datetime ? new Date(invoice.mecef_datetime) : new Date();
    const wat = new Date(dt.getTime() + 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    const tsWat = `${wat.getUTCFullYear()}${pad(wat.getUTCMonth() + 1)}${pad(
      wat.getUTCDate()
    )}${pad(wat.getUTCHours())}${pad(wat.getUTCMinutes())}${pad(wat.getUTCSeconds())}`;
    if (invoice.mecef_dgi_code.startsWith("SIM1-")) {
      return `SIM1;${invoice.mecef_nim};${codeClean};${effectiveIfu};${tsWat}`;
    }
    return `F;${invoice.mecef_nim};${codeClean};${effectiveIfu};${tsWat}`;
  }

  return buildInvoiceVerificationUrl(invoice.mecef_dgi_code, invoice.mecef_nim, isSandbox);
}

export function serializeInvoiceV1(invoice: any) {
  const payments = invoice.payments || [];
  const paidAmount = Math.round(
    payments.reduce((s: number, p: any) => s + toNumber(p.amount), 0)
  );
  const totalTtc = Math.round(toNumber(invoice.total_ttc));
  const isSandbox = Boolean(invoice.company?.is_sandbox_tenant);
  const profile = invoice.fiscal_profile;
  const issuerSource = profile || invoice.company;
  const qrRaw = buildRawQrContentFromInvoice(invoice);
  const verificationUrl = buildInvoiceVerificationUrl(
    invoice.mecef_dgi_code,
    invoice.mecef_nim,
    Boolean(
      isSandbox ||
        invoice.mecef_dgi_code?.startsWith("SIM1-") ||
        invoice.mecef_dgi_code?.startsWith("TEST-")
    )
  );

  return {
    id: invoice.id,
    reference: invoice.reference,
    external_ref: decodeProfileExternalRef(invoice.external_ref, invoice.fiscal_profile_id),
    fiscal_profile_id: invoice.fiscal_profile_id ?? null,
    branch_name: invoice.branch_name ?? profile?.branch_name ?? null,
    operator_name: invoice.operator_name ?? null,
    type: invoice.type,
    status: invoice.status,
    source_quote_id: invoice.source_quote_id ?? null,
    reference_invoice_id: invoice.reference_invoice_id ?? null,
    client_id: invoice.client_id,
    client: invoice.client
      ? {
          id: invoice.client.id,
          name: invoice.client.name,
          ifu: invoice.client.ifu,
          email: invoice.client.email || null,
          phone: invoice.client.phone || null,
          external_ref: invoice.client.external_ref ?? null,
        }
      : undefined,
    issue_date: invoice.issue_date,
    due_date: invoice.due_date,
    currency: "XOF",
    subtotal_ht: Math.round(toNumber(invoice.subtotal_ht)),
    vat_amount: Math.round(toNumber(invoice.vat_amount)),
    aib_rate: invoice.aib_rate,
    aib_amount: Math.round(toNumber(invoice.aib_amount)),
    tourist_tax_amount: Math.round(toNumber(invoice.tourist_tax_amount)),
    total_ttc: totalTtc,
    amount_paid: paidAmount,
    amount_due: Math.max(0, totalTtc - paidAmount),
    payment_method: invoice.payment_method ?? null,
    notes: invoice.notes ?? null,
    is_sandbox: isSandbox,
    mecef: {
      state: invoice.mecef_state,
      status: invoice.mecef_status,
      uid: invoice.mecef_uid ?? null,
      dgi_code: invoice.mecef_dgi_code ?? null,
      nim: invoice.mecef_nim ?? null,
      counters: invoice.mecef_counters ?? null,
      datetime: invoice.mecef_datetime ?? null,
      qr_code_data_url: invoice.mecef_qr_code ?? null,
      qr_code_raw: qrRaw,
      verification_url: verificationUrl,
      original_ref: invoice.mecef_original_ref ?? null,
      last_error: invoice.mecef_last_error ?? null,
      is_sandbox: isSandbox,
    },
    issuer: issuerSource?.name
      ? {
          id: issuerSource.id,
          name: issuerSource.name,
          branch_name: invoice.branch_name ?? profile?.branch_name ?? null,
          ifu: issuerSource.ifu ?? null,
          rccm: issuerSource.rccm ?? null,
          address: issuerSource.address ?? null,
          city: issuerSource.city ?? null,
          country: issuerSource.country ?? null,
          phone: issuerSource.phone ?? null,
          email: issuerSource.email ?? null,
          website: issuerSource.website ?? null,
          logo_url: issuerSource.logo_url ?? null,
        }
      : undefined,
    pdf_url: `/api/v1/invoices/${invoice.id}/pdf`,
    ticket_pdf_url: `/api/v1/invoices/${invoice.id}/pdf?format=ticket`,
    ticket_58mm_pdf_url: `/api/v1/invoices/${invoice.id}/pdf?format=ticket58`,
    qrcode_url: `/api/v1/invoices/${invoice.id}/qrcode`,
    qrcode_raw_url: `/api/v1/invoices/${invoice.id}/qrcode?format=raw`,
    lines: (invoice.lines || []).map((l: any) => {
      const qty = toNumber(l.quantity);
      const unitHt = toNumber(l.unit_price);
      const vatRate = toNumber(l.vat_rate);
      const unitTtc = toMecefPrice(unitHt, vatRate);
      return {
        id: l.id,
        description: l.description,
        quantity: qty,
        unit_price: unitHt,
        unit_price_ttc: unitTtc,
        vat_rate: vatRate,
        amount: Math.round(toNumber(l.amount)),
        amount_ttc: Math.round(unitTtc * qty),
        tax_group: l.tax_group,
        tax_specific: l.tax_specific ? Math.round(toNumber(l.tax_specific)) : null,
        accounting_account: l.accounting_account ?? null,
      };
    }),
    created_at: invoice.created_at,
    updated_at: invoice.updated_at,
  };
}

export class InvoiceService {
  static async list(params: {
    companyId: string;
    fiscalProfileId?: string | null;
    onlyWebSynced?: boolean;
    page?: number;
    limit?: number;
    type?: InvoiceType;
    status?: InvoiceStatus;
    mecefState?: string;
    clientId?: string;
    externalRef?: string;
    search?: string;
    from?: Date;
    to?: Date;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(100, Math.max(1, params.limit ?? 25));
    const scopedExtRef = params.externalRef
      ? encodeProfileExternalRef(params.externalRef, params.fiscalProfileId)
      : undefined;

    const where: Prisma.InvoiceWhereInput = {
      company_id: params.companyId,
      ...(params.fiscalProfileId ? { fiscal_profile_id: params.fiscalProfileId } : {}),
      ...(params.onlyWebSynced ? { is_web_accounting_synced: true } : {}),
      ...(params.type ? { type: params.type } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.mecefState ? { mecef_state: params.mecefState as any } : {}),
      ...(params.clientId ? { client_id: params.clientId } : {}),
      ...(scopedExtRef ? { external_ref: scopedExtRef } : {}),
      ...((params.from || params.to)
        ? {
            issue_date: {
              ...(params.from ? { gte: params.from } : {}),
              ...(params.to ? { lte: params.to } : {}),
            },
          }
        : {}),
      ...(params.search
        ? {
            OR: [
              { reference: { contains: params.search, mode: "insensitive" } },
              { external_ref: { contains: params.search, mode: "insensitive" } },
              { client: { name: { contains: params.search, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        include: {
          lines: true,
          client: true,
          payments: true,
          company: { select: COMPANY_ISSUER_SELECT },
          fiscal_profile: { select: FISCAL_PROFILE_ISSUER_SELECT },
        },
        orderBy: { created_at: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.invoice.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  static async getById(
    companyId: string,
    invoiceId: string,
    fiscalProfileId?: string | null
  ) {
    const invoice = await prisma.invoice.findFirst({
      where: {
        id: invoiceId,
        company_id: companyId,
        ...(fiscalProfileId ? { fiscal_profile_id: fiscalProfileId } : {}),
      },
      include: {
        lines: true,
        client: true,
        payments: { orderBy: { payment_date: "desc" } },
        company: { select: COMPANY_ISSUER_SELECT },
        fiscal_profile: { select: FISCAL_PROFILE_ISSUER_SELECT },
      },
    });
    if (!invoice) {
      throw new ApiV1DomainError("Facture introuvable", "RESOURCE_NOT_FOUND", 404);
    }
    return invoice;
  }

  private static async resolveOrCreateClient(
    tx: Prisma.TransactionClient,
    companyId: string,
    input: CreateInvoiceInput
  ) {
    if (input.client_id) {
      const existing = await tx.thirdParty.findFirst({
        where: { id: input.client_id, company_id: companyId },
      });
      if (!existing) {
        throw new ApiV1DomainError("Client introuvable", "RESOURCE_NOT_FOUND", 404);
      }
      return existing;
    }

    if (!input.client) {
      throw new ApiV1DomainError("client_id ou client inline requis", "VALIDATION_ERROR", 422);
    }

    if (input.client.external_ref) {
      const byRef = await tx.thirdParty.findUnique({
        where: {
          company_id_external_ref: {
            company_id: companyId,
            external_ref: input.client.external_ref,
          },
        },
      });
      if (byRef) return byRef;
    }

    if (input.client.ifu) {
      const byIfu = await tx.thirdParty.findFirst({
        where: { company_id: companyId, ifu: input.client.ifu },
      });
      if (byIfu) return byIfu;
    }

    return tx.thirdParty.create({
      data: {
        company_id: companyId,
        external_ref: input.client.external_ref ?? null,
        name: input.client.name,
        type: "client",
        ifu: input.client.ifu ?? null,
        rccm: input.client.rccm ?? null,
        address: input.client.address ?? "",
        city: input.client.city ?? "",
        country: input.client.country ?? "Bénin",
        email: input.client.email?.trim() || "",
        phone: input.client.phone ?? null,
      },
    });
  }

  static async create(
    ctx: InvoiceActorContext,
    input: CreateInvoiceInput,
    options?: {
      createDraftAccountingEntryImmediately?: boolean;
      requireCompanyMecefTokenInLive?: boolean;
    }
  ) {
    // Plafond journalier Sandbox configurable par client (500 factures simulees/jour par defaut)
    if (ctx.environment === "test") {
      const [dailyLimit, usedToday] = await Promise.all([
        getSandboxDailyLimit(ctx.companyId),
        countSandboxInvoicesToday(ctx.companyId),
      ]);
      if (usedToday >= dailyLimit) {
        throw new ApiV1DomainError(
          `Plafond journalier Sandbox atteint (${usedToday}/${dailyLimit} factures simulees aujourd'hui). Reprenez demain ou demandez un relevement temporaire au support.`,
          "SANDBOX_DAILY_LIMIT_REACHED",
          429
        );
      }
    }

    const company = await prisma.company.findUnique({
      where: { id: ctx.companyId },
    });
    if (!company) {
      throw new ApiV1DomainError("Entreprise introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    let profile: {
      id: string;
      owner_company_id: string;
      name: string;
      branch_name: string | null;
      ifu: string;
      tax_regime: string;
      sync_to_web_accounting: boolean;
      revoked_at: Date | null;
      is_active: boolean;
    } | null = null;

    if (ctx.fiscalProfileId) {
      profile = await prisma.apiFiscalProfile.findFirst({
        where: {
          id: ctx.fiscalProfileId,
          owner_company_id: ctx.companyId,
        },
        select: {
          id: true,
          owner_company_id: true,
          name: true,
          branch_name: true,
          ifu: true,
          tax_regime: true,
          sync_to_web_accounting: true,
          revoked_at: true,
          is_active: true,
        },
      });
      if (!profile || profile.revoked_at || !profile.is_active) {
        throw new ApiV1DomainError(
          "Profil fiscal introuvable ou revoque pour cette cle API",
          "API_PROFILE_REVOKED",
          403
        );
      }
    }

    // Isolation comptable stricte multi-IFU (FR-013)
    const isWebAccountingSynced = profile
      ? profile.ifu === company.ifu
        ? Boolean(profile.sync_to_web_accounting)
        : false
      : true;

    const effectiveTaxRegime = (profile?.tax_regime || company.tax_regime) as any;
    const isTps = effectiveTaxRegime === "tps";
    const { processedLines, subtotal_ht, vat_amount, aib_amount, total_ttc } =
      computeInvoiceTotals(
        input.lines,
        isTps,
        input.aib_rate || "none",
        input.aib_amount,
        input.tourist_tax_amount || 0,
        input.price_mode || "tax_exclusive"
      );

    const storedExternalRef = encodeProfileExternalRef(
      input.external_ref,
      profile?.id
    );
    const resolvedBranchName =
      input.branch_name?.trim() ||
      profile?.branch_name?.trim() ||
      (profile ? profile.name : null);
    const resolvedOperatorName =
      input.operator_name?.trim() || input.cashier_name?.trim() || null;

    const createdInvoice = await prisma.$transaction(async (tx) => {
      if (storedExternalRef) {
        const dup = await tx.invoice.findUnique({
          where: {
            company_id_external_ref: {
              company_id: ctx.companyId,
              external_ref: storedExternalRef,
            },
          },
        });
        if (dup) {
          throw new ApiV1DomainError(
            `Une facture existe deja avec external_ref '${input.external_ref}'`,
            "DUPLICATE_EXTERNAL_REF",
            409
          );
        }
      }

      const client = await this.resolveOrCreateClient(tx, ctx.companyId, input);

      let resolvedOriginalRef = input.mecef_original_ref ?? null;
      if (input.type === "credit_note" && input.reference_invoice_id) {
        const orig = await tx.invoice.findFirst({
          where: {
            id: input.reference_invoice_id,
            company_id: ctx.companyId,
            ...(profile ? { fiscal_profile_id: profile.id } : {}),
          },
        });
        if (!orig) {
          throw new ApiV1DomainError(
            "Facture d'origine introuvable pour cet avoir",
            "RESOURCE_NOT_FOUND",
            404
          );
        }
        if (orig.mecef_state !== "confirmed" && orig.mecef_status !== "normalized") {
          throw new ApiV1DomainError(
            "L'avoir ne peut porter que sur une facture deja certifiee e-MECeF",
            "VALIDATION_ERROR",
            422
          );
        }

        const existingCredits = await tx.invoice.aggregate({
          where: {
            company_id: ctx.companyId,
            type: "credit_note",
            reference_invoice_id: orig.id,
            status: { not: "cancelled" },
          },
          _sum: { total_ttc: true },
        });
        const cumulativeCredits =
          toNumber(existingCredits._sum.total_ttc) + total_ttc;
        if (cumulativeCredits > toNumber(orig.total_ttc) + 0.01) {
          throw new ApiV1DomainError(
            `Le cumul des avoirs (${Math.round(cumulativeCredits)} FCFA) depasse le montant TTC de la facture d'origine (${Math.round(toNumber(orig.total_ttc))} FCFA)`,
            "CREDIT_NOTE_EXCEEDS_ORIGINAL",
            422
          );
        }

        resolvedOriginalRef = orig.mecef_dgi_code || resolvedOriginalRef;
      }

      const prefix =
        input.type === "invoice" ? "FAC" : input.type === "quote" ? "DEV" : "AVO";
      const reference = await nextFormattedReference(
        tx,
        ctx.companyId,
        prefix,
        input.issue_date
      );

      const invoice = await tx.invoice.create({
        data: {
          company_id: ctx.companyId,
          external_ref: storedExternalRef,
          reference_invoice_id: input.reference_invoice_id ?? null,
          type: input.type,
          reference,
          client_id: client.id,
          created_by: ctx.userId ?? null,
          api_key_id: ctx.apiKeyId ?? null,
          partner_app_id: ctx.partnerAppId ?? null,
          fiscal_profile_id: profile?.id ?? null,
          branch_name: resolvedBranchName,
          operator_name: resolvedOperatorName,
          is_web_accounting_synced: isWebAccountingSynced,
          subtotal_ht,
          vat_amount,
          total_ttc,
          issue_date: input.issue_date,
          due_date: input.due_date,
          notes: input.notes ?? null,
          payment_method: input.payment_method ?? null,
          tax_regime: effectiveTaxRegime,
          tax_rate: isTps ? 0 : 18,
          vat_exemption_reason: isTps
            ? "Entreprise au regime TPS - TVA non applicable"
            : null,
          mecef_dgi_code: input.mecef_dgi_code ?? null,
          mecef_nim: input.mecef_nim ?? null,
          mecef_status: input.mecef_status ?? "draft",
          mecef_state:
            input.type === "quote"
              ? "not_required"
              : input.mecef_status === "normalized"
              ? "confirmed"
              : "draft",
          mecef_uid: input.mecef_uid ?? null,
          mecef_original_ref: resolvedOriginalRef,
          aib_rate: input.aib_rate || "none",
          aib_amount,
          tourist_tax_amount: input.tourist_tax_amount || 0,
          additional_description: input.additional_description ?? null,
          commercial_message: input.commercial_message ?? null,
          lines: {
            create: processedLines.map((l) => ({
              description: l.description,
              quantity: l.quantity,
              unit_price: l.unit_price,
              vat_rate: l.vat_rate,
              amount: l.amount,
              tax_group: l.tax_group,
              tax_specific: l.tax_specific,
              accounting_account: l.accounting_account,
            })),
          },
        },
        include: {
          lines: true,
          client: true,
          payments: true,
          company: { select: COMPANY_ISSUER_SELECT },
          fiscal_profile: { select: FISCAL_PROFILE_ISSUER_SELECT },
        },
      });

      if (
        options?.createDraftAccountingEntryImmediately &&
        isWebAccountingSynced &&
        (invoice.type === "invoice" || invoice.type === "credit_note")
      ) {
        await AccountingService.createJournalEntry(
          {
            companyId: ctx.companyId,
            environment: ctx.environment,
            actorType: ctx.actorType,
            userId: ctx.userId,
            apiKeyId: ctx.apiKeyId,
            partnerAppId: ctx.partnerAppId,
            requestId: ctx.requestId,
          },
          {
            date: invoice.issue_date,
            journal: "sales",
            reference: `${invoice.type === "invoice" ? "VTE" : "AVO"}-${invoice.reference}`,
            description: `${invoice.type === "invoice" ? "Vente" : "Avoir"} - ${invoice.reference} - ${client.name}`,
            lines: (() => {
              const otherTaxes = Math.max(0, Math.round(total_ttc - (subtotal_ht + vat_amount + aib_amount)));
              return invoice.type === "invoice"
                ? [
                    { account_code: "411", debit: total_ttc, credit: 0, third_party: client.id, description: "Créance client" },
                    { account_code: processedLines[0]?.accounting_account || "706", debit: 0, credit: subtotal_ht, description: "Chiffre d'affaires" },
                    ...(vat_amount > 0 ? [{ account_code: "4431", debit: 0, credit: vat_amount, description: "TVA facturée sur ventes" }] : []),
                    ...(aib_amount > 0 ? [{ account_code: "4471", debit: 0, credit: aib_amount, description: "AIB collecté à reverser" }] : []),
                    ...(otherTaxes > 0 ? [{ account_code: "446", debit: 0, credit: otherTaxes, description: "Autres taxes sur le chiffre d'affaires" }] : []),
                  ]
                : [
                    { account_code: "411", debit: 0, credit: total_ttc, third_party: client.id, description: "Avoir client" },
                    { account_code: processedLines[0]?.accounting_account || "706", debit: subtotal_ht, credit: 0, description: "Réduction CA" },
                    ...(vat_amount > 0 ? [{ account_code: "4431", debit: vat_amount, credit: 0, description: "Régularisation TVA" }] : []),
                    ...(aib_amount > 0 ? [{ account_code: "4471", debit: aib_amount, credit: 0, description: "Régularisation AIB" }] : []),
                    ...(otherTaxes > 0 ? [{ account_code: "446", debit: otherTaxes, credit: 0, description: "Régularisation autres taxes" }] : []),
                  ];
            })(),
            auto_validate: false,
          },
          tx
        );
      }

      return invoice;
    });

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      request_id: ctx.requestId,
      action: "CREATE",
      resource: "Invoice",
      resource_id: createdInvoice.id,
      new_data: {
        reference: createdInvoice.reference,
        type: createdInvoice.type,
        total_ttc: Math.round(toNumber(createdInvoice.total_ttc)),
      },
    });

    if (
      input.auto_normalize &&
      (createdInvoice.type === "invoice" || createdInvoice.type === "credit_note")
    ) {
      const outcome = await MecefStateMachineService.normalizeInvoiceWithStateMachine({
        companyId: ctx.companyId,
        invoiceId: createdInvoice.id,
        environment: ctx.environment,
        mode: input.normalization_mode || "sync",
        requireCompanyTokenInLive: options?.requireCompanyMecefTokenInLive,
      });

      return {
        invoice: outcome.invoice,
        acceptedAsync: outcome.timedOutOrAsync,
      };
    }

    return {
      invoice: createdInvoice,
      acceptedAsync: false,
    };
  }

  static async updateDraft(
    ctx: InvoiceActorContext,
    invoiceId: string,
    patch: Partial<CreateInvoiceInput>
  ) {
    const existing = await this.getById(ctx.companyId, invoiceId, ctx.fiscalProfileId);
    if (existing.status !== "draft" || (existing.mecef_state !== "draft" && existing.mecef_state !== "not_required")) {
      throw new ApiV1DomainError(
        "Facture figee : seules les factures en brouillon non soumises a la DGI peuvent etre modifiees",
        "INVOICE_IMMUTABLE",
        422
      );
    }

    const company = await prisma.company.findUnique({ where: { id: ctx.companyId } });
    const isTps = (existing.fiscal_profile?.tax_regime || company?.tax_regime) === "tps";

    const updated = await prisma.$transaction(async (tx) => {
      let subtotal_ht = toNumber(existing.subtotal_ht);
      let vat_amount = toNumber(existing.vat_amount);
      let aib_amount = toNumber(existing.aib_amount);
      let total_ttc = toNumber(existing.total_ttc);

      if (patch.lines) {
        const totals = computeInvoiceTotals(
          patch.lines,
          Boolean(isTps),
          patch.aib_rate || existing.aib_rate,
          patch.aib_amount,
          toNumber(existing.tourist_tax_amount),
          patch.price_mode || "tax_exclusive"
        );
        subtotal_ht = totals.subtotal_ht;
        vat_amount = totals.vat_amount;
        aib_amount = totals.aib_amount;
        total_ttc = totals.total_ttc;

        await tx.invoiceLine.deleteMany({ where: { invoice_id: existing.id } });
        await tx.invoiceLine.createMany({
          data: totals.processedLines.map((l) => ({
            invoice_id: existing.id,
            description: l.description,
            quantity: l.quantity,
            unit_price: l.unit_price,
            vat_rate: l.vat_rate,
            amount: l.amount,
            tax_group: l.tax_group,
            tax_specific: l.tax_specific,
            accounting_account: l.accounting_account,
          })),
        });
      }

      return tx.invoice.update({
        where: { id: existing.id },
        data: {
          ...(patch.client_id ? { client_id: patch.client_id } : {}),
          ...(patch.issue_date ? { issue_date: patch.issue_date } : {}),
          ...(patch.due_date ? { due_date: patch.due_date } : {}),
          ...(patch.payment_method !== undefined ? { payment_method: patch.payment_method } : {}),
          ...(patch.aib_rate ? { aib_rate: patch.aib_rate } : {}),
          ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
          ...(patch.additional_description !== undefined
            ? { additional_description: patch.additional_description }
            : {}),
          ...(patch.commercial_message !== undefined
            ? { commercial_message: patch.commercial_message }
            : {}),
          ...(patch.operator_name !== undefined || patch.cashier_name !== undefined
            ? { operator_name: patch.operator_name ?? patch.cashier_name }
            : {}),
          ...(patch.branch_name !== undefined ? { branch_name: patch.branch_name } : {}),
          subtotal_ht,
          vat_amount,
          aib_amount,
          total_ttc,
        },
        include: {
          lines: true,
          client: true,
          payments: true,
          company: { select: COMPANY_ISSUER_SELECT },
          fiscal_profile: { select: FISCAL_PROFILE_ISSUER_SELECT },
        },
      });
    });

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      request_id: ctx.requestId,
      action: "UPDATE",
      resource: "Invoice",
      resource_id: updated.id,
      old_data: { reference: existing.reference, total_ttc: toNumber(existing.total_ttc) },
      new_data: { total_ttc: toNumber(updated.total_ttc) },
    });

    return updated;
  }

  static async deleteDraft(ctx: InvoiceActorContext, invoiceId: string) {
    const existing = await this.getById(ctx.companyId, invoiceId, ctx.fiscalProfileId);
    if (
      existing.status !== "draft" ||
      (existing.mecef_state !== "draft" && existing.mecef_state !== "not_required")
    ) {
      throw new ApiV1DomainError(
        "Suppression interdite : une facture soumise ou certifiee ne peut jamais etre supprimee (emettez un avoir).",
        "INVOICE_IMMUTABLE",
        422
      );
    }

    await prisma.invoice.delete({ where: { id: existing.id } });

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      request_id: ctx.requestId,
      action: "DELETE",
      resource: "Invoice",
      resource_id: existing.id,
      old_data: { reference: existing.reference },
    });

    return { deleted: true, id: existing.id };
  }

  static async convertQuoteToInvoice(
    ctx: InvoiceActorContext,
    quoteId: string,
    options?: {
      auto_normalize?: boolean;
      normalization_mode?: "sync" | "async";
      issue_date?: Date;
      due_date?: Date;
      requireCompanyMecefTokenInLive?: boolean;
    }
  ) {
    const quote = await prisma.invoice.findFirst({
      where: {
        id: quoteId,
        company_id: ctx.companyId,
        type: "quote",
        ...(ctx.fiscalProfileId ? { fiscal_profile_id: ctx.fiscalProfileId } : {}),
      },
      include: { lines: true, client: true, company: true, fiscal_profile: true },
    });
    if (!quote) {
      throw new ApiV1DomainError("Proforma (devis) introuvable", "RESOURCE_NOT_FOUND", 404);
    }
    if (quote.status === "cancelled") {
      throw new ApiV1DomainError("Cette proforma est annulee", "VALIDATION_ERROR", 422);
    }

    const issueDate = options?.issue_date ?? new Date();
    const dueDate =
      options?.due_date ?? new Date(issueDate.getTime() + 30 * 24 * 60 * 60 * 1000);
    const effectiveRegime = quote.fiscal_profile?.tax_regime || quote.company.tax_regime;
    const isTps = effectiveRegime === "tps";

    const quoteHasFractionalHt = quote.lines.some((l) => {
      const u = toNumber(l.unit_price);
      return toNumber(l.vat_rate) > 0 && Math.abs(u - Math.round(u)) > 0.0001;
    });

    const totals = computeInvoiceTotals(
      quote.lines.map((l) => {
        const unitHt = toNumber(l.unit_price);
        const vatRate = toNumber(l.vat_rate);
        return {
          description: l.description,
          quantity: toNumber(l.quantity),
          ...(quoteHasFractionalHt
            ? { unit_price_ttc: toMecefPrice(unitHt, vatRate) }
            : { unit_price: unitHt }),
          vat_rate: vatRate,
          tax_group: l.tax_group,
          tax_specific: l.tax_specific ? toNumber(l.tax_specific) : undefined,
          accounting_account: l.accounting_account ?? undefined,
        };
      }),
      isTps,
      quote.aib_rate,
      toNumber(quote.aib_amount),
      toNumber(quote.tourist_tax_amount),
      quoteHasFractionalHt ? "tax_inclusive" : "tax_exclusive"
    );

    const convertedTx = await prisma.$transaction(async (tx) => {
      const reference = await nextFormattedReference(tx, ctx.companyId, "FAC", issueDate);

      const newInv = await tx.invoice.create({
        data: {
          company_id: ctx.companyId,
          type: "invoice",
          source_quote_id: quote.id,
          reference,
          client_id: quote.client_id,
          created_by: ctx.userId ?? null,
          api_key_id: ctx.apiKeyId ?? null,
          partner_app_id: ctx.partnerAppId ?? null,
          fiscal_profile_id: quote.fiscal_profile_id ?? ctx.fiscalProfileId ?? null,
          branch_name: quote.branch_name ?? null,
          operator_name: quote.operator_name ?? null,
          is_web_accounting_synced: quote.is_web_accounting_synced,
          subtotal_ht: totals.subtotal_ht,
          vat_amount: totals.vat_amount,
          total_ttc: totals.total_ttc,
          issue_date: issueDate,
          due_date: dueDate,
          notes: quote.notes,
          payment_method: quote.payment_method,
          tax_regime: effectiveRegime,
          tax_rate: isTps ? 0 : 18,
          vat_exemption_reason: isTps ? "Regime TPS - TVA non applicable" : null,
          aib_rate: quote.aib_rate,
          aib_amount: totals.aib_amount,
          tourist_tax_amount: toNumber(quote.tourist_tax_amount),
          additional_description: quote.additional_description,
          commercial_message: quote.commercial_message,
          lines: {
            create: totals.processedLines.map((l) => ({
              description: l.description,
              quantity: l.quantity,
              unit_price: l.unit_price,
              vat_rate: l.vat_rate,
              amount: l.amount,
              tax_group: l.tax_group,
              tax_specific: l.tax_specific,
              accounting_account: l.accounting_account,
            })),
          },
        },
        include: {
          lines: true,
          client: true,
          payments: true,
          company: { select: COMPANY_ISSUER_SELECT },
          fiscal_profile: { select: FISCAL_PROFILE_ISSUER_SELECT },
        },
      });

      await tx.invoice.update({
        where: { id: quote.id },
        data: { status: "sent" },
      });

      const enqueued = await enqueueWebhookEvent(tx, {
        companyId: ctx.companyId,
        environment: ctx.environment,
        event: "invoice.converted",
        data: {
          quote_id: quote.id,
          quote_reference: quote.reference,
          invoice_id: newInv.id,
          invoice_reference: newInv.reference,
          total_ttc: totals.total_ttc,
          currency: "XOF",
        },
      });

      return { newInv, enqueued };
    });

    const converted = convertedTx.newInv;
    triggerWebhookDispatchAfterCommit(convertedTx.enqueued);

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      request_id: ctx.requestId,
      action: "CREATE",
      resource: "Invoice",
      resource_id: converted.id,
      new_data: {
        reference: converted.reference,
        converted_from_quote_id: quote.id,
        total_ttc: totals.total_ttc,
      },
    });

    if (options?.auto_normalize) {
      const outcome = await MecefStateMachineService.normalizeInvoiceWithStateMachine({
        companyId: ctx.companyId,
        invoiceId: converted.id,
        environment: ctx.environment,
        mode: options.normalization_mode || "sync",
        requireCompanyTokenInLive: options.requireCompanyMecefTokenInLive,
      });
      return { invoice: outcome.invoice, acceptedAsync: outcome.timedOutOrAsync };
    }

    return { invoice: converted, acceptedAsync: false };
  }

  static async validateAndNormalize(
    ctx: InvoiceActorContext,
    invoiceId: string,
    options?: { mode?: "sync" | "async"; requireCompanyTokenInLive?: boolean }
  ) {
    const invoice = await this.getById(ctx.companyId, invoiceId, ctx.fiscalProfileId);
    if (invoice.type === "quote") {
      throw new ApiV1DomainError(
        "Une proforma ne peut pas etre validee fiscalement (convertissez-la d'abord en facture)",
        "VALIDATION_ERROR",
        422
      );
    }
    if (invoice.status === "cancelled") {
      throw new ApiV1DomainError("Cette facture est annulee", "INVOICE_IMMUTABLE", 422);
    }

    const outcome = await MecefStateMachineService.normalizeInvoiceWithStateMachine({
      companyId: ctx.companyId,
      invoiceId: invoice.id,
      environment: ctx.environment,
      mode: options?.mode || "sync",
      requireCompanyTokenInLive: options?.requireCompanyTokenInLive,
    });

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      request_id: ctx.requestId,
      action: "VALIDATE",
      resource: "Invoice",
      resource_id: invoice.id,
      new_data: { mecef_state: outcome.state },
    });

    return outcome;
  }

  static async recordPayment(
    ctx: InvoiceActorContext,
    invoiceId: string,
    input: {
      external_ref?: string;
      amount: number;
      payment_date: Date;
      payment_method: string;
      reference?: string;
    }
  ) {
    const invoice = await this.getById(ctx.companyId, invoiceId, ctx.fiscalProfileId);
    if (invoice.status === "cancelled") {
      throw new ApiV1DomainError("Impossible d'encaisser une facture annulee", "VALIDATION_ERROR", 422);
    }
    if (invoice.status === "paid") {
      throw new ApiV1DomainError("Cette facture est deja entierement payee", "VALIDATION_ERROR", 422);
    }
    if (invoice.type === "quote") {
      throw new ApiV1DomainError("Impossible d'encaisser un devis", "VALIDATION_ERROR", 422);
    }

    // Clarification Q2 : autorise sur facture soumise (submitted / unknown) ou confirmee (confirmed),
    // mais si encore strictement draft (jamais soumise) ou definitivement rejetee, on bloque sur API v1?
    // Non : pour compatibilite web si sent, on autorise des que non draft OU si sent.
    if (invoice.status === "draft" && invoice.mecef_state === "draft") {
      throw new ApiV1DomainError(
        "Validez ou soumettez la facture avant d'enregistrer un reglement",
        "VALIDATION_ERROR",
        422
      );
    }

    const totalPaid = invoice.payments.reduce((s, p) => s + toNumber(p.amount), 0);
    const totalTtc = toNumber(invoice.total_ttc);
    const remaining = Math.round((totalTtc - totalPaid) * 100) / 100;

    if (input.amount > remaining + 0.01) {
      throw new ApiV1DomainError(
        `Le montant (${input.amount} FCFA) depasse le solde restant du (${remaining} FCFA)`,
        "VALIDATION_ERROR",
        422
      );
    }

    const paymentTx = await prisma.$transaction(async (tx) => {
      if (input.external_ref) {
        const dup = await tx.invoicePayment.findUnique({
          where: {
            company_id_external_ref: {
              company_id: ctx.companyId,
              external_ref: input.external_ref,
            },
          },
        });
        if (dup) {
          throw new ApiV1DomainError(
            `Un paiement existe deja avec external_ref '${input.external_ref}'`,
            "DUPLICATE_EXTERNAL_REF",
            409
          );
        }
      }

      const createdPayment = await tx.invoicePayment.create({
        data: {
          invoice_id: invoice.id,
          company_id: ctx.companyId,
          external_ref: input.external_ref ?? null,
          amount: input.amount,
          payment_date: input.payment_date,
          payment_method: input.payment_method,
          reference: input.reference ?? null,
          api_key_id: ctx.apiKeyId ?? null,
          partner_app_id: ctx.partnerAppId ?? null,
        },
      });

      const isFullyPaid = Math.abs(remaining - input.amount) < 0.01 || totalPaid + input.amount >= totalTtc - 0.01;
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: isFullyPaid ? "paid" : "sent" },
      });

      if (invoice.is_web_accounting_synced !== false) {
        await AccountingService.recordPaymentEntry(tx, {
          companyId: ctx.companyId,
          invoiceReference: invoice.reference,
          clientId: invoice.client_id,
          amount: input.amount,
          paymentDate: input.payment_date,
          paymentMethod: input.payment_method,
          userId: ctx.userId,
          apiKeyId: ctx.apiKeyId,
          partnerAppId: ctx.partnerAppId,
        });
      }

      const enqueued = await enqueueWebhookEvent(tx, {
        companyId: ctx.companyId,
        environment: ctx.environment,
        event: "invoice.paid",
        data: {
          invoice_id: invoice.id,
          reference: invoice.reference,
          payment_id: createdPayment.id,
          amount: input.amount,
          payment_method: input.payment_method,
          is_fully_paid: isFullyPaid,
          currency: "XOF",
        },
      });

      return { createdPayment, enqueued };
    });

    const payment = paymentTx.createdPayment;
    triggerWebhookDispatchAfterCommit(paymentTx.enqueued);

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      request_id: ctx.requestId,
      action: "CREATE",
      resource: "InvoicePayment",
      resource_id: payment.id,
      new_data: {
        invoice_id: invoice.id,
        amount: input.amount,
        payment_method: input.payment_method,
      },
    });

    return payment;
  }

  static async listPayments(
    companyId: string,
    invoiceId: string,
    fiscalProfileId?: string | null
  ) {
    const invoice = await this.getById(companyId, invoiceId, fiscalProfileId);
    const totalPaid = Math.round(
      invoice.payments.reduce((s, p) => s + toNumber(p.amount), 0)
    );
    const totalTtc = Math.round(toNumber(invoice.total_ttc));

    return {
      invoice_id: invoice.id,
      reference: invoice.reference,
      currency: "XOF",
      total_ttc: totalTtc,
      amount_paid: totalPaid,
      amount_due: Math.max(0, totalTtc - totalPaid),
      payments: invoice.payments.map((p) => ({
        id: p.id,
        external_ref: p.external_ref ?? null,
        amount: Math.round(toNumber(p.amount)),
        payment_date: p.payment_date,
        payment_method: p.payment_method,
        reference: p.reference ?? null,
        created_at: p.created_at,
      })),
    };
  }

  static async listMecefLogs(
    companyId: string,
    invoiceId: string,
    fiscalProfileId?: string | null
  ) {
    await this.getById(companyId, invoiceId, fiscalProfileId);
    const logs = await prisma.mecefLog.findMany({
      where: { company_id: companyId, invoice_id: invoiceId },
      orderBy: { created_at: "desc" },
      take: 50,
    });

    return logs.map((l) => ({
      id: l.id,
      mode: l.mode,
      method: l.method,
      endpoint: l.endpoint,
      http_status: l.http_status,
      error_code: l.error_code,
      error_desc: l.error_desc,
      duration_ms: l.duration_ms,
      request_body: redactSecrets(l.request_body),
      response_body: redactSecrets(l.response_body),
      created_at: l.created_at,
    }));
  }

  static async getQrCodePayload(
    companyId: string,
    invoiceId: string,
    fiscalProfileId?: string | null
  ) {
    const invoice = await this.getById(companyId, invoiceId, fiscalProfileId);
    if (!invoice.mecef_dgi_code) {
      throw new ApiV1DomainError(
        "Aucun code MECeF/DGI n'est encore genere pour cette facture",
        "VALIDATION_ERROR",
        422
      );
    }

    const isSandbox = Boolean(
      invoice.company?.is_sandbox_tenant ||
        invoice.mecef_dgi_code.startsWith("SIM1-") ||
        invoice.mecef_dgi_code.startsWith("TEST-")
    );
    const verificationUrl =
      buildInvoiceVerificationUrl(invoice.mecef_dgi_code, invoice.mecef_nim, isSandbox) || "";
    const qrContent =
      buildRawQrContentFromInvoice(invoice) || verificationUrl;

    const qrDataUrl =
      invoice.mecef_qr_code ||
      (await QRCode.toDataURL(qrContent, {
        margin: 1,
        width: 220,
        errorCorrectionLevel: "M",
      }));
    const qrSvg = await QRCode.toString(qrContent, {
      type: "svg",
      margin: 1,
      width: 220,
    });

    return {
      invoice_id: invoice.id,
      reference: invoice.reference,
      fiscal_profile_id: invoice.fiscal_profile_id ?? null,
      branch_name: invoice.branch_name ?? invoice.fiscal_profile?.branch_name ?? null,
      operator_name: invoice.operator_name ?? null,
      qr_code_raw: qrContent,
      qr_code_data_url: qrDataUrl,
      qr_code_svg: qrSvg,
      verification_url: verificationUrl,
      dgi_code: invoice.mecef_dgi_code,
      nim: invoice.mecef_nim,
      counters: invoice.mecef_counters,
      datetime: invoice.mecef_datetime,
      is_sandbox: isSandbox,
    };
  }
}
