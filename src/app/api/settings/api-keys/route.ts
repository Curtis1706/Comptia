import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, errorResponse, zodErrorResponse, handleServiceError } from "@/lib/api-response";
import {
  API_V1_PRESETS,
  SettingsApiKeyCreateSchema,
} from "@/lib/validators/api-v1";
import { generatePrefixedToken, hashApiKey } from "@/lib/crypto";
import { getOrCreateSandboxCompany } from "@/lib/services/sandbox-provisioner.service";
import { logAction } from "@/lib/audit";
import { RATE_LIMITS } from "@/lib/rate-limit";

export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const { searchParams } = new URL(req.url);
    const environment = searchParams.get("environment") as "test" | "live" | null;

    const [keys, company, sandbox] = await Promise.all([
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
    ]);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [sandboxInvoicesCount, sandboxInvoicesToday] = sandbox
      ? await Promise.all([
          prisma.invoice.count({ where: { company_id: sandbox.id } }),
          prisma.invoice.count({
            where: { company_id: sandbox.id, created_at: { gte: todayStart } },
          }),
        ])
      : [0, 0];

    return successJson({
      keys,
      live_prerequisites: {
        ifu_valid: Boolean(company?.ifu && /^\d{13}$/.test(company.ifu)),
        mecef_verified: Boolean(company?.mecef_verified_at),
      },
      sandbox: {
        exists: Boolean(sandbox),
        sandbox_company_id: sandbox?.id || null,
        invoices_count: sandboxInvoicesCount,
        daily_invoices_used: sandboxInvoicesToday,
        daily_invoices_limit: RATE_LIMITS.v1SandboxDailyInvoices.limit,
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

    const { name, environment, preset, ip_allowlist, expires_at } = parsed.data;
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

    if (environment === "live") {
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

    const targetCompany =
      environment === "test" ? await getOrCreateSandboxCompany(company.id) : company;

    const rawSecret = generatePrefixedToken(
      environment === "live" ? "clw_live_" : "clw_test_",
      24
    );
    const prefix = rawSecret.slice(0, 17);
    const keyHash = hashApiKey(rawSecret);

    const created = await prisma.apiKey.create({
      data: {
        company_id: company.id,
        target_company_id: targetCompany.id,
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
        preset: true,
        scopes: true,
        ip_allowlist: true,
        rate_limit_rpm: true,
        expires_at: true,
        created_at: true,
      },
    });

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
