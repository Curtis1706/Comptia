/**
 * Module d'integration API e-MECeF (Machine Electronique Certifiee de Facturation)
 * Direction Generale des Impots (DGI) - Republique du Benin.
 */

import QRCode from "qrcode";
import { prisma } from "./prisma";
import { decryptSecret, redactSecrets } from "./crypto";
import { toMecefPrice, deriveTaxGroup, deriveAibRate, TAX_GROUP_LABELS } from "./mecef-mapping";
import { logger } from "./observability/logger";
import { withDgiConcurrencySlot } from "./rate-limit";

export type MecefMode = "simulation" | "sandbox" | "production";
export type MecefInvoiceType = "FV" | "FA" | "EV" | "EA";
export type MecefTaxGroup = "A" | "B" | "C" | "D" | "E" | "F";
export type MecefAibRate = "A" | "B";

export { toMecefPrice, deriveTaxGroup, deriveAibRate, TAX_GROUP_LABELS };

export interface MecefItem {
  name: string;
  price: number;
  quantity: number;
  taxGroup: MecefTaxGroup;
  taxSpecific?: number;
  originalPrice?: number;
  priceModification?: string;
}

export interface MecefClient {
  ifu?: string;
  name?: string;
  address?: string;
  contact?: string;
}

export interface MecefInvoiceRequest {
  ifu: string;
  type: MecefInvoiceType;
  items: MecefItem[];
  client?: MecefClient;
  operator: { id?: string; name: string };
  reference?: string;
  aib?: "A" | "B";
  payment?: Array<{ name: string; amount: number }>;
}

export interface MecefPostResponse {
  uid: string;
  ta: number;
  tb: number;
  tc: number;
  td: number;
  taa: number;
  tab: number;
  tac: number;
  tad: number;
  tae: number;
  taf: number;
  hab: number;
  had: number;
  vab: number;
  vad: number;
  aib: number;
  ts: number;
  total: number;
  errorCode?: string;
  errorDesc?: string;
}

export interface MecefSecurityElements {
  codeMECeFDGI: string;
  qrCode: string;
  qrCodeRaw?: string;
  nim: string;
  counters: string;
  dateTime: string;
  uid?: string;
  totalTTC?: number;
  hab?: number;
  vab?: number;
  aib?: number;
  ts?: number;
}

export interface ResolvedMecefConfig {
  mode: MecefMode;
  nim: string;
  ifu: string;
  token: string;
  baseUrl: string;
  verificationUrl: string;
  isSandboxTenant: boolean;
  forcePayloadIfu?: string;
}

export function normalizeMecefBaseUrl(url: string): string {
  const clean = url.trim().replace(/\/+$/, "");
  if (/\/(emcf|sygmef-emcf)$/i.test(clean)) {
    return `${clean}/api`;
  }
  return clean;
}

export function getUrlsForMode(mode: MecefMode): { baseUrl: string; verificationUrl: string } {
  const sandboxUrl = normalizeMecefBaseUrl(
    process.env.MECEF_SANDBOX_URL || "https://developper.impots.bj/sygmef-emcf/api"
  );
  const productionUrl = normalizeMecefBaseUrl(
    process.env.MECEF_PRODUCTION_URL || "https://sygmef.impots.bj/emcf/api"
  );
  const verificationUrl =
    mode === "production"
      ? process.env.MECEF_PRODUCTION_VERIFICATION_URL || "https://mecef.impots.bj/verify"
      : process.env.MECEF_SANDBOX_VERIFICATION_URL ||
        process.env.MECEF_VERIFICATION_URL ||
        "https://developper.impots.bj/sygmef-test/verification";

  return {
    baseUrl: mode === "production" ? productionUrl : sandboxUrl,
    verificationUrl,
  };
}

/**
 * Configuration synchrone de repli (variables d'environnement) pour compatibilite tests/legacy.
 */
export function getMecefConfig(): ResolvedMecefConfig {
  const mode = (process.env.MECEF_MODE || "sandbox").toLowerCase() as MecefMode;
  const nim = process.env.MECEF_NIM || "";
  const ifu = process.env.MECEF_IFU || "";
  const token = process.env.MECEF_TOKEN || "";
  const { baseUrl, verificationUrl } = getUrlsForMode(mode);

  if (mode !== "simulation" && (!token || !nim || !ifu)) {
    const missing = [!token && "MECEF_TOKEN", !nim && "MECEF_NIM", !ifu && "MECEF_IFU"]
      .filter(Boolean)
      .join(", ");
    throw new Error(
      `Configuration e-MECeF incomplete : variable(s) [${missing}] manquante(s).`
    );
  }

  return { mode, nim, ifu, token, baseUrl, verificationUrl, isSandboxTenant: mode !== "production" };
}

/**
 * Resout la configuration e-MECeF specifique a une entreprise depuis la base de donnees
 * (jeton chiffre AES-256-GCM par company_id) ou en mode Sandbox simulation isole.
 */
export async function resolveCompanyMecefConfig(
  companyId?: string,
  options?: { requireCompanyToken?: boolean }
): Promise<ResolvedMecefConfig> {
  if (!companyId) {
    return getMecefConfig();
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      ifu: true,
      is_sandbox_tenant: true,
      parent_company_id: true,
      mecef_token_encrypted: true,
      mecef_nim_configured: true,
      mecef_mode_override: true,
      parent_company: {
        select: {
          id: true,
          ifu: true,
          mecef_token_encrypted: true,
          mecef_nim_configured: true,
          mecef_mode_override: true,
        },
      },
    },
  });

  if (!company) {
    return getMecefConfig();
  }

  // En environnement Sandbox API (clw_test_...), utiliser par defaut le simulateur
  // deterministe (codes SIM1-..., filigrane SIMULATION sur PDF) pour garantir 0 dependance
  // externe et aucune collision d'IFU entre le jeton DGI plateforme et l'IFU locataire.
  // L'appel reel a developper.impots.bj en sandbox reste activable explicitement via SANDBOX_USE_REAL_DGI="true".
  if (company.is_sandbox_tenant) {
    const envToken = process.env.MECEF_TOKEN || "";
    const envIfu = process.env.MECEF_IFU || "";
    const envMode = (process.env.MECEF_MODE || "").toLowerCase();
    const useLiveDgiSandbox =
      process.env.SANDBOX_USE_REAL_DGI === "true" &&
      !options?.requireCompanyToken &&
      Boolean(envToken) &&
      Boolean(envIfu) &&
      envMode === "sandbox";

    if (useLiveDgiSandbox) {
      const urls = getUrlsForMode("sandbox");
      return {
        mode: "sandbox",
        nim: company.mecef_nim_configured || process.env.MECEF_NIM || "TS01000001",
        ifu: envIfu,
        forcePayloadIfu: envIfu,
        token: envToken,
        ...urls,
        isSandboxTenant: true,
      };
    }

    const urls = getUrlsForMode("sandbox");
    return {
      mode: "simulation",
      nim: company.mecef_nim_configured || process.env.MECEF_NIM || "TS01000001",
      ifu: company.ifu || envIfu || "0000000000000",
      token: "",
      ...urls,
      isSandboxTenant: true,
    };
  }

  // Entreprise Live : priorite absolue au jeton chiffre propre a l'entreprise
  if (company.mecef_token_encrypted) {
    const decryptedToken = decryptSecret(company.mecef_token_encrypted, company.id, "mecef");
    const mode = ((company.mecef_mode_override || process.env.MECEF_MODE || "production").toLowerCase()) as MecefMode;
    const effectiveMode: MecefMode = mode === "simulation" ? "sandbox" : mode;
    const urls = getUrlsForMode(effectiveMode);
    return {
      mode: effectiveMode,
      nim: company.mecef_nim_configured || process.env.MECEF_NIM || "",
      ifu: company.ifu,
      token: decryptedToken,
      ...urls,
      isSandboxTenant: false,
    };
  }

  if (options?.requireCompanyToken) {
    const err: any = new Error(
      "Aucun jeton e-MECeF DGI n'est configure pour cette entreprise. Configurez-le dans Parametres > e-MECeF."
    );
    err.code = "MECEF_NOT_CONFIGURED";
    throw err;
  }

  // Fallback legacy/simulation pour tests unitaires ou routes web sans jeton entreprise
  const envFallback = getMecefConfig();
  return {
    ...envFallback,
    ifu: company.ifu || envFallback.ifu,
    nim: company.mecef_nim_configured || envFallback.nim,
    isSandboxTenant: false,
  };
}

export type MecefErrorCodeType =
  | "MECEF_IFU_MISMATCH"
  | "MECEF_TOKEN_INVALID"
  | "MECEF_EMCF_INACTIVE"
  | "MECEF_DGI_UNREACHABLE"
  | "MECEF_NOT_CONFIGURED";

export function buildMecefRemediationSteps(
  code: MecefErrorCodeType,
  details?: { expectedIfu?: string; tokenIfu?: string | null; mode?: string; emcfStatus?: string | null }
): string[] {
  if (code === "MECEF_EMCF_INACTIVE") {
    const portal =
      details?.mode === "sandbox"
        ? "https://developper.impots.bj/sygmef-test"
        : "https://sygmef.impots.bj";
    return [
      `Connectez-vous sur votre portail SyGMEF DGI (${portal}) avec votre identifiant IFU.`,
      `Votre machine virtuelle e-MCF affiche actuellement le statut "${details?.emcfStatus || "Enregistre / Desactive"}" au lieu de "Actif".`,
      "Si son statut est 'Enregistre', attendez l'activation par la DGI ou contactez votre centre des impots. S'il est 'Desactive', utilisez un jeton d'un e-MCF actif ou demandez sa reactivation aupres de la DGI.",
    ];
  }
  if (code === "MECEF_IFU_MISMATCH") {
    return [
      `Verifiez que le jeton e-MECeF colle appartient bien a l'IFU ${details?.expectedIfu || "declare"}${details?.tokenIfu ? ` (le jeton saisi appartient actuellement a l'IFU ${details.tokenIfu})` : ""}.`,
      "Connectez-vous sur le portail SyGMEF DGI (sygmef.impots.bj en Production ou developper.impots.bj en Test) avec le compte de l'entreprise concernee.",
      "Ouvrez la rubrique Machine / API e-MECeF, copiez le jeton rattache a cet IFU exact puis testez a nouveau la connexion dans Ceilow.",
    ];
  }
  if (code === "MECEF_TOKEN_INVALID") {
    return [
      "Verifiez que vous avez bien copie l'integralite du jeton JWT fourni par le portail DGI sans espace avant ou apres.",
      `Controlez le mode selectionne (${details?.mode === "sandbox" ? "Test DGI developper.impots.bj" : "Production sygmef.impots.bj"}) : un jeton de Test ne fonctionne pas en Production et inversement.`,
      "Si le jeton a expire ou ete regenere sur votre portail SyGMEF DGI, generez-en un nouveau et enregistrez-le ici.",
    ];
  }
  if (code === "MECEF_DGI_UNREACHABLE") {
    return [
      "Les serveurs de la DGI (SyGMEF) mettent trop de temps a repondre ou sont temporairement indisponibles.",
      "Patientez 1 a 2 minutes puis cliquez a nouveau sur Tester la connexion.",
      "Verifiez que votre boitier ou profil SyGMEF est bien actif sur votre espace DGI.",
    ];
  }
  return [
    "Obtenez votre jeton API e-MECeF depuis votre espace contribuable SyGMEF DGI (ou cliquez sur Reprendre le jeton de Ceilow web si l'IFU est identique).",
    "Collez le jeton dans cette configuration et lancez un test de connexion pour detecter votre NIM automatiquement.",
  ];
}

export async function verifyDgiTokenAgainstIfu(params: {
  token: string;
  mode: "sandbox" | "production";
  expectedIfu: string;
  companyId?: string;
}): Promise<{
  ifu: string;
  nim: string | null;
  status: any;
  mode: "sandbox" | "production";
}> {
  const cleanExpectedIfu = params.expectedIfu.trim().replace(/\s+/g, "");
  const cleanToken = params.token.trim();
  const urls = getUrlsForMode(params.mode);

  const testConfig: ResolvedMecefConfig = {
    mode: params.mode,
    nim: "",
    ifu: cleanExpectedIfu,
    token: cleanToken,
    ...urls,
    isSandboxTenant: params.mode !== "production",
  };

  let statusData: any;
  try {
    statusData = await getInfoStatus(params.companyId, testConfig);
  } catch (err: any) {
    const httpStatus = Number(err?.status || 0);
    const isAuthError = httpStatus === 401 || httpStatus === 403;
    const code: MecefErrorCodeType = isAuthError
      ? "MECEF_TOKEN_INVALID"
      : "MECEF_DGI_UNREACHABLE";
    const wrapped: any = new Error(
      isAuthError
        ? "Le jeton e-MECeF a ete refuse par la DGI (jeton invalide, expire ou mauvais environnement Test/Production)."
        : err?.message || "Impossible de joindre le serveur DGI e-MECeF pour verifier le jeton."
    );
    wrapped.code = code;
    wrapped.httpStatus = isAuthError ? 422 : 502;
    wrapped.details = {
      expected_ifu: cleanExpectedIfu,
      mode: params.mode,
      remediation_steps: buildMecefRemediationSteps(code, {
        expectedIfu: cleanExpectedIfu,
        mode: params.mode,
      }),
    };
    throw wrapped;
  }

  const detectedIfu = String(statusData?.ifu || "")
    .trim()
    .replace(/\s+/g, "");
  const detectedNim =
    statusData?.nim || statusData?.emcfList?.[0]?.nim || null;

  if (detectedIfu && detectedIfu !== cleanExpectedIfu) {
    const err: any = new Error(
      `Discordance IFU : ce jeton DGI appartient a l'IFU ${detectedIfu}, alors que ce profil declare l'IFU ${cleanExpectedIfu}.`
    );
    err.code = "MECEF_IFU_MISMATCH";
    err.httpStatus = 422;
    err.details = {
      expected_ifu: cleanExpectedIfu,
      token_ifu: detectedIfu,
      nim: detectedNim,
      mode: params.mode,
      remediation_steps: buildMecefRemediationSteps("MECEF_IFU_MISMATCH", {
        expectedIfu: cleanExpectedIfu,
        tokenIfu: detectedIfu,
        mode: params.mode,
      }),
    };
    throw err;
  }

  const emcfList = Array.isArray(statusData?.emcfList) ? statusData.emcfList : [];
  if (emcfList.length > 0) {
    const matchedEmcf = detectedNim
      ? emcfList.find(
          (item: any) =>
            String(item?.nim || "").trim().toUpperCase() ===
            String(detectedNim).trim().toUpperCase()
        ) || emcfList[0]
      : emcfList[0];
    const emcfStatus = String(matchedEmcf?.status || "").trim();
    const isNormalizedActive =
      emcfStatus.toLowerCase() === "actif" || emcfStatus.toLowerCase() === "active";
    if (emcfStatus && !isNormalizedActive) {
      const err: any = new Error(
        `Votre machine virtuelle e-MCF (${matchedEmcf?.nim || detectedNim || "NIM"}) est actuellement en statut "${emcfStatus}" sur SyGMEF et ne peut pas encore emettre de factures normalisees.`
      );
      err.code = "MECEF_EMCF_INACTIVE";
      err.httpStatus = 422;
      err.details = {
        expected_ifu: cleanExpectedIfu,
        nim: matchedEmcf?.nim || detectedNim,
        emcf_status: emcfStatus,
        mode: params.mode,
        remediation_steps: buildMecefRemediationSteps("MECEF_EMCF_INACTIVE", {
          expectedIfu: cleanExpectedIfu,
          mode: params.mode,
          emcfStatus,
        }),
      };
      throw err;
    }
  }

  return {
    ifu: detectedIfu || cleanExpectedIfu,
    nim: detectedNim ? String(detectedNim) : null,
    status: statusData,
    mode: params.mode,
  };
}

/**
 * Resout la configuration e-MECeF d'un profil fiscal API (etablissement ou filiale).
 * Gere les modes: dedicated, copied_from_web, inherited_from_parent.
 */
export async function resolveFiscalProfileMecefConfig(
  fiscalProfileId: string,
  options?: { requireCompanyToken?: boolean }
): Promise<ResolvedMecefConfig> {
  const profile = await prisma.apiFiscalProfile.findUnique({
    where: { id: fiscalProfileId },
    include: {
      parent_profile: true,
    },
  });

  if (!profile) {
    const err: any = new Error("Profil fiscal API introuvable.");
    err.code = "MECEF_NOT_CONFIGURED";
    throw err;
  }

  let encryptedToken = profile.mecef_token_encrypted;
  let aadId = `api_profile:${profile.id}`;
  let modeStr = profile.mecef_mode || "production";
  let nim = profile.mecef_nim || "";

  if (
    profile.mecef_token_source === "inherited_from_parent" &&
    profile.parent_profile
  ) {
    encryptedToken = profile.parent_profile.mecef_token_encrypted;
    aadId = `api_profile:${profile.parent_profile.id}`;
    modeStr = profile.parent_profile.mecef_mode || modeStr;
    nim = profile.mecef_nim || profile.parent_profile.mecef_nim || "";
  }

  if (!encryptedToken) {
    if (options?.requireCompanyToken) {
      const err: any = new Error(
        `Aucun jeton e-MECeF n'est configure pour "${profile.branch_name || profile.name}". Configurez et testez le jeton dans Parametres > Integrations.`
      );
      err.code = "MECEF_NOT_CONFIGURED";
      throw err;
    }
    const envFallback = getMecefConfig();
    return {
      ...envFallback,
      ifu: profile.ifu || envFallback.ifu,
      nim: nim || envFallback.nim,
      isSandboxTenant: false,
    };
  }

  const decryptedToken = decryptSecret(encryptedToken, aadId, "mecef");
  const rawMode = modeStr.toLowerCase() as MecefMode;
  const effectiveMode: MecefMode = rawMode === "simulation" ? "sandbox" : rawMode;
  const urls = getUrlsForMode(effectiveMode);

  return {
    mode: effectiveMode,
    nim: nim || process.env.MECEF_NIM || "",
    ifu: profile.ifu,
    token: decryptedToken,
    ...urls,
    isSandboxTenant: false,
  };
}

async function logMecefCall(params: {
  company_id?: string;
  invoice_id?: string;
  mode: string;
  method: string;
  endpoint: string;
  request_body?: unknown;
  response_body?: unknown;
  http_status?: number;
  error_code?: string;
  error_desc?: string;
  duration_ms?: number;
}) {
  try {
    if (!params.company_id) return;
    const cleanReq = params.request_body
      ? JSON.parse(JSON.stringify(redactSecrets(params.request_body)))
      : undefined;
    const cleanRes = params.response_body
      ? JSON.parse(JSON.stringify(redactSecrets(params.response_body)))
      : undefined;

    await prisma.mecefLog.create({
      data: {
        company_id: params.company_id,
        invoice_id: params.invoice_id || null,
        mode: params.mode,
        method: params.method,
        endpoint: params.endpoint,
        request_body: cleanReq,
        response_body: cleanRes,
        http_status: params.http_status,
        error_code: params.error_code,
        error_desc: params.error_desc,
        duration_ms: params.duration_ms,
      },
    });
  } catch (err) {
    logger.error("mecef_log.write_failed", {
      company_id: params.company_id,
      reason: err instanceof Error ? err.message : String(err),
    });
  }
}

async function callDgiApi<T>(
  endpoint: string,
  method: "GET" | "POST" | "PUT",
  body?: unknown,
  options?: {
    company_id?: string;
    invoice_id?: string;
    config?: ResolvedMecefConfig;
    timeoutMs?: number;
  }
): Promise<{ status: number; data: T }> {
  const config =
    options?.config ||
    (options?.company_id ? await resolveCompanyMecefConfig(options.company_id) : getMecefConfig());
  const url = `${config.baseUrl}${endpoint}`;
  const startTime = Date.now();
  const timeoutMs = options?.timeoutMs ?? 12_000;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.token}`,
    Accept: "application/json",
  };
  if (body) {
    headers["Content-Type"] = "application/json";
  }

  const execFetch = async () => {
    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const duration = Date.now() - startTime;
    const text = await res.text();
    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }

    const hasDgiError = !res.ok || (data && typeof data === "object" && Boolean(data.errorCode));
    const errorCode = hasDgiError ? (data?.errorCode || String(res.status)) : undefined;
    const errorDesc = hasDgiError ? (data?.errorDesc || data?.message || text) : undefined;

    await logMecefCall({
      company_id: options?.company_id,
      invoice_id: options?.invoice_id,
      mode: config.mode,
      method,
      endpoint,
      request_body: body,
      response_body: data,
      http_status: res.status,
      error_code: errorCode,
      error_desc: errorDesc,
      duration_ms: duration,
    });

    if (hasDgiError) {
      const msg = data?.errorDesc || data?.message || `Erreur DGI e-MECeF ${res.status}: ${text}`;
      const err: any = new Error(msg);
      err.status = res.status;
      err.dgiErrorCode = errorCode;
      err.data = data;
      throw err;
    }

    return { status: res.status, data: data as T };
  };

  try {
    if (options?.company_id) {
      return await withDgiConcurrencySlot(options.company_id, execFetch, 10);
    }
    return await execFetch();
  } catch (err: any) {
    if (!err?.status) {
      const duration = Date.now() - startTime;
      const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      await logMecefCall({
        company_id: options?.company_id,
        invoice_id: options?.invoice_id,
        mode: config.mode,
        method,
        endpoint,
        request_body: body,
        response_body: { error: err?.message || "Erreur reseau" },
        http_status: isTimeout ? 504 : 502,
        error_code: isTimeout ? "MECEF_TIMEOUT" : "NETWORK_OR_API_ERROR",
        error_desc: err?.message,
        duration_ms: duration,
      });
    }
    throw err;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ENDPOINTS OFFICIELS DGI e-MECeF
// ─────────────────────────────────────────────────────────────────────────────

export async function postInvoice(
  request: MecefInvoiceRequest,
  options?: { company_id?: string; invoice_id?: string; config?: ResolvedMecefConfig; timeoutMs?: number }
): Promise<MecefPostResponse> {
  const { data } = await callDgiApi<MecefPostResponse>("/invoice", "POST", request, options);
  return data;
}

export async function confirmInvoice(
  uid: string,
  options?: { company_id?: string; invoice_id?: string; config?: ResolvedMecefConfig; timeoutMs?: number }
): Promise<MecefSecurityElements> {
  const { data } = await callDgiApi<MecefSecurityElements>(`/invoice/${uid}/confirm`, "PUT", null, options);
  return data;
}

export async function cancelInvoice(
  uid: string,
  options?: { company_id?: string; invoice_id?: string; config?: ResolvedMecefConfig; timeoutMs?: number }
): Promise<MecefSecurityElements> {
  const { data } = await callDgiApi<MecefSecurityElements>(`/invoice/${uid}/cancel`, "PUT", null, options);
  return data;
}

export async function getInvoiceStatus(
  company_id?: string,
  config?: ResolvedMecefConfig
): Promise<any> {
  const { data } = await callDgiApi("/invoice", "GET", null, { company_id, config });
  return data;
}

export async function getInvoiceDetails(
  uid: string,
  options?: { company_id?: string; invoice_id?: string; config?: ResolvedMecefConfig; timeoutMs?: number }
): Promise<any> {
  const { data } = await callDgiApi(`/invoice/${uid}`, "GET", null, options);
  return data;
}

export async function getInfoStatus(
  company_id?: string,
  config?: ResolvedMecefConfig
): Promise<any> {
  const { data } = await callDgiApi("/info/status", "GET", null, { company_id, config });
  return data;
}

export async function getInvoiceTypes(
  company_id?: string,
  config?: ResolvedMecefConfig
): Promise<any> {
  const { data } = await callDgiApi("/info/invoiceTypes", "GET", null, { company_id, config });
  return data;
}

export async function getTaxGroups(
  company_id?: string,
  config?: ResolvedMecefConfig
): Promise<any> {
  const { data } = await callDgiApi("/info/taxGroups", "GET", null, { company_id, config });
  return data;
}

export async function getPaymentTypes(
  company_id?: string,
  config?: ResolvedMecefConfig
): Promise<any> {
  const { data } = await callDgiApi("/info/paymentTypes", "GET", null, { company_id, config });
  return data;
}

export function buildMecefInvoicePayload(
  invoice: {
    reference: string;
    type: string;
    total_ttc: number | { toNumber(): number };
    aib_rate?: string | null;
    aib_amount?: number | { toNumber(): number } | null;
    mecef_original_ref?: string | null;
    additional_description?: string | null;
    commercial_message?: string | null;
    lines?: any[];
    client?: any;
    created_by_user?: any;
    company?: any;
    payment_method?: string | null;
  },
  fallbackIfu: string
): MecefInvoiceRequest {
  let mecefType: MecefInvoiceType = "FV";
  const hasExportLine = (invoice.lines || []).some((l: any) => l.tax_group === "C");
  if (invoice.type === "credit_note") {
    mecefType = hasExportLine ? "EA" : "FA";
  } else if (hasExportLine) {
    mecefType = "EV";
  }

  const items: MecefItem[] = (invoice.lines || []).map((l) => {
    const unitPriceHT = Number(l.unit_price || 0);
    const vatRate = Number(l.vat_rate || 0);
    const taxGroup = (l.tax_group || deriveTaxGroup(vatRate)) as MecefTaxGroup;
    const priceTTC = toMecefPrice(unitPriceHT, vatRate);
    const qty = Number(l.quantity || 1);

    const item: MecefItem = {
      name: l.description || "Article",
      price: priceTTC,
      quantity: qty,
      taxGroup,
    };

    if (l.tax_specific && Number(l.tax_specific) > 0) {
      item.taxSpecific = Math.round(Number(l.tax_specific));
    }

    return item;
  });

  if (items.length === 0) {
    items.push({
      name: "Prestation de service",
      price: Math.round(Number(invoice.total_ttc || 0)),
      quantity: 1,
      taxGroup: "B",
    });
  }

  let clientPayload: MecefClient | undefined = undefined;
  const cleanClientName = invoice.client?.name?.trim();
  if (cleanClientName && cleanClientName !== "Client Comptant") {
    const cleanClientIfu = invoice.client.ifu
      ? String(invoice.client.ifu).trim().replace(/\s+/g, "")
      : "";
    clientPayload = {
      name: cleanClientName,
      ifu: /^\d{13}$/.test(cleanClientIfu) ? cleanClientIfu : undefined,
      address: invoice.client.address?.trim() || undefined,
      contact:
        invoice.client.phone?.trim() ||
        invoice.client.email?.trim() ||
        undefined,
    };
  }

  let aibVal: "A" | "B" | undefined = undefined;
  if (invoice.aib_rate === "rate_1") aibVal = "A";
  else if (invoice.aib_rate === "rate_5") aibVal = "B";

  const paymentMap: Record<string, string> = {
    cash: "ESPECES",
    bank_transfer: "VIREMENT",
    check: "CHEQUES",
    credit_card: "CARTEBANCAIRE",
    mobile_money: "MOBILEMONEY",
    mobile_money_mtn: "MOBILEMONEY",
    mobile_money_moov: "MOBILEMONEY",
    mobile_money_celtiis: "MOBILEMONEY",
    credit: "CREDIT",
    western_union: "AUTRE",
    other: "AUTRE",
  };
  const payType = (invoice.payment_method && paymentMap[invoice.payment_method]) || "ESPECES";
  const aibAmount = aibVal ? Math.round(Number(invoice.aib_amount || 0)) : 0;
  const totalCalc = Math.round(
    items.reduce((s, i) => s + i.price * i.quantity + (i.taxSpecific || 0), 0) +
      (aibAmount > 0 ? aibAmount : 0)
  );
  const issuerIfu = String(
    invoice.fiscal_profile?.ifu || invoice.company?.ifu || fallbackIfu || ""
  )
    .trim()
    .replace(/\s+/g, "");

  const operatorName =
    String(invoice.operator_name || invoice.created_by_user?.name || "API Ceilow")
      .trim()
      .slice(0, 100) || "API Ceilow";

  const payload: MecefInvoiceRequest = {
    ifu: issuerIfu,
    type: mecefType,
    items,
    ...(clientPayload ? { client: clientPayload } : {}),
    operator: {
      name: operatorName,
    },
    payment: [{ name: payType, amount: totalCalc }],
  };

  if (mecefType === "FA" || mecefType === "EA") {
    const cleanRef = String(invoice.mecef_original_ref || "")
      .replace(/[^A-Za-z0-9]/g, "")
      .toUpperCase();
    if (cleanRef.length !== 24) {
      const err: any = new Error(
        `Reference e-MECeF de la facture d'origine invalide pour l'avoir (${cleanRef.length}/24 caracteres alphanumeriques sans tirets).`
      );
      err.code = "VALIDATION_ERROR";
      err.status = 422;
      throw err;
    }
    payload.reference = cleanRef;
  }
  if (aibVal) {
    payload.aib = aibVal;
  }

  return payload;
}

export async function renderMecefQrDataUrl(
  rawQr: string | undefined,
  fallbackCodeDgi: string,
  verificationUrl: string
): Promise<string> {
  if (rawQr && rawQr.startsWith("data:image")) {
    return rawQr;
  }

  const trimmed = rawQr?.trim();
  const qrPayload =
    trimmed && trimmed.length > 0
      ? trimmed
      : `${verificationUrl}?code=${encodeURIComponent(fallbackCodeDgi)}`;

  try {
    return await QRCode.toDataURL(qrPayload, {
      margin: 1,
      width: 220,
      errorCorrectionLevel: "M",
    });
  } catch {
    return qrPayload;
  }
}

export function parseMecefDateTime(raw?: string | null): Date {
  if (!raw) return new Date();
  const clean = raw.trim();
  const match = clean.match(
    /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/
  );
  if (match) {
    const [, dd, mm, yyyy, hh, min, ss] = match;
    const utcMs = Date.UTC(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh) - 1,
      Number(min),
      Number(ss)
    );
    const parsed = new Date(utcMs);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  const fallback = new Date(clean);
  return Number.isNaN(fallback.getTime()) ? new Date() : fallback;
}

export async function generateSimulatedSecurityElements(params: {
  invoice: { id?: string; type: string; total_ttc: number | { toNumber(): number } };
  nim: string;
  ifu: string;
  verificationUrl: string;
  sequenceNumber?: number;
  totalCounter?: number;
}): Promise<MecefSecurityElements> {
  const generateGroup = () =>
    Math.random().toString(36).substring(2, 6).toUpperCase().padEnd(4, "0").substring(0, 4);
  const rawCode = `SIM1-${generateGroup()}-${generateGroup()}-${generateGroup()}-${generateGroup()}-${generateGroup()}`;
  const now = new Date();
  // Heure officielle du Benin (WAT = UTC+1), independante du fuseau du serveur
  const beninNow = new Date(now.getTime() + 60 * 60 * 1000);
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const formattedDate = `${pad2(beninNow.getUTCDate())}/${pad2(
    beninNow.getUTCMonth() + 1
  )}/${beninNow.getUTCFullYear()} ${pad2(beninNow.getUTCHours())}:${pad2(
    beninNow.getUTCMinutes()
  )}:${pad2(beninNow.getUTCSeconds())}`;

  const verifyBaseUrl = params.verificationUrl || "https://mecef.impots.bj/verify";
  const qrPayload = `${verifyBaseUrl}?code=${encodeURIComponent(rawCode)}&nim=${encodeURIComponent(
    params.nim
  )}&ifu=${encodeURIComponent(params.ifu)}`;
  const qrCodeDataUrl = await QRCode.toDataURL(qrPayload, {
    margin: 1,
    width: 220,
    errorCorrectionLevel: "M",
  });
  const docCode = params.invoice.type === "credit_note" ? "FA" : "FV";
  const seq = Math.max(1, params.sequenceNumber ?? 1);
  const total = Math.max(seq, params.totalCounter ?? seq);
  const compactDt = `${beninNow.getUTCFullYear()}${pad2(beninNow.getUTCMonth() + 1)}${pad2(
    beninNow.getUTCDate()
  )}${pad2(beninNow.getUTCHours())}${pad2(beninNow.getUTCMinutes())}${pad2(
    beninNow.getUTCSeconds()
  )}`;
  const qrCodeRaw = `SIM1;${params.nim};${rawCode.replace(/-/g, "")};${params.ifu};${compactDt}`;

  return {
    codeMECeFDGI: rawCode,
    qrCode: qrCodeDataUrl,
    qrCodeRaw,
    nim: params.nim,
    counters: `${seq}/${total} ${docCode}`,
    dateTime: formattedDate,
    uid: `sim-uid-${Date.now()}`,
    totalTTC: Math.round(Number(params.invoice.total_ttc || 0)),
  };
}

/**
 * Normalise une facture aupres de la DGI (compatibilite web + tests existants).
 */
export async function normalizeInvoice(invoice: {
  id: string;
  company_id: string;
  reference: string;
  type: string;
  total_ttc: number | { toNumber(): number };
  subtotal_ht: number | { toNumber(): number };
  vat_amount: number | { toNumber(): number };
  aib_rate?: string | null;
  mecef_original_ref?: string | null;
  mecef_uid?: string | null;
  additional_description?: string | null;
  commercial_message?: string | null;
  lines?: any[];
  client?: any;
  created_by_user?: any;
  company?: any;
  payment_method?: string | null;
}): Promise<MecefSecurityElements> {
  const isMockTestId = Boolean(invoice.id && invoice.id.startsWith("inv-test-"));
  const config = isMockTestId
    ? getMecefConfig()
    : await resolveCompanyMecefConfig(invoice.company_id);

  if (config.mode === "simulation") {
    const nim = config.nim || "TS01000001";
    const ifu = invoice.company?.ifu || config.ifu || "3202687290154";
    let sequenceNumber = 1;
    let totalCounter = 1;
    if (invoice.id && !isMockTestId) {
      const targetType = invoice.type === "credit_note" ? "credit_note" : "invoice";
      const [sameTypeConfirmed, totalConfirmed] = await Promise.all([
        prisma.invoice.count({
          where: {
            company_id: invoice.company_id,
            id: { not: invoice.id },
            type: targetType,
            mecef_state: "confirmed",
          },
        }),
        prisma.invoice.count({
          where: {
            company_id: invoice.company_id,
            id: { not: invoice.id },
            type: { in: ["invoice", "credit_note"] },
            mecef_state: "confirmed",
          },
        }),
      ]);
      sequenceNumber = sameTypeConfirmed + 1;
      totalCounter = totalConfirmed + 1;
    }

    const simSecurity = await generateSimulatedSecurityElements({
      invoice,
      nim,
      ifu,
      verificationUrl: config.verificationUrl,
      sequenceNumber,
      totalCounter,
    });

    if (invoice.id && !isMockTestId) {
      await prisma.invoice
        .update({
          where: { id: invoice.id },
          data: {
            mecef_status: "normalized",
            mecef_state: "confirmed",
            mecef_dgi_code: simSecurity.codeMECeFDGI,
            mecef_qr_code: simSecurity.qrCode,
            mecef_qr_raw: simSecurity.qrCodeRaw || null,
            mecef_nim: simSecurity.nim,
            mecef_counters: simSecurity.counters,
            mecef_datetime: parseMecefDateTime(simSecurity.dateTime),
            mecef_confirmed_at: new Date(),
          },
        })
        .catch(() => {});
    }

    return simSecurity;
  }

  const payload = buildMecefInvoicePayload(invoice, config.ifu);
  let uid = invoice.mecef_uid;
  let postData: MecefPostResponse | null = null;

  if (!uid) {
    postData = await postInvoice(payload, {
      company_id: invoice.company_id,
      invoice_id: invoice.id,
      config,
    });
    uid = postData.uid;

    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        mecef_uid: uid,
        mecef_total_ttc: postData.total,
        mecef_status: "awaiting_manual_normalization",
        mecef_state: "submitted",
        mecef_submitted_at: new Date(),
      },
    });
  }

  const confirmData = await confirmInvoice(uid, {
    company_id: invoice.company_id,
    invoice_id: invoice.id,
    config,
  });

  const qrCodeDataUrl = await renderMecefQrDataUrl(
    confirmData.qrCode,
    confirmData.codeMECeFDGI,
    config.verificationUrl
  );

  const normalizedResult: MecefSecurityElements = {
    codeMECeFDGI: confirmData.codeMECeFDGI,
    qrCode: qrCodeDataUrl,
    nim: confirmData.nim || config.nim,
    counters: confirmData.counters,
    dateTime: confirmData.dateTime,
    uid,
    totalTTC: postData?.total,
    hab: postData?.hab,
    vab: postData?.vab,
    aib: postData?.aib,
    ts: postData?.ts,
  };

  if (invoice.id && !isMockTestId) {
    await prisma.invoice
      .update({
        where: { id: invoice.id },
        data: {
          mecef_status: "normalized",
          mecef_state: "confirmed",
          mecef_dgi_code: normalizedResult.codeMECeFDGI,
          mecef_qr_code: normalizedResult.qrCode,
          mecef_qr_raw: typeof confirmData.qrCode === "string" ? confirmData.qrCode : null,
          mecef_nim: normalizedResult.nim,
          mecef_counters: normalizedResult.counters,
          mecef_datetime: parseMecefDateTime(normalizedResult.dateTime),
          mecef_confirmed_at: new Date(),
        },
      })
      .catch(() => {});
  }

  return normalizedResult;
}
