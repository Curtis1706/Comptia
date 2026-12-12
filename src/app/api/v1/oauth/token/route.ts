import { apiV1Error, apiV1Success, resolveRequestId, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { V1OAuthTokenSchema } from "@/lib/validators/api-v1";
import { PartnerOAuthService } from "@/lib/services/partner-oauth.service";

async function parseOAuthTokenRequest(req: Request): Promise<Record<string, unknown> | null> {
  const contentType = (req.headers.get("content-type") || "").toLowerCase();
  const rawText = await req.text();
  let params: Record<string, unknown> = {};

  if (contentType.includes("application/x-www-form-urlencoded")) {
    const form = new URLSearchParams(rawText);
    for (const [k, v] of form.entries()) {
      params[k] = v;
    }
  } else {
    try {
      const parsedJson = rawText.trim() ? JSON.parse(rawText) : {};
      if (!parsedJson || typeof parsedJson !== "object" || Array.isArray(parsedJson)) {
        return null;
      }
      params = parsedJson as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  // RFC 6749: client_id & client_secret peuvent etre transmis via Authorization: Basic base64(id:secret)
  const authHeader = req.headers.get("authorization") || "";
  if (authHeader.startsWith("Basic ")) {
    try {
      const decoded = Buffer.from(authHeader.slice(6).trim(), "base64").toString("utf8");
      const sep = decoded.indexOf(":");
      if (sep !== -1) {
        const basicId = decodeURIComponent(decoded.slice(0, sep));
        const basicSecret = decodeURIComponent(decoded.slice(sep + 1));
        if (!params.client_id && basicId) params.client_id = basicId;
        if (!params.client_secret && basicSecret) params.client_secret = basicSecret;
      }
    } catch {
      // Ignore malformed Basic header
    }
  }

  return params;
}

export async function POST(req: Request) {
  const requestId = resolveRequestId(req);

  const body = await parseOAuthTokenRequest(req);
  if (!body) {
    return apiV1Error({
      error: "Corps de requete OAuth invalide (JSON ou application/x-www-form-urlencoded attendu)",
      error_code: "VALIDATION_ERROR",
      status: 400,
      request_id: requestId,
    });
  }

  const parsed = V1OAuthTokenSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error({
      error: "Requete OAuth 2.0 invalide",
      error_code: "VALIDATION_ERROR",
      status: 422,
      request_id: requestId,
      errors: zodIssuesToV1Errors(parsed.error),
    });
  }

  try {
    if (parsed.data.grant_type === "authorization_code") {
      if (!parsed.data.code) {
        return apiV1Error({
          error: "Le champ 'code' est obligatoire pour authorization_code",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: requestId,
        });
      }

      const tokens = await PartnerOAuthService.exchangeAuthorizationCode({
        clientId: parsed.data.client_id,
        clientSecret: parsed.data.client_secret,
        code: parsed.data.code,
        redirectUri: parsed.data.redirect_uri,
        codeVerifier: parsed.data.code_verifier,
      });

      return apiV1Success(tokens, { requestId });
    }

    if (!parsed.data.refresh_token) {
      return apiV1Error({
        error: "Le champ 'refresh_token' est obligatoire pour refresh_token",
        error_code: "VALIDATION_ERROR",
        status: 422,
        request_id: requestId,
      });
    }

    const tokens = await PartnerOAuthService.refreshAccessToken({
      clientId: parsed.data.client_id,
      clientSecret: parsed.data.client_secret,
      refreshToken: parsed.data.refresh_token,
    });

    return apiV1Success(tokens, { requestId });
  } catch (err) {
    if (err instanceof ApiV1DomainError) {
      return apiV1Error({
        error: err.message,
        error_code: err.errorCode,
        status: err.status,
        request_id: requestId,
      });
    }
    return apiV1Error({
      error: "Erreur interne lors de l'echange OAuth",
      error_code: "INTERNAL_ERROR",
      status: 500,
      request_id: requestId,
    });
  }
}
