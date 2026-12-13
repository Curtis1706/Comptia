import { randomUUID } from "node:crypto";
import type { ApiMecefTokenSource, Prisma, TaxRegime } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { logAction } from "@/lib/audit";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import {
  buildMecefRemediationSteps,
  resolveFiscalProfileMecefConfig,
  verifyDgiTokenAgainstIfu,
} from "@/lib/mecef";
import {
  API_TRIAL_DAYS,
  addDays,
  computeProfileBillingState,
  getOrCreateApiSubscription,
} from "@/lib/services/api-access.service";
import { getBeninBillingMonth } from "@/lib/services/api-usage.service";

export interface SerializedApiFiscalProfile {
  id: string;
  owner_company_id: string;
  parent_profile_id: string | null;
  profile_type: "establishment" | "branch";
  name: string;
  branch_name: string | null;
  ifu: string;
  rccm: string | null;
  address: string | null;
  city: string | null;
  country: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  logo_url: string | null;
  tax_regime: TaxRegime;
  mecef_token_source: ApiMecefTokenSource;
  mecef_mode: string;
  mecef_nim: string | null;
  mecef_verified: boolean;
  mecef_verified_at: string | null;
  has_token: boolean;
  sync_to_web_accounting: boolean;
  can_sync_web_accounting: boolean;
  can_import_web_token: boolean;
  billing_status: string;
  effective_billing_status: string;
  billing_frequency: string;
  monthly_fee_xof: number;
  annual_fee_xof: number;
  included_monthly_invoices: number;
  overage_unit_fee_xof: number;
  trial_started_at: string | null;
  trial_ends_at: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  payment_review_since: string | null;
  days_remaining: number | null;
  is_revoked: boolean;
  revoked_at: string | null;
  revoked_reason: string | null;
  is_active: boolean;
  keys_count: number;
  monthly_usage: {
    billing_month: string;
    certified_invoices: number;
    included_quota: number;
    overage_invoices: number;
    total_due_xof: number;
  };
  created_at: string;
}

function serializeProfile(
  profile: any,
  ownerCompany: { id: string; ifu: string; mecef_verified_at: Date | null; mecef_token_encrypted: string | null },
  monthlyUsage?: {
    billing_month: string;
    certified_invoices: number;
    included_quota: number;
    overage_invoices: number;
    total_due_xof: Prisma.Decimal | number;
  } | null,
  keysCount = 0
): SerializedApiFiscalProfile {
  const effective = computeProfileBillingState(profile);
  const sameIfuAsWeb = profile.ifu === ownerCompany.ifu;
  const webVerified = Boolean(ownerCompany.mecef_token_encrypted && ownerCompany.mecef_verified_at);
  const billingMonth = monthlyUsage?.billing_month || getBeninBillingMonth();

  return {
    id: profile.id,
    owner_company_id: profile.owner_company_id,
    parent_profile_id: profile.parent_profile_id ?? null,
    profile_type: profile.profile_type,
    name: profile.name,
    branch_name: profile.branch_name ?? null,
    ifu: profile.ifu,
    rccm: profile.rccm ?? null,
    address: profile.address ?? null,
    city: profile.city ?? null,
    country: profile.country,
    phone: profile.phone ?? null,
    email: profile.email ?? null,
    website: profile.website ?? null,
    logo_url: profile.logo_url ?? null,
    tax_regime: profile.tax_regime,
    mecef_token_source: profile.mecef_token_source,
    mecef_mode: profile.mecef_mode,
    mecef_nim: profile.mecef_nim ?? null,
    mecef_verified: Boolean(profile.mecef_verified_at),
    mecef_verified_at: profile.mecef_verified_at ? profile.mecef_verified_at.toISOString() : null,
    has_token: Boolean(
      profile.mecef_token_encrypted ||
        (profile.mecef_token_source === "inherited_from_parent" &&
          profile.parent_profile?.mecef_token_encrypted)
    ),
    sync_to_web_accounting: sameIfuAsWeb ? Boolean(profile.sync_to_web_accounting) : false,
    can_sync_web_accounting: sameIfuAsWeb,
    can_import_web_token: sameIfuAsWeb && webVerified,
    billing_status: profile.billing_status,
    effective_billing_status: effective.effectiveStatus,
    billing_frequency: profile.billing_frequency,
    monthly_fee_xof: Math.round(Number(profile.monthly_fee_xof)),
    annual_fee_xof: Math.round(Number(profile.annual_fee_xof)),
    included_monthly_invoices: profile.included_monthly_invoices,
    overage_unit_fee_xof: Math.round(Number(profile.overage_unit_fee_xof)),
    trial_started_at: profile.trial_started_at ? profile.trial_started_at.toISOString() : null,
    trial_ends_at: profile.trial_ends_at ? profile.trial_ends_at.toISOString() : null,
    current_period_start: profile.current_period_start
      ? profile.current_period_start.toISOString()
      : null,
    current_period_end: profile.current_period_end
      ? profile.current_period_end.toISOString()
      : null,
    payment_review_since: profile.payment_review_since
      ? profile.payment_review_since.toISOString()
      : null,
    days_remaining: effective.daysRemaining,
    is_revoked: Boolean(profile.revoked_at),
    revoked_at: profile.revoked_at ? profile.revoked_at.toISOString() : null,
    revoked_reason: profile.revoked_reason ?? null,
    is_active: Boolean(profile.is_active),
    keys_count: keysCount,
    monthly_usage: {
      billing_month: billingMonth,
      certified_invoices: monthlyUsage?.certified_invoices ?? 0,
      included_quota: monthlyUsage?.included_quota ?? profile.included_monthly_invoices,
      overage_invoices: monthlyUsage?.overage_invoices ?? 0,
      total_due_xof: monthlyUsage ? Math.round(Number(monthlyUsage.total_due_xof)) : 0,
    },
    created_at: profile.created_at.toISOString(),
  };
}

function wrapDgiVerificationError(err: any): ApiV1DomainError {
  const code = err?.code || "MECEF_DGI_UNREACHABLE";
  const status = err?.httpStatus || (code === "MECEF_DGI_UNREACHABLE" ? 502 : 422);
  return new ApiV1DomainError(
    err?.message || "Verification DGI e-MECeF impossible",
    code,
    status,
    undefined,
    err?.details || {
      remediation_steps: buildMecefRemediationSteps(code),
    }
  );
}

export class ApiFiscalProfileService {
  static async listProfilesForOwner(ownerCompanyId: string) {
    const billingMonth = getBeninBillingMonth();
    const [ownerCompany, sub, profiles, usages, keyCounts] = await Promise.all([
      prisma.company.findUnique({
        where: { id: ownerCompanyId },
        select: {
          id: true,
          name: true,
          ifu: true,
          rccm: true,
          address: true,
          city: true,
          phone: true,
          email: true,
          tax_regime: true,
          mecef_token_encrypted: true,
          mecef_nim_configured: true,
          mecef_mode_override: true,
          mecef_verified_at: true,
        },
      }),
      getOrCreateApiSubscription(ownerCompanyId),
      prisma.apiFiscalProfile.findMany({
        where: { owner_company_id: ownerCompanyId },
        include: {
          parent_profile: {
            select: { id: true, name: true, mecef_token_encrypted: true, mecef_nim: true },
          },
        },
        orderBy: [{ profile_type: "asc" }, { created_at: "asc" }],
      }),
      prisma.apiProfileMonthlyUsage.findMany({
        where: { owner_company_id: ownerCompanyId, billing_month: billingMonth },
      }),
      prisma.apiKey.groupBy({
        by: ["fiscal_profile_id"],
        where: {
          company_id: ownerCompanyId,
          revoked_at: null,
          fiscal_profile_id: { not: null },
        },
        _count: { _all: true },
      }),
    ]);

    if (!ownerCompany) {
      throw new ApiV1DomainError("Entreprise introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const usageMap = new Map(usages.map((u) => [u.fiscal_profile_id, u]));
    const countMap = new Map(
      keyCounts
        .filter((k) => Boolean(k.fiscal_profile_id))
        .map((k) => [k.fiscal_profile_id as string, k._count._all])
    );

    const now = new Date();
    const isInitialTrialActive = Boolean(
      sub.billing_status === "trialing" && sub.trial_ends_at && sub.trial_ends_at > now
    );
    const canClaimFirstTrial = sub.billing_status === "not_started";

    return {
      profiles: profiles.map((p) =>
        serializeProfile(
          p,
          ownerCompany,
          usageMap.get(p.id) || null,
          countMap.get(p.id) || 0
        )
      ),
      web_company_mecef: {
        company_id: ownerCompany.id,
        name: ownerCompany.name,
        ifu: ownerCompany.ifu,
        rccm: ownerCompany.rccm,
        address: ownerCompany.address,
        city: ownerCompany.city,
        phone: ownerCompany.phone,
        email: ownerCompany.email,
        tax_regime: ownerCompany.tax_regime,
        mecef_verified: Boolean(
          ownerCompany.mecef_token_encrypted && ownerCompany.mecef_verified_at
        ),
        mecef_nim: ownerCompany.mecef_nim_configured,
        mecef_mode: ownerCompany.mecef_mode_override || "production",
        mecef_verified_at: ownerCompany.mecef_verified_at?.toISOString() ?? null,
      },
      trial_context: {
        is_initial_trial_active: isInitialTrialActive,
        can_start_initial_trial: canClaimFirstTrial,
        trial_ends_at: sub.trial_ends_at?.toISOString() ?? null,
        monthly_fee_xof: Math.round(Number(sub.monthly_fee_xof)),
        annual_fee_xof: Math.round(Number(sub.annual_fee_xof)),
        included_monthly_invoices: sub.included_monthly_invoices,
        overage_unit_fee_xof: Math.round(Number(sub.overage_unit_fee_xof)),
      },
    };
  }

  static async preSaveTestMecef(params: {
    companyId: string;
    ifu: string;
    token: string;
    mode: "sandbox" | "production";
  }) {
    try {
      const verified = await verifyDgiTokenAgainstIfu({
        token: params.token,
        mode: params.mode,
        expectedIfu: params.ifu,
        companyId: params.companyId,
      });
      return {
        connected: true,
        ifu: verified.ifu,
        nim: verified.nim,
        mode: verified.mode,
        verified_at: new Date().toISOString(),
        dgi_status: verified.status,
      };
    } catch (err) {
      throw wrapDgiVerificationError(err);
    }
  }

  static async createProfile(params: {
    ownerCompanyId: string;
    userId: string;
    input: {
      profile_type: "establishment" | "branch";
      parent_profile_id?: string | null;
      name: string;
      branch_name?: string | null;
      ifu?: string;
      rccm?: string | null;
      address?: string | null;
      city?: string | null;
      country?: string;
      phone?: string | null;
      email?: string | null;
      website?: string | null;
      logo_url?: string | null;
      tax_regime?: TaxRegime;
      mecef_token_source: ApiMecefTokenSource;
      mecef_token?: string | null;
      mecef_mode: "sandbox" | "production";
      sync_to_web_accounting?: boolean;
    };
  }) {
    const [ownerCompany, sub] = await Promise.all([
      prisma.company.findUnique({
        where: { id: params.ownerCompanyId },
      }),
      getOrCreateApiSubscription(params.ownerCompanyId),
    ]);

    if (!ownerCompany) {
      throw new ApiV1DomainError("Entreprise introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    if (sub.access_status !== "approved") {
      throw new ApiV1DomainError(
        "Votre acces API Production doit d'abord etre approuve avant d'ajouter un etablissement ou une filiale.",
        "API_PRODUCTION_NOT_APPROVED",
        403
      );
    }

    const { input } = params;
    let parentProfile: any = null;
    if (input.profile_type === "branch") {
      parentProfile = await prisma.apiFiscalProfile.findFirst({
        where: {
          id: input.parent_profile_id || "",
          owner_company_id: params.ownerCompanyId,
        },
      });
      if (!parentProfile) {
        throw new ApiV1DomainError(
          "Etablissement parent introuvable pour cette filiale",
          "RESOURCE_NOT_FOUND",
          404
        );
      }
      if (parentProfile.revoked_at || !parentProfile.is_active) {
        throw new ApiV1DomainError(
          "L'etablissement parent est revoque ou desactive.",
          "API_PROFILE_REVOKED",
          403
        );
      }
    }

    const resolvedIfu = (
      parentProfile ? parentProfile.ifu : input.ifu || ""
    )
      .trim()
      .replace(/\s+/g, "");
    if (!/^\d{13}$/.test(resolvedIfu)) {
      throw new ApiV1DomainError(
        "L'IFU doit contenir exactement 13 chiffres",
        "VALIDATION_ERROR",
        422
      );
    }

    const profileId = `prof_${randomUUID().replace(/-/g, "").slice(0, 22)}`;
    let rawTokenToVerify: string | null = null;
    let effectiveMode: "sandbox" | "production" = input.mecef_mode || "production";
    let encryptedTokenToSave: string | null = null;

    if (input.mecef_token_source === "copied_from_web") {
      if (resolvedIfu !== ownerCompany.ifu) {
        throw new ApiV1DomainError(
          `Impossible de reprendre le jeton web Ceilow : l'IFU du profil (${resolvedIfu}) differe de celui de votre dossier Ceilow (${ownerCompany.ifu}).`,
          "MECEF_IFU_MISMATCH",
          422,
          undefined,
          {
            expected_ifu: resolvedIfu,
            token_ifu: ownerCompany.ifu,
            remediation_steps: buildMecefRemediationSteps("MECEF_IFU_MISMATCH", {
              expectedIfu: resolvedIfu,
              tokenIfu: ownerCompany.ifu,
            }),
          }
        );
      }
      if (!ownerCompany.mecef_token_encrypted || !ownerCompany.mecef_verified_at) {
        throw new ApiV1DomainError(
          "Aucun jeton e-MECeF verifie n'est configure dans Parametres > Certification e-MECeF.",
          "MECEF_NOT_CONFIGURED",
          422,
          undefined,
          {
            remediation_steps: buildMecefRemediationSteps("MECEF_NOT_CONFIGURED"),
          }
        );
      }
      rawTokenToVerify = decryptSecret(
        ownerCompany.mecef_token_encrypted,
        ownerCompany.id,
        "mecef"
      );
      effectiveMode =
        (ownerCompany.mecef_mode_override || "production") === "sandbox"
          ? "sandbox"
          : "production";
      encryptedTokenToSave = encryptSecret(
        rawTokenToVerify,
        `api_profile:${profileId}`,
        "mecef"
      );
    } else if (input.mecef_token_source === "inherited_from_parent") {
      if (!parentProfile) {
        throw new ApiV1DomainError(
          "L'heritage de jeton n'est disponible que pour une filiale rattachee a un etablissement parent.",
          "VALIDATION_ERROR",
          422
        );
      }
      if (!parentProfile.mecef_token_encrypted || !parentProfile.mecef_verified_at) {
        throw new ApiV1DomainError(
          "L'etablissement parent ne dispose pas encore d'un jeton e-MECeF verifie.",
          "MECEF_NOT_CONFIGURED",
          422
        );
      }
      rawTokenToVerify = decryptSecret(
        parentProfile.mecef_token_encrypted,
        `api_profile:${parentProfile.id}`,
        "mecef"
      );
      effectiveMode =
        parentProfile.mecef_mode === "sandbox" ? "sandbox" : "production";
      encryptedTokenToSave = null;
    } else {
      if (!input.mecef_token?.trim()) {
        throw new ApiV1DomainError(
          "Le jeton e-MECeF DGI est obligatoire.",
          "MECEF_NOT_CONFIGURED",
          422
        );
      }
      rawTokenToVerify = input.mecef_token.trim();
      encryptedTokenToSave = encryptSecret(
        rawTokenToVerify,
        `api_profile:${profileId}`,
        "mecef"
      );
    }

    let verifiedResult: { nim: string | null; status: any };
    try {
      verifiedResult = await verifyDgiTokenAgainstIfu({
        token: rawTokenToVerify,
        mode: effectiveMode,
        expectedIfu: resolvedIfu,
        companyId: params.ownerCompanyId,
      });
    } catch (err) {
      throw wrapDgiVerificationError(err);
    }

    const now = new Date();
    const isSameIfuAsWeb = resolvedIfu === ownerCompany.ifu;
    const syncToWebAccounting = isSameIfuAsWeb
      ? Boolean(input.sync_to_web_accounting)
      : false;

    const created = await prisma.$transaction(async (tx) => {
      const existingTrial = await tx.apiIfuTrialRegistry.findUnique({
        where: { ifu: resolvedIfu },
      });

      const ownerHasActiveTrial =
        sub.billing_status === "trialing" &&
        sub.trial_ends_at !== null &&
        sub.trial_ends_at > now;

      let billingStatus: "trialing" | "not_started" = "not_started";
      let trialStartedAt: Date | null = null;
      let trialEndsAt: Date | null = null;

      if (sub.billing_status === "not_started" && !existingTrial) {
        const trialEnd = addDays(now, API_TRIAL_DAYS);
        billingStatus = "trialing";
        trialStartedAt = now;
        trialEndsAt = trialEnd;

        await tx.apiIfuTrialRegistry.create({
          data: {
            ifu: resolvedIfu,
            first_company_id: ownerCompany.id,
            partner_app_id: sub.partner_app_id,
            trial_started_at: now,
            trial_ends_at: trialEnd,
          },
        });

        await tx.apiAccessSubscription.update({
          where: { id: sub.id },
          data: {
            billing_status: "trialing",
            trial_started_at: now,
            trial_ends_at: trialEnd,
            production_enabled_at: sub.production_enabled_at ?? now,
          },
        });
      } else if (ownerHasActiveTrial && !existingTrial) {
        billingStatus = "trialing";
        trialStartedAt = sub.trial_started_at ?? now;
        trialEndsAt = sub.trial_ends_at;
        await tx.apiIfuTrialRegistry.create({
          data: {
            ifu: resolvedIfu,
            first_company_id: ownerCompany.id,
            partner_app_id: sub.partner_app_id,
            trial_started_at: trialStartedAt,
            trial_ends_at: trialEndsAt as Date,
          },
        });
      } else if (
        ownerHasActiveTrial &&
        existingTrial &&
        existingTrial.first_company_id === ownerCompany.id &&
        existingTrial.trial_ends_at > now
      ) {
        // Filiale partageant le meme IFU pendant la fenetre active de 7 jours de l'essai initial
        billingStatus = "trialing";
        trialStartedAt = existingTrial.trial_started_at;
        trialEndsAt = existingTrial.trial_ends_at;
      }

      const profile = await tx.apiFiscalProfile.create({
        data: {
          id: profileId,
          owner_company_id: ownerCompany.id,
          parent_profile_id: parentProfile?.id ?? null,
          profile_type: input.profile_type,
          name: input.name.trim(),
          branch_name: input.branch_name?.trim() || null,
          ifu: resolvedIfu,
          rccm: input.rccm?.trim() ?? parentProfile?.rccm ?? null,
          address: input.address?.trim() ?? parentProfile?.address ?? null,
          city: input.city?.trim() ?? parentProfile?.city ?? null,
          country: input.country?.trim() || parentProfile?.country || "Benin",
          phone: input.phone?.trim() ?? parentProfile?.phone ?? null,
          email: input.email?.trim() ?? parentProfile?.email ?? null,
          website: input.website?.trim() ?? parentProfile?.website ?? null,
          logo_url: input.logo_url?.trim() ?? parentProfile?.logo_url ?? null,
          tax_regime: input.tax_regime || parentProfile?.tax_regime || "reel",
          mecef_token_encrypted: encryptedTokenToSave,
          mecef_token_source: input.mecef_token_source,
          mecef_mode: effectiveMode,
          mecef_nim: verifiedResult.nim || parentProfile?.mecef_nim || null,
          mecef_verified_at: now,
          sync_to_web_accounting: syncToWebAccounting,
          billing_status: billingStatus,
          billing_frequency: sub.billing_frequency,
          monthly_fee_xof: sub.monthly_fee_xof,
          annual_fee_xof: sub.annual_fee_xof,
          included_monthly_invoices: sub.included_monthly_invoices,
          overage_unit_fee_xof: sub.overage_unit_fee_xof,
          trial_started_at: trialStartedAt,
          trial_ends_at: trialEndsAt,
        },
        include: {
          parent_profile: {
            select: { id: true, name: true, mecef_token_encrypted: true, mecef_nim: true },
          },
        },
      });

      return profile;
    });

    await logAction({
      company_id: ownerCompany.id,
      user_id: params.userId,
      action: "CREATE",
      resource: "ApiFiscalProfile",
      resource_id: created.id,
      new_data: {
        profile_type: created.profile_type,
        name: created.name,
        branch_name: created.branch_name,
        ifu: created.ifu,
        mecef_token_source: created.mecef_token_source,
        mecef_nim: created.mecef_nim,
        billing_status: created.billing_status,
        sync_to_web_accounting: created.sync_to_web_accounting,
      },
    });

    return serializeProfile(created, ownerCompany, null, 0);
  }

  static async updateProfile(params: {
    ownerCompanyId: string;
    userId: string;
    profileId: string;
    patch: {
      name?: string;
      branch_name?: string | null;
      ifu?: string;
      rccm?: string | null;
      address?: string | null;
      city?: string | null;
      country?: string;
      phone?: string | null;
      email?: string | null;
      website?: string | null;
      logo_url?: string | null;
      tax_regime?: TaxRegime;
      mecef_token_source?: ApiMecefTokenSource;
      mecef_token?: string;
      mecef_mode?: "sandbox" | "production";
      sync_to_web_accounting?: boolean;
      is_active?: boolean;
    };
  }) {
    const [existing, ownerCompany] = await Promise.all([
      prisma.apiFiscalProfile.findFirst({
        where: { id: params.profileId, owner_company_id: params.ownerCompanyId },
        include: {
          parent_profile: {
            select: { id: true, name: true, mecef_token_encrypted: true, mecef_nim: true },
          },
        },
      }),
      prisma.company.findUnique({ where: { id: params.ownerCompanyId } }),
    ]);

    if (!existing || !ownerCompany) {
      throw new ApiV1DomainError("Profil fiscal introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const nextIfu = (params.patch.ifu ?? existing.ifu).trim().replace(/\s+/g, "");
    const ifuChanged = nextIfu !== existing.ifu;
    if (ifuChanged && existing.profile_type === "branch") {
      throw new ApiV1DomainError(
        "L'IFU d'une filiale depend de son etablissement parent.",
        "VALIDATION_ERROR",
        422
      );
    }

    let nextEncryptedToken = existing.mecef_token_encrypted;
    let nextNim = ifuChanged ? null : existing.mecef_nim;
    let nextVerifiedAt: Date | null = ifuChanged ? null : existing.mecef_verified_at;
    let nextTokenSource = params.patch.mecef_token_source ?? existing.mecef_token_source;
    const nextMode =
      (params.patch.mecef_mode ?? existing.mecef_mode) === "sandbox"
        ? "sandbox"
        : "production";

    if (params.patch.mecef_token) {
      try {
        const verified = await verifyDgiTokenAgainstIfu({
          token: params.patch.mecef_token,
          mode: nextMode,
          expectedIfu: nextIfu,
          companyId: params.ownerCompanyId,
        });
        nextEncryptedToken = encryptSecret(
          params.patch.mecef_token.trim(),
          `api_profile:${existing.id}`,
          "mecef"
        );
        nextTokenSource = "dedicated";
        nextNim = verified.nim || nextNim;
        nextVerifiedAt = new Date();
      } catch (err) {
        throw wrapDgiVerificationError(err);
      }
    }

    const sameIfuAsWeb = nextIfu === ownerCompany.ifu;
    const nextSync = sameIfuAsWeb
      ? params.patch.sync_to_web_accounting ?? existing.sync_to_web_accounting
      : false;

    const updated = await prisma.apiFiscalProfile.update({
      where: { id: existing.id },
      data: {
        ...(params.patch.name !== undefined ? { name: params.patch.name.trim() } : {}),
        ...(params.patch.branch_name !== undefined
          ? { branch_name: params.patch.branch_name?.trim() || null }
          : {}),
        ifu: nextIfu,
        ...(params.patch.rccm !== undefined ? { rccm: params.patch.rccm } : {}),
        ...(params.patch.address !== undefined ? { address: params.patch.address } : {}),
        ...(params.patch.city !== undefined ? { city: params.patch.city } : {}),
        ...(params.patch.country !== undefined ? { country: params.patch.country } : {}),
        ...(params.patch.phone !== undefined ? { phone: params.patch.phone } : {}),
        ...(params.patch.email !== undefined ? { email: params.patch.email } : {}),
        ...(params.patch.website !== undefined ? { website: params.patch.website } : {}),
        ...(params.patch.logo_url !== undefined ? { logo_url: params.patch.logo_url } : {}),
        ...(params.patch.tax_regime !== undefined
          ? { tax_regime: params.patch.tax_regime }
          : {}),
        ...(params.patch.is_active !== undefined
          ? { is_active: params.patch.is_active }
          : {}),
        mecef_token_encrypted: nextEncryptedToken,
        mecef_token_source: nextTokenSource,
        mecef_mode: nextMode,
        mecef_nim: nextNim,
        mecef_verified_at: nextVerifiedAt,
        sync_to_web_accounting: nextSync,
      },
      include: {
        parent_profile: {
          select: { id: true, name: true, mecef_token_encrypted: true, mecef_nim: true },
        },
      },
    });

    await logAction({
      company_id: ownerCompany.id,
      user_id: params.userId,
      action: "UPDATE",
      resource: "ApiFiscalProfile",
      resource_id: updated.id,
      old_data: {
        ifu: existing.ifu,
        branch_name: existing.branch_name,
        mecef_token_source: existing.mecef_token_source,
        sync_to_web_accounting: existing.sync_to_web_accounting,
      },
      new_data: {
        ifu: updated.ifu,
        branch_name: updated.branch_name,
        mecef_token_source: updated.mecef_token_source,
        sync_to_web_accounting: updated.sync_to_web_accounting,
      },
    });

    return serializeProfile(updated, ownerCompany, null, 0);
  }

  static async deleteProfile(params: {
    ownerCompanyId: string;
    userId: string;
    profileId: string;
  }) {
    const existing = await prisma.apiFiscalProfile.findFirst({
      where: { id: params.profileId, owner_company_id: params.ownerCompanyId },
    });
    if (!existing) {
      throw new ApiV1DomainError("Profil fiscal introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const invoicesCount = await prisma.invoice.count({
      where: { fiscal_profile_id: existing.id },
    });
    if (invoicesCount > 0) {
      throw new ApiV1DomainError(
        `Suppression impossible : ${invoicesCount} facture(s) sont rattachees a ce profil. Desactivez-le plutot.`,
        "VALIDATION_ERROR",
        409
      );
    }

    await prisma.apiFiscalProfile.delete({ where: { id: existing.id } });
    await logAction({
      company_id: params.ownerCompanyId,
      user_id: params.userId,
      action: "DELETE",
      resource: "ApiFiscalProfile",
      resource_id: existing.id,
      old_data: { name: existing.name, branch_name: existing.branch_name, ifu: existing.ifu },
    });
    return { deleted: true, id: existing.id };
  }

  static async testSavedProfileConnection(params: {
    ownerCompanyId: string;
    profileId: string;
    mecefToken?: string;
    mecefMode?: "sandbox" | "production";
    ifuOverride?: string;
  }) {
    const profile = await prisma.apiFiscalProfile.findFirst({
      where: { id: params.profileId, owner_company_id: params.ownerCompanyId },
    });
    if (!profile) {
      throw new ApiV1DomainError("Profil fiscal introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    const expectedIfu = (params.ifuOverride || profile.ifu).trim().replace(/\s+/g, "");
    let tokenToUse = params.mecefToken?.trim() || "";
    let modeToUse: "sandbox" | "production" =
      (params.mecefMode ?? profile.mecef_mode) === "sandbox"
        ? "sandbox"
        : "production";

    if (!tokenToUse) {
      const cfg = await resolveFiscalProfileMecefConfig(profile.id, {
        requireCompanyToken: true,
      }).catch((e) => {
        throw new ApiV1DomainError(
          e.message || "Aucun jeton configure",
          "MECEF_NOT_CONFIGURED",
          422,
          undefined,
          { remediation_steps: buildMecefRemediationSteps("MECEF_NOT_CONFIGURED") }
        );
      });
      tokenToUse = cfg.token;
      modeToUse = cfg.mode === "sandbox" ? "sandbox" : "production";
    }

    let verified;
    try {
      verified = await verifyDgiTokenAgainstIfu({
        token: tokenToUse,
        mode: modeToUse,
        expectedIfu,
        companyId: params.ownerCompanyId,
      });
    } catch (err) {
      throw wrapDgiVerificationError(err);
    }

    const now = new Date();
    if (!params.mecefToken) {
      await prisma.apiFiscalProfile.update({
        where: { id: profile.id },
        data: {
          ...(verified.nim ? { mecef_nim: verified.nim } : {}),
          mecef_verified_at: now,
        },
      });
    }

    return {
      connected: true,
      fiscal_profile_id: profile.id,
      ifu: verified.ifu,
      nim: verified.nim || profile.mecef_nim,
      mode: verified.mode,
      verified_at: now.toISOString(),
      dgi_status: verified.status,
    };
  }

  static async importWebMecefToken(params: {
    ownerCompanyId: string;
    userId: string;
    profileId: string;
  }) {
    const [profile, ownerCompany] = await Promise.all([
      prisma.apiFiscalProfile.findFirst({
        where: { id: params.profileId, owner_company_id: params.ownerCompanyId },
        include: {
          parent_profile: {
            select: { id: true, name: true, mecef_token_encrypted: true, mecef_nim: true },
          },
        },
      }),
      prisma.company.findUnique({ where: { id: params.ownerCompanyId } }),
    ]);

    if (!profile || !ownerCompany) {
      throw new ApiV1DomainError("Profil fiscal introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    if (profile.ifu !== ownerCompany.ifu) {
      throw new ApiV1DomainError(
        `Action impossible : ce profil porte l'IFU ${profile.ifu} alors que votre dossier Ceilow web porte l'IFU ${ownerCompany.ifu}.`,
        "MECEF_IFU_MISMATCH",
        422,
        undefined,
        {
          expected_ifu: profile.ifu,
          token_ifu: ownerCompany.ifu,
          remediation_steps: buildMecefRemediationSteps("MECEF_IFU_MISMATCH", {
            expectedIfu: profile.ifu,
            tokenIfu: ownerCompany.ifu,
          }),
        }
      );
    }

    if (!ownerCompany.mecef_token_encrypted || !ownerCompany.mecef_verified_at) {
      throw new ApiV1DomainError(
        "Aucun jeton e-MECeF verifie n'est configure dans Parametres > Certification e-MECeF.",
        "MECEF_NOT_CONFIGURED",
        422
      );
    }

    const rawWebToken = decryptSecret(
      ownerCompany.mecef_token_encrypted,
      ownerCompany.id,
      "mecef"
    );
    const mode: "sandbox" | "production" =
      (ownerCompany.mecef_mode_override || "production") === "sandbox"
        ? "sandbox"
        : "production";

    let verified;
    try {
      verified = await verifyDgiTokenAgainstIfu({
        token: rawWebToken,
        mode,
        expectedIfu: profile.ifu,
        companyId: ownerCompany.id,
      });
    } catch (err) {
      throw wrapDgiVerificationError(err);
    }

    const encrypted = encryptSecret(
      rawWebToken,
      `api_profile:${profile.id}`,
      "mecef"
    );
    const now = new Date();

    const updated = await prisma.apiFiscalProfile.update({
      where: { id: profile.id },
      data: {
        mecef_token_encrypted: encrypted,
        mecef_token_source: "copied_from_web",
        mecef_mode: mode,
        mecef_nim: verified.nim || ownerCompany.mecef_nim_configured || profile.mecef_nim,
        mecef_verified_at: now,
      },
      include: {
        parent_profile: {
          select: { id: true, name: true, mecef_token_encrypted: true, mecef_nim: true },
        },
      },
    });

    await logAction({
      company_id: ownerCompany.id,
      user_id: params.userId,
      action: "UPDATE",
      resource: "ApiFiscalProfile",
      resource_id: updated.id,
      new_data: {
        mecef_token_source: "copied_from_web",
        mecef_nim: updated.mecef_nim,
      },
    });

    return serializeProfile(updated, ownerCompany, null, 0);
  }

  static async upsertProfileTokenFromV1Api(params: {
    ownerCompanyId: string;
    fiscalProfileId?: string | null;
    token: string;
    mode: "sandbox" | "production";
    ifuOverride?: string;
    apiKeyId?: string | null;
    partnerAppId?: string | null;
    requestId?: string | null;
  }) {
    if (!params.fiscalProfileId) {
      const company = await prisma.company.findUnique({
        where: { id: params.ownerCompanyId },
        select: { id: true, ifu: true },
      });
      if (!company) {
        throw new ApiV1DomainError("Entreprise introuvable", "RESOURCE_NOT_FOUND", 404);
      }
      const expectedIfu = (params.ifuOverride || company.ifu).trim().replace(/\s+/g, "");
      if (params.ifuOverride && expectedIfu !== company.ifu) {
        throw new ApiV1DomainError(
          `Discordance IFU : la cle est liee a l'IFU ${company.ifu}, pas ${expectedIfu}.`,
          "MECEF_IFU_MISMATCH",
          422,
          undefined,
          {
            expected_ifu: company.ifu,
            token_ifu: expectedIfu,
            remediation_steps: buildMecefRemediationSteps("MECEF_IFU_MISMATCH", {
              expectedIfu: company.ifu,
              tokenIfu: expectedIfu,
            }),
          }
        );
      }

      let verified;
      try {
        verified = await verifyDgiTokenAgainstIfu({
          token: params.token,
          mode: params.mode,
          expectedIfu: company.ifu,
          companyId: company.id,
        });
      } catch (err) {
        throw wrapDgiVerificationError(err);
      }

      const encrypted = encryptSecret(params.token.trim(), company.id, "mecef");
      const now = new Date();
      await prisma.company.update({
        where: { id: company.id },
        data: {
          mecef_token_encrypted: encrypted,
          mecef_mode_override: params.mode,
          ...(verified.nim ? { mecef_nim_configured: verified.nim } : {}),
          mecef_verified_at: now,
        },
      });

      await logAction({
        company_id: company.id,
        actor_type: params.apiKeyId ? "api_key" : "partner",
        api_key_id: params.apiKeyId ?? null,
        partner_app_id: params.partnerAppId ?? null,
        request_id: params.requestId ?? null,
        action: "UPDATE",
        resource: "Company",
        resource_id: company.id,
        new_data: { mecef_mode: params.mode, mecef_nim: verified.nim },
      });

      return {
        fiscal_profile_id: null,
        ifu: verified.ifu,
        mode: verified.mode,
        nim: verified.nim,
        mecef_token_source: "dedicated" as const,
        verified_at: now.toISOString(),
        dgi_status: verified.status,
      };
    }

    const profile = await prisma.apiFiscalProfile.findFirst({
      where: { id: params.fiscalProfileId, owner_company_id: params.ownerCompanyId },
    });
    if (!profile) {
      throw new ApiV1DomainError("Profil fiscal introuvable", "RESOURCE_NOT_FOUND", 404);
    }

    if (params.ifuOverride && params.ifuOverride.trim() !== profile.ifu) {
      throw new ApiV1DomainError(
        `Discordance IFU : ce profil attend l'IFU ${profile.ifu}, pas ${params.ifuOverride.trim()}.`,
        "MECEF_IFU_MISMATCH",
        422,
        undefined,
        {
          expected_ifu: profile.ifu,
          token_ifu: params.ifuOverride.trim(),
          remediation_steps: buildMecefRemediationSteps("MECEF_IFU_MISMATCH", {
            expectedIfu: profile.ifu,
            tokenIfu: params.ifuOverride.trim(),
          }),
        }
      );
    }

    let verified;
    try {
      verified = await verifyDgiTokenAgainstIfu({
        token: params.token,
        mode: params.mode,
        expectedIfu: profile.ifu,
        companyId: params.ownerCompanyId,
      });
    } catch (err) {
      throw wrapDgiVerificationError(err);
    }

    const encrypted = encryptSecret(
      params.token.trim(),
      `api_profile:${profile.id}`,
      "mecef"
    );
    const now = new Date();
    await prisma.apiFiscalProfile.update({
      where: { id: profile.id },
      data: {
        mecef_token_encrypted: encrypted,
        mecef_token_source: "dedicated",
        mecef_mode: params.mode,
        ...(verified.nim ? { mecef_nim: verified.nim } : {}),
        mecef_verified_at: now,
      },
    });

    await logAction({
      company_id: params.ownerCompanyId,
      actor_type: params.apiKeyId ? "api_key" : "partner",
      api_key_id: params.apiKeyId ?? null,
      partner_app_id: params.partnerAppId ?? null,
      request_id: params.requestId ?? null,
      action: "UPDATE",
      resource: "ApiFiscalProfile",
      resource_id: profile.id,
      new_data: { mecef_mode: params.mode, mecef_nim: verified.nim },
    });

    return {
      fiscal_profile_id: profile.id,
      ifu: verified.ifu,
      mode: verified.mode,
      nim: verified.nim || profile.mecef_nim,
      mecef_token_source: "dedicated" as const,
      verified_at: now.toISOString(),
      dgi_status: verified.status,
    };
  }
}
