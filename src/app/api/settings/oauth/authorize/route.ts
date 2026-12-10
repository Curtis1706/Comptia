import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, errorResponse, zodErrorResponse, handleServiceError } from "@/lib/api-response";
import { PartnerOAuthService } from "@/lib/services/partner-oauth.service";
import { API_V1_SCOPES } from "@/lib/validators/api-v1";

const AuthorizeSchema = z.object({
  client_id: z.string().min(1),
  redirect_uri: z.string().url(),
  scopes: z.array(z.enum(API_V1_SCOPES)).min(1),
  environment: z.enum(["test", "live"]).default("live"),
  code_challenge: z.string().optional(),
  state: z.string().optional(),
});

export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;

  try {
    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("client_id") || "";
    const redirectUri = searchParams.get("redirect_uri") || "";

    if (!clientId) {
      return errorResponse("Parametre client_id manquant", 400);
    }

    const app = await prisma.partnerApp.findUnique({
      where: { client_id: clientId },
      select: {
        id: true,
        name: true,
        slug: true,
        owner_email: true,
        redirect_uris: true,
        default_scopes: true,
        is_active: true,
        is_verified: true,
      },
    });

    if (!app || !app.is_active) {
      return errorResponse("Application partenaire introuvable ou desactivee", 404);
    }

    if (redirectUri && !app.redirect_uris.includes(redirectUri)) {
      return errorResponse("redirect_uri non autorisee pour cette application", 422);
    }

    return successJson({
      app: {
        id: app.id,
        name: app.name,
        slug: app.slug,
        owner_email: app.owner_email,
        default_scopes: app.default_scopes,
        is_verified: app.is_verified,
      },
      user: {
        id: check.user.id,
        name: check.user.name,
        role: check.user.role,
        company_id: check.user.company_id,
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
    const parsed = AuthorizeSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const app = await prisma.partnerApp.findUnique({
      where: { client_id: parsed.data.client_id },
    });
    if (!app || !app.is_active) {
      return errorResponse("Application partenaire introuvable ou inactive", 404);
    }

    const { code } = await PartnerOAuthService.createAuthorizationCode({
      partnerAppId: app.id,
      companyId: user.company_id,
      grantedByUserId: user.id,
      redirectUri: parsed.data.redirect_uri,
      scopes: parsed.data.scopes,
      environment: parsed.data.environment,
      codeChallenge: parsed.data.code_challenge,
    });

    const redirectUrl = new URL(parsed.data.redirect_uri);
    redirectUrl.searchParams.set("code", code);
    if (parsed.data.state) {
      redirectUrl.searchParams.set("state", parsed.data.state);
    }

    return successJson(
      { redirect_to: redirectUrl.toString() },
      "Autorisation accordee"
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
