import { prisma } from "@/lib/prisma";
import { generatePrefixedToken, sha256Hex } from "@/lib/crypto";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { InvoiceService, serializeInvoiceV1 } from "@/lib/services/invoice.service";

const DEFAULT_PUBLIC_TTL_MINUTES = 7 * 24 * 60; // 7 jours (Q6 Option A)

function getAppOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.AUTH_URL ||
    process.env.NEXTAUTH_URL ||
    "https://ceilow.com"
  ).replace(/\/+$/, "");
}

export class ApiPublicLinkService {
  static async createLink(params: {
    companyId: string;
    invoiceId: string;
    fiscalProfileId?: string | null;
    apiKeyId?: string | null;
    format?: "ticket" | "ticket58" | "a4";
    expiresInMinutes?: number;
    origin?: string;
  }) {
    const invoice = await InvoiceService.getById(
      params.companyId,
      params.invoiceId,
      params.fiscalProfileId
    );

    const ttlMinutes = Math.min(
      43200,
      Math.max(15, params.expiresInMinutes ?? DEFAULT_PUBLIC_TTL_MINUTES)
    );
    const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
    const defaultFormat = params.format || "ticket";

    const rawToken = generatePrefixedToken("clw_pub_", 24);
    const tokenHash = sha256Hex(rawToken);

    const created = await prisma.apiInvoicePublicLink.create({
      data: {
        invoice_id: invoice.id,
        company_id: params.companyId,
        fiscal_profile_id: invoice.fiscal_profile_id ?? null,
        token_hash: tokenHash,
        default_format: defaultFormat,
        expires_at: expiresAt,
        created_by_api_key_id: params.apiKeyId ?? null,
      },
    });

    const baseUrl = (params.origin || getAppOrigin()).replace(/\/+$/, "");

    return {
      link_id: created.id,
      url: `${baseUrl}/public/invoices/${rawToken}`,
      pdf_url: `${baseUrl}/api/public/invoices/${rawToken}/pdf?format=${defaultFormat}`,
      default_format: created.default_format,
      expires_at: created.expires_at.toISOString(),
    };
  }

  static async revokeLink(params: {
    companyId: string;
    invoiceId: string;
    linkId: string;
    fiscalProfileId?: string | null;
  }) {
    await InvoiceService.getById(
      params.companyId,
      params.invoiceId,
      params.fiscalProfileId
    );

    const link = await prisma.apiInvoicePublicLink.findFirst({
      where: {
        id: params.linkId,
        invoice_id: params.invoiceId,
        company_id: params.companyId,
      },
    });
    if (!link) {
      throw new ApiV1DomainError("Lien public introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const revokedAt = link.revoked_at ?? new Date();
    if (!link.revoked_at) {
      await prisma.apiInvoicePublicLink.update({
        where: { id: link.id },
        data: { revoked_at: revokedAt },
      });
    }

    return {
      revoked: true,
      link_id: link.id,
      revoked_at: revokedAt.toISOString(),
    };
  }

  static async resolveValidLink(rawToken: string): Promise<
    | {
        status: "ok";
        linkId: string;
        token: string;
        companyId: string;
        fiscalProfileId: string | null;
        defaultFormat: "ticket" | "ticket58" | "a4";
        expiresAt: string;
        invoice: ReturnType<typeof serializeInvoiceV1>;
      }
    | { status: "expired" }
    | { status: "not_found" }
  > {
    const clean = rawToken.trim();
    if (!clean || !clean.startsWith("clw_pub_")) {
      return { status: "not_found" };
    }

    const tokenHash = sha256Hex(clean);
    const link = await prisma.apiInvoicePublicLink.findUnique({
      where: { token_hash: tokenHash },
      include: {
        invoice: {
          include: {
            lines: true,
            client: true,
            payments: true,
            company: {
              select: {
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
              },
            },
            fiscal_profile: {
              select: {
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
              },
            },
          },
        },
      },
    });

    if (!link || !link.invoice) {
      return { status: "not_found" };
    }

    const now = new Date();
    if (link.revoked_at || link.expires_at <= now) {
      return { status: "expired" };
    }

    void prisma.apiInvoicePublicLink
      .update({
        where: { id: link.id },
        data: { view_count: { increment: 1 }, last_viewed_at: now },
      })
      .catch(() => {});

    const format =
      link.default_format === "ticket58" || link.default_format === "a4"
        ? link.default_format
        : "ticket";

    return {
      status: "ok",
      linkId: link.id,
      token: clean,
      companyId: link.company_id,
      fiscalProfileId: link.fiscal_profile_id,
      defaultFormat: format,
      expiresAt: link.expires_at.toISOString(),
      invoice: serializeInvoiceV1(link.invoice),
    };
  }
}
