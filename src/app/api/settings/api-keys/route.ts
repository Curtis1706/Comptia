import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, errorResponse, zodErrorResponse, handleServiceError } from "@/lib/api-response";
import {
  API_V1_PRESETS,
  SettingsApiKeyCreateSchema,
} from "@/lib/validators/api-v1";
import { generatePrefixedToken, hashApiKey } from "@/lib/crypto";
import { getOrCreateSandboxCompany } from "@/lib/services/sandbox-provisioner.service";
import {
  activateLiveAccessAndTrialTx,
  ApiAccessTrialConflictError,
  assertSandboxAllowed,
  computeEffectiveBillingState,
  computeProfileBillingState,
  getOrCreateApiSubscription,
} from "@/lib/services/api-access.service";
import { countSandboxInvoicesToday } from "@/lib/services/api-usage.service";
import { logAction } from "@/lib/audit";
import { RATE_LIMITS } from "@/lib/rate-limit";

export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const { searchParams } = new URL(req.url);
    const environment = searchParams.get("environment") as "test" | "live" | null;

    const [keys, company, sandbox, sub] = await Promise.all([
      prisma.apiKey.findMany({
        where: {
          company_id: user.company_id,
          ...(environment ? { environment } : {}),
        },
        orderBy: { created_at: "desc" },
        select: {
          id: true,
          name: true,
          prefix: true,
          environment: true,
          fiscal_profile_id: true,
          fiscal_profile: {
            select: { id: true, name: true, branch_name: true, ifu: true },
          },
          preset: true,
          scopes: true,
          ip_allowlist: true,
          rate_limit_rpm: true,
          last_used_at: true,
          expires_at: true,
          revoked_at: true,
          created_at: true,
          created_by_user: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.company.findUnique({
        where: { id: user.company_id },
        select: { id: true, ifu: true, mecef_verified_at: true },
      }),
      prisma.company.findUnique({
        where: { parent_company_id: user.company_id },
        select: { id: true, updated_at: true },
      }),
      getOrCreateApiSubscription(user.company_id),
    ]);

    const effectiveBilling = computeEffectiveBillingState(sub);

    const [sandboxInvoicesCount, sandboxInvoicesToday] = sandbox
      ? await Promise.all([
          prisma.invoice.count({ where: { company_id: sandbox.id } }),
          countSandboxInvoicesToday(sandbox.id),
        ])
      : [0, 0];

    const isApproved = sub.access_status === "approved";

    return successJson({
      keys,
      access: {
        access_status: sub.access_status,
        billing_status: sub.billing_status,
        effective_billing_status: effectiveBilling.effectiveStatus,
        sandbox_blocked: Boolean(sub.sandbox_blocked_at),
        decision_reason: sub.decision_reason,
      },
      live_prerequisites: isApproved
        ? {
            ifu_valid: Boolean(company?.ifu && /^\d{13}$/.test(company.ifu)),
            mecef_verified: Boolean(company?.mecef_verified_at),
          }
        : null,
      sandbox: {
        exists: Boolean(sandbox),
        sandbox_company_id: sandbox?.id || null,
        invoices_count: sandboxInvoicesCount,
        daily_invoices_used: sandboxInvoicesToday,
        daily_invoices_limit: sub.sandbox_daily_limit,
        blocked: Boolean(sub.sandbox_blocked_at),
        last_activity_at: sandbox?.updated_at || null,
      },
    });
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function POST(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const body = await req.json();
    const parsed = SettingsApiKeyCreateSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const { name, environment, fiscal_profile_id, preset, ip_allowlist, expires_at } = parsed.data;
    const scopes =
      preset === "custom"
        ? parsed.data.scopes || []
        : [...API_V1_PRESETS[preset]];

    if (scopes.length === 0) {
      return errorResponse("Selectionnez au moins une permission (scope)", 422);
    }

    const company = await prisma.company.findUnique({
      where: { id: user.company_id },
      select: { id: true, ifu: true, mecef_verified_at: true, is_sandbox_tenant: true },
    });
    if (!company || company.is_sandbox_tenant) {
      return errorResponse("Entreprise principale introuvable", 404);
    }

    const sub = await getOrCreateApiSubscription(company.id);

    if (environment === "test") {
      const sbCheck = await assertSandboxAllowed(company.id);
      if (!sbCheck.allowed) {
        return errorResponse(sbCheck.message, sbCheck.status);
      }
    }

    let resolvedProfile: {
      id: string;
      ifu: string;
      name: string;
      branch_name: string | null;
      mecef_verified_at: Date | null;
      revoked_at: Date | null;
      is_active: boolean;
      billing_status: any;
      trial_ends_at: Date | null;
      grace_ends_at: Date | null;
      current_period_end: Date | null;
      monthly_fee_xof: any;
      annual_fee_xof: any;
    } | null = null;

    if (environment === "live") {
      if (sub.access_status !== "approved") {
        return errorResponse(
          "Acces API Production non autorise. Envoyez d'abord une demande d'acces depuis l'onglet Integrations.",
          403
        );
      }

      if (fiscal_profile_id) {
        resolvedProfile = await prisma.apiFiscalProfile.findFirst({
          where: { id: fiscal_profile_id, owner_company_id: company.id },
        });
        if (!resolvedProfile) {
          return errorResponse("Etablissement ou filiale introuvable", 404);
        }
        if (resolvedProfile.revoked_at || !resolvedProfile.is_active) {
          return errorResponse(
            resolvedProfile.revoked_reason
              ? `Ce profil est revoque : ${resolvedProfile.revoked_reason}`
              : "Ce profil ou cette filiale a ete revoque ou desactive.",
            403
          );
        }
        if (!resolvedProfile.mecef_verified_at) {
          return errorResponse(
            "Testez et validez d'abord la connexion e-MECeF DGI de cet etablissement/filiale avant de creer une cle Production.",
            422
          );
        }
        const profileEffective = computeProfileBillingState(resolvedProfile);
        if (profileEffective.isSuspended || resolvedProfile.billing_status === "not_started") {
          return errorResponse(
            "Ce profil attend votre justificatif de paiement (ou est suspendu) avant activation Production. Deposez votre preuve dans la fiche du profil.",
            403
          );
        }
      } else {
        const effective = computeEffectiveBillingState(sub);
        if (effective.isSuspended) {
          return errorResponse(
            "Acces API Production suspendu en attente de reglement. Deposez votre preuve de paiement pour creer une cle Production.",
            403
          );
        }

        if (!/^\d{13}$/.test(company.ifu)) {
          return errorResponse(
            "Impossible de creer une cle de Production : renseignez un IFU valide (13 chiffres) dans Parametres > Entreprise.",
            422
          );
        }
        if (!company.mecef_verified_at) {
          return errorResponse(
            "Impossible de creer une cle de Production : configurez et testez d'abord votre jeton e-MECeF dans Parametres > Certification e-MECeF.",
            422
          );
        }
      }
    }

    const targetCompany =
      environment === "test" ? await getOrCreateSandboxCompany(company.id) : company;

    const rawSecret = generatePrefixedToken(
      environment === "live" ? "clw_live_" : "clw_test_",
      24
    );
    const prefix = rawSecret.slice(0, 17);
    const keyHash = hashApiKey(rawSecret);

    let created;
    try {
      created = await prisma.$transaction(async (tx) => {
        if (environment === "live" && !resolvedProfile) {
          await activateLiveAccessAndTrialTx(tx, {
            companyId: company.id,
            ifu: company.ifu,
          });
        }

        return tx.apiKey.create({
          data: {
            company_id: company.id,
            target_company_id: targetCompany.id,
            fiscal_profile_id: environment === "live" ? (resolvedProfile?.id ?? null) : null,
            created_by_user_id: user.id,
            name,
            prefix,
            key_hash: keyHash,
            environment,
            preset,
            scopes,
            ip_allowlist: ip_allowlist || [],
            rate_limit_rpm:
              environment === "live" ? RATE_LIMITS.v1Live.limit : RATE_LIMITS.v1Test.limit,
            expires_at: expires_at ?? null,
          },
          select: {
            id: true,
            name: true,
            prefix: true,
            environment: true,
            fiscal_profile_id: true,
            fiscal_profile: {
              select: { id: true, name: true, branch_name: true, ifu: true },
            },
            preset: true,
            scopes: true,
            ip_allowlist: true,
            rate_limit_rpm: true,
            expires_at: true,
            created_at: true,
          },
        });
      });
    } catch (txErr) {
      if (txErr instanceof ApiAccessTrialConflictError) {
        return errorResponse(txErr.message, 403);
      }
      throw txErr;
    }

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "CREATE",
      resource: "ApiKey",
      resource_id: created.id,
      new_data: {
        name: created.name,
        environment: created.environment,
        preset: created.preset,
        prefix: created.prefix,
      },
    });

    return successJson(
      {
        key: created,
        raw_secret: rawSecret,
      },
      "Cle API creee avec succes. Copiez le secret maintenant : il ne sera plus affiche.",
      201
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
