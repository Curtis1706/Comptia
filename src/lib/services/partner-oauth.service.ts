import crypto from "node:crypto";
import type { ApiEnvironment } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  generatePrefixedToken,
  hashApiKey,
  sha256Hex,
  timingSafeEqualStr,
} from "@/lib/crypto";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { logAction } from "@/lib/audit";
import { seedAccountsForCompany } from "@/lib/syscohada-seed";
import { provisionPartnerSubscriptionTx } from "@/lib/services/api-access.service";
import { API_V1_SCOPES } from "@/lib/validators/api-v1";

const AUTH_CODE_TTL_MS = 5 * 60 * 1000;
const ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 heure

export function verifyPkceS256(verifier: string, challenge: string): boolean {
  const digest = crypto.createHash("sha256").update(verifier, "utf8").digest("base64url");
  return timingSafeEqualStr(digest, challenge);
}

export class PartnerOAuthService {
  static async createAuthorizationCode(params: {
    partnerAppId: string;
    companyId: string;
    grantedByUserId: string;
    redirectUri: string;
    scopes: string[];
    environment: ApiEnvironment;
    codeChallenge?: string;
  }): Promise<{ code: string; expiresAt: Date }> {
    const app = await prisma.partnerApp.findUnique({
      where: { id: params.partnerAppId },
    });
    if (!app || !app.is_active) {
      throw new ApiV1DomainError("Application partenaire inactive ou introuvable", "UNAUTHORIZED", 401);
    }
    if (!app.redirect_uris.includes(params.redirectUri)) {
      throw new ApiV1DomainError(
        "redirect_uri non enregistree pour cette application partenaire",
        "VALIDATION_ERROR",
        422
      );
    }

    const allowedScopeSet = new Set<string>(API_V1_SCOPES);
    const sanitizedScopes = params.scopes.filter((s) => allowedScopeSet.has(s));
    if (sanitizedScopes.length === 0) {
      throw new ApiV1DomainError("Aucun scope valide demande", "VALIDATION_ERROR", 422);
    }

    const rawCode = generatePrefixedToken("clw_code_", 24);
    const codeHash = sha256Hex(rawCode);
    const expiresAt = new Date(Date.now() + AUTH_CODE_TTL_MS);

    await prisma.$transaction(async (tx) => {
      await tx.partnerAuthCode.create({
        data: {
          partner_app_id: app.id,
          company_id: params.companyId,
          code_hash: codeHash,
          redirect_uri: params.redirectUri,
          scopes: sanitizedScopes,
          environment: params.environment,
          code_challenge: params.codeChallenge ?? null,
          expires_at: expiresAt,
        },
      });

      await tx.partnerCompanyLink.upsert({
        where: {
          partner_app_id_company_id: {
            partner_app_id: app.id,
            company_id: params.companyId,
          },
        },
        create: {
          partner_app_id: app.id,
          company_id: params.companyId,
          scopes: sanitizedScopes,
          environment: params.environment,
          status: "active",
          granted_by_id: params.grantedByUserId,
        },
        update: {
          scopes: sanitizedScopes,
          environment: params.environment,
          status: "active",
          granted_by_id: params.grantedByUserId,
          revoked_at: null,
        },
      });
    });

    await logAction({
      company_id: params.companyId,
      user_id: params.grantedByUserId,
      actor_type: "user",
      partner_app_id: app.id,
      action: "CREATE",
      resource: "PartnerCompanyLink",
      resource_id: `${app.id}:${params.companyId}`,
      new_data: {
        partner_name: app.name,
        scopes: sanitizedScopes,
        environment: params.environment,
      },
    });

    return { code: rawCode, expiresAt };
  }

  static async exchangeAuthorizationCode(params: {
    clientId: string;
    clientSecret: string;
    code: string;
    redirectUri?: string;
    codeVerifier?: string;
  }) {
    const app = await prisma.partnerApp.findUnique({
      where: { client_id: params.clientId },
    });
    if (!app || !app.is_active) {
      throw new ApiV1DomainError("Application partenaire invalide ou inactive", "UNAUTHORIZED", 401);
    }

    const secretHash = hashApiKey(params.clientSecret);
    if (!timingSafeEqualStr(secretHash, app.client_secret_hash)) {
      throw new ApiV1DomainError("client_secret invalide", "UNAUTHORIZED", 401);
    }

    const now = new Date();
    const codeHash = sha256Hex(params.code);
    const authCode = await prisma.partnerAuthCode.findUnique({
      where: { code_hash: codeHash },
    });

    if (!authCode || authCode.partner_app_id !== app.id) {
      throw new ApiV1DomainError("Code d'autorisation invalide", "UNAUTHORIZED", 401);
    }
    if (authCode.used_at || authCode.expires_at < now) {
      throw new ApiV1DomainError("Code d'autorisation deja utilise ou expire", "UNAUTHORIZED", 401);
    }
    if (params.redirectUri && authCode.redirect_uri !== params.redirectUri) {
      throw new ApiV1DomainError("redirect_uri ne correspond pas au code", "UNAUTHORIZED", 401);
    }
    if (authCode.code_challenge) {
      if (!params.codeVerifier || !verifyPkceS256(params.codeVerifier, authCode.code_challenge)) {
        throw new ApiV1DomainError("Echec verification PKCE code_verifier", "UNAUTHORIZED", 401);
      }
    }

    // Consommation atomique a usage unique
    const consumed = await prisma.partnerAuthCode.updateMany({
      where: {
        id: authCode.id,
        used_at: null,
        expires_at: { gte: now },
      },
      data: { used_at: now },
    });
    if (consumed.count === 0) {
      throw new ApiV1DomainError("Code d'autorisation deja consomme", "UNAUTHORIZED", 401);
    }

    return this.issueTokenPair({
      partnerAppId: app.id,
      companyId: authCode.company_id,
      scopes: authCode.scopes,
      environment: authCode.environment,
    });
  }

  static async refreshAccessToken(params: {
    clientId: string;
    clientSecret: string;
    refreshToken: string;
  }) {
    const app = await prisma.partnerApp.findUnique({
      where: { client_id: params.clientId },
    });
    if (!app || !app.is_active) {
      throw new ApiV1DomainError("Application partenaire invalide ou inactive", "UNAUTHORIZED", 401);
    }

    const secretHash = hashApiKey(params.clientSecret);
    if (!timingSafeEqualStr(secretHash, app.client_secret_hash)) {
      throw new ApiV1DomainError("client_secret invalide", "UNAUTHORIZED", 401);
    }

    const refreshHash = sha256Hex(params.refreshToken);
    const existing = await prisma.partnerAccessToken.findUnique({
      where: { refresh_hash: refreshHash },
    });
    if (!existing || existing.partner_app_id !== app.id || existing.revoked_at) {
      throw new ApiV1DomainError("refresh_token invalide ou revoque", "UNAUTHORIZED", 401);
    }

    const link = await prisma.partnerCompanyLink.findUnique({
      where: {
        partner_app_id_company_id: {
          partner_app_id: app.id,
          company_id: existing.company_id,
        },
      },
    });
    if (!link || link.status !== "active" || link.revoked_at) {
      throw new ApiV1DomainError("Liaison partenaire revoquee", "API_KEY_REVOKED", 401);
    }

    await prisma.partnerAccessToken.update({
      where: { id: existing.id },
      data: { revoked_at: new Date() },
    });

    return this.issueTokenPair({
      partnerAppId: app.id,
      companyId: existing.company_id,
      scopes: existing.scopes.filter((s) => link.scopes.includes(s)),
      environment: link.environment,
    });
  }

  private static async issueTokenPair(params: {
    partnerAppId: string;
    companyId: string;
    scopes: string[];
    environment: ApiEnvironment;
  }) {
    const rawAccess = generatePrefixedToken("clw_ptok_", 24);
    const rawRefresh = generatePrefixedToken("clw_pref_", 24);
    const expiresAt = new Date(Date.now() + ACCESS_TOKEN_TTL_MS);

    await prisma.partnerAccessToken.create({
      data: {
        partner_app_id: params.partnerAppId,
        company_id: params.companyId,
        token_hash: sha256Hex(rawAccess),
        refresh_hash: sha256Hex(rawRefresh),
        scopes: params.scopes,
        environment: params.environment,
        expires_at: expiresAt,
      },
    });

    return {
      access_token: rawAccess,
      refresh_token: rawRefresh,
      token_type: "Bearer",
      expires_in: Math.floor(ACCESS_TOKEN_TTL_MS / 1000),
      scope: params.scopes.join(" "),
      company_id: params.companyId,
      environment: params.environment,
    };
  }

  static async provisionPartnerCompany(params: {
    partnerAppId: string;
    name: string;
    ifu: string;
    rccm?: string;
    email: string;
    taxRegime: "auto_entrepreneur" | "micro" | "simplifie" | "reel" | "tps";
    environment: ApiEnvironment;
    scopes: string[];
  }) {
    const app = await prisma.partnerApp.findUnique({
      where: { id: params.partnerAppId },
    });
    if (!app || !app.is_active) {
      throw new ApiV1DomainError("Application partenaire inactive", "UNAUTHORIZED", 401);
    }
    if (!app.is_verified) {
      throw new ApiV1DomainError(
        "Provisionnement refuse : cette PartnerApp doit d'abord etre verifiee (is_verified=true) apres validation juridique.",
        "PARTNER_NOT_VERIFIED",
        403
      );
    }

    const existing = await prisma.company.findFirst({
      where: { ifu: params.ifu, is_sandbox_tenant: false },
    });

    const company = existing
      ? existing
      : await prisma.$transaction(async (tx) => {
          const created = await tx.company.create({
            data: {
              name: params.name,
              ifu: params.ifu,
              rccm: params.rccm ?? null,
              email: params.email.toLowerCase().trim(),
              tax_regime: params.taxRegime,
              is_sandbox_tenant: false,
            },
          });
          await seedAccountsForCompany(tx, created.id);
          return created;
        });

    await prisma.$transaction(async (tx) => {
      await tx.partnerCompanyLink.upsert({
        where: {
          partner_app_id_company_id: {
            partner_app_id: app.id,
            company_id: company.id,
          },
        },
        create: {
          partner_app_id: app.id,
          company_id: company.id,
          scopes: params.scopes,
          environment: params.environment,
          status: "active",
        },
        update: {
          scopes: params.scopes,
          environment: params.environment,
          status: "active",
          revoked_at: null,
        },
      });

      if (params.environment === "live") {
        await provisionPartnerSubscriptionTx(tx, {
          companyId: company.id,
          ifu: company.ifu,
          partnerAppId: app.id,
        });
      }
    });

    const tokens = await this.issueTokenPair({
      partnerAppId: app.id,
      companyId: company.id,
      scopes: params.scopes,
      environment: params.environment,
    });

    return {
      company: {
        id: company.id,
        name: company.name,
        ifu: company.ifu,
        email: company.email,
      },
      ...tokens,
    };
  }

  static async listCompanyLinks(companyId: string) {
    return prisma.partnerCompanyLink.findMany({
      where: { company_id: companyId },
      include: {
        partner_app: {
          select: {
            id: true,
            name: true,
            slug: true,
            owner_email: true,
            is_verified: true,
          },
        },
      },
      orderBy: { created_at: "desc" },
    });
  }

  static async revokeCompanyLink(companyId: string, linkId: string, revokedByUserId: string) {
    const link = await prisma.partnerCompanyLink.findFirst({
      where: { id: linkId, company_id: companyId },
      include: { partner_app: { select: { name: true } } },
    });
    if (!link) {
      throw new ApiV1DomainError("Autorisation partenaire introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const now = new Date();
    await prisma.$transaction([
      prisma.partnerCompanyLink.update({
        where: { id: link.id },
        data: { status: "revoked", revoked_at: now },
      }),
      prisma.partnerAccessToken.updateMany({
        where: {
          partner_app_id: link.partner_app_id,
          company_id: companyId,
          revoked_at: null,
        },
        data: { revoked_at: now },
      }),
    ]);

    await logAction({
      company_id: companyId,
      user_id: revokedByUserId,
      actor_type: "user",
      partner_app_id: link.partner_app_id,
      action: "DELETE",
      resource: "PartnerCompanyLink",
      resource_id: link.id,
      new_data: {
        partner_name: link.partner_app.name,
        revoked_at: now.toISOString(),
      },
    });

    return { id: link.id, status: "revoked", revoked_at: now };
  }
}
