import { apiV1Error, apiV1Success, resolveRequestId, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { ApiV1DomainError } from "@/lib/api-v1-auth";
import { V1OAuthTokenSchema } from "@/lib/validators/api-v1";
import { PartnerOAuthService } from "@/lib/services/partner-oauth.service";

export async function POST(req: Request) {
  const requestId = resolveRequestId(req);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiV1Error({
      error: "Corps JSON invalide",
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
