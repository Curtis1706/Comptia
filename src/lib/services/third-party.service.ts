import { Prisma, type ThirdPartyType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { logAction } from "@/lib/audit";
import { toNumber } from "@/lib/accounting";

export interface ThirdPartyActorContext {
  companyId: string;
  actorType: "user" | "api_key" | "partner" | "system";
  userId?: string | null;
  apiKeyId?: string | null;
  partnerAppId?: string | null;
  requestId?: string | null;
}

export interface CreateThirdPartyInput {
  external_ref?: string;
  name: string;
  type: ThirdPartyType;
  ifu?: string;
  rccm?: string;
  address?: string;
  postal_code?: string;
  city?: string;
  country?: string;
  email?: string | null;
  phone?: string;
  payment_terms?: number;
}

export class ThirdPartyService {
  static async list(params: {
    companyId: string;
    page?: number;
    limit?: number;
    type?: ThirdPartyType;
    ifu?: string;
    externalRef?: string;
    search?: string;
    includeBalances?: boolean;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(100, Math.max(1, params.limit ?? 25));

    const where: Prisma.ThirdPartyWhereInput = {
      company_id: params.companyId,
      is_active: true,
      ...(params.type ? { type: params.type } : {}),
      ...(params.ifu ? { ifu: params.ifu } : {}),
      ...(params.externalRef ? { external_ref: params.externalRef } : {}),
      ...(params.search
        ? {
            OR: [
              { name: { contains: params.search, mode: "insensitive" } },
              { email: { contains: params.search, mode: "insensitive" } },
              { phone: { contains: params.search } },
              { ifu: { contains: params.search } },
              { external_ref: { contains: params.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.thirdParty.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: "asc" },
      }),
      prisma.thirdParty.count({ where }),
    ]);

    if (!params.includeBalances) {
      return { items, total, page, limit };
    }

    const withBalances = await Promise.all(
      items.map(async (tp) => {
        const agg = await prisma.journalLine.aggregate({
          where: {
            company_id: params.companyId,
            OR: [{ third_party: tp.id }, { third_party: tp.name }],
            entry: { status: { in: ["posted", "validated"] } },
          },
          _sum: { debit: true, credit: true },
        });
        const debit = toNumber(agg._sum.debit);
        const credit = toNumber(agg._sum.credit);
        const balance = tp.type === "client" ? debit - credit : credit - debit;
        return { ...tp, balance: Math.round(balance) };
      })
    );

    return { items: withBalances, total, page, limit };
  }

  static async getById(companyId: string, id: string) {
    const tp = await prisma.thirdParty.findFirst({
      where: { id, company_id: companyId },
    });
    if (!tp) {
      throw new ApiV1DomainError("Tiers introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const accountPrefix = tp.type === "client" ? "411" : "401";
    const lines = await prisma.journalLine.findMany({
      where: {
        company_id: companyId,
        account_code: { startsWith: accountPrefix },
        OR: [{ third_party: tp.id }, { third_party: tp.name }],
        entry: { status: { in: ["posted", "validated"] } },
      },
      select: { debit: true, credit: true },
    });

    const debit = lines.reduce((s, l) => s + toNumber(l.debit), 0);
    const credit = lines.reduce((s, l) => s + toNumber(l.credit), 0);
    const balance = tp.type === "client" ? debit - credit : credit - debit;

    return { ...tp, balance: Math.round(balance) };
  }

  static async createOrUpsert(ctx: ThirdPartyActorContext, input: CreateThirdPartyInput) {
    if (input.external_ref) {
      const existing = await prisma.thirdParty.findUnique({
        where: {
          company_id_external_ref: {
            company_id: ctx.companyId,
            external_ref: input.external_ref,
          },
        },
      });

      if (existing) {
        const updated = await prisma.thirdParty.update({
          where: { id: existing.id },
          data: {
            name: input.name,
            ifu: input.ifu ?? existing.ifu,
            rccm: input.rccm ?? existing.rccm,
            address: input.address ?? existing.address,
            postal_code: input.postal_code ?? existing.postal_code,
            city: input.city ?? existing.city,
            country: input.country ?? existing.country,
            email:
              input.email !== undefined
                ? input.email?.trim() || ""
                : existing.email,
            phone: input.phone ?? existing.phone,
            payment_terms: input.payment_terms ?? existing.payment_terms,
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
          action: "UPDATE",
          resource: "ThirdParty",
          resource_id: updated.id,
          old_data: existing,
          new_data: updated,
        });

        return { thirdParty: updated, created: false };
      }
    }

    const created = await prisma.thirdParty.create({
      data: {
        company_id: ctx.companyId,
        external_ref: input.external_ref ?? null,
        name: input.name,
        type: input.type,
        ifu: input.ifu ?? null,
        rccm: input.rccm ?? null,
        address: input.address ?? "",
        postal_code: input.postal_code ?? "",
        city: input.city ?? "",
        country: input.country ?? "Bénin",
        email: input.email?.trim() || "",
        phone: input.phone ?? null,
        payment_terms: input.payment_terms ?? null,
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
      resource: "ThirdParty",
      resource_id: created.id,
      new_data: created,
    });

    return { thirdParty: created, created: true };
  }

  static async batchUpsert(ctx: ThirdPartyActorContext, items: CreateThirdPartyInput[]) {
    if (items.length > 100) {
      throw new ApiV1DomainError(
        "Un lot ne peut pas contenir plus de 100 tiers",
        "VALIDATION_ERROR",
        422
      );
    }

    const results: Array<{
      index: number;
      external_ref: string | null;
      status: "created" | "updated" | "error";
      id?: string;
      error?: string;
    }> = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      try {
        const res = await this.createOrUpsert(ctx, item);
        results.push({
          index: i,
          external_ref: item.external_ref ?? null,
          status: res.created ? "created" : "updated",
          id: res.thirdParty.id,
        });
      } catch (err) {
        results.push({
          index: i,
          external_ref: item.external_ref ?? null,
          status: "error",
          error: err instanceof Error ? err.message : "Erreur insertion tiers",
        });
      }
    }

    return {
      processed: items.length,
      succeeded: results.filter((r) => r.status !== "error").length,
      failed: results.filter((r) => r.status === "error").length,
      results,
    };
  }

  static async update(
    ctx: ThirdPartyActorContext,
    id: string,
    patch: Partial<Omit<CreateThirdPartyInput, "type">> & { is_active?: boolean }
  ) {
    const existing = await prisma.thirdParty.findFirst({
      where: { id, company_id: ctx.companyId },
    });
    if (!existing) {
      throw new ApiV1DomainError("Tiers introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const updated = await prisma.thirdParty.update({
      where: { id: existing.id },
      data: {
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.ifu !== undefined ? { ifu: patch.ifu } : {}),
        ...(patch.rccm !== undefined ? { rccm: patch.rccm } : {}),
        ...(patch.address !== undefined ? { address: patch.address } : {}),
        ...(patch.postal_code !== undefined ? { postal_code: patch.postal_code } : {}),
        ...(patch.city !== undefined ? { city: patch.city } : {}),
        ...(patch.country !== undefined ? { country: patch.country } : {}),
        ...(patch.email !== undefined ? { email: patch.email?.trim() || "" } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
        ...(patch.payment_terms !== undefined ? { payment_terms: patch.payment_terms } : {}),
        ...(patch.is_active !== undefined ? { is_active: patch.is_active } : {}),
      },
    });

    await logAction({
      company_id: ctx.companyId,
      actor_type: ctx.actorType,
      user_id: ctx.userId,
      api_key_id: ctx.apiKeyId,
      partner_app_id: ctx.partnerAppId,
      request_id: ctx.requestId,
      action: "UPDATE",
      resource: "ThirdParty",
      resource_id: updated.id,
      old_data: existing,
      new_data: patch,
    });

    return updated;
  }

  static async getLedger(params: {
    companyId: string;
    thirdPartyId: string;
    cursor?: string;
    limit?: number;
  }) {
    const tp = await this.getById(params.companyId, params.thirdPartyId);
    const limit = Math.min(100, Math.max(1, params.limit ?? 50));

    const lines = await prisma.journalLine.findMany({
      where: {
        company_id: params.companyId,
        OR: [{ third_party: tp.id }, { third_party: tp.name }],
        entry: { status: { in: ["posted", "validated"] } },
      },
      include: {
        entry: {
          select: { id: true, reference: true, date: true, journal: true, description: true },
        },
      },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
    });

    const hasMore = lines.length > limit;
    const pageItems = hasMore ? lines.slice(0, limit) : lines;
    const nextCursor = hasMore ? pageItems[pageItems.length - 1]?.id ?? null : null;

    return {
      third_party: {
        id: tp.id,
        name: tp.name,
        type: tp.type,
        ifu: tp.ifu,
        external_ref: tp.external_ref,
        balance: tp.balance,
        currency: "XOF",
      },
      entries: pageItems.map((l) => ({
        id: l.id,
        entry_id: l.entry.id,
        entry_reference: l.entry.reference,
        date: l.entry.date,
        journal: l.entry.journal,
        account_code: l.account_code,
        description: l.description || l.entry.description,
        debit: Math.round(toNumber(l.debit)),
        credit: Math.round(toNumber(l.credit)),
        lettering_code: l.lettering_code,
      })),
      meta: {
        next_cursor: nextCursor,
        has_more: hasMore,
        limit,
      },
    };
  }
}
