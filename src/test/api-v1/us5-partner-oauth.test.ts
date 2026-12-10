import assert from "node:assert/strict";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { verifyPkceS256 } from "@/lib/services/partner-oauth.service";
import {
  V1OAuthTokenSchema,
  V1PartnerCompanyCreateSchema,
} from "@/lib/validators/api-v1";

export function testUs5PartnerOAuth(): boolean {
  // 1. Verification PKCE S256
  const verifier = "ceilow-pkce-code-verifier-secret-random-string-123456";
  const challenge = crypto.createHash("sha256").update(verifier, "utf8").digest("base64url");
  assert.equal(verifyPkceS256(verifier, challenge), true, "PKCE S256 valide doit reussir");
  assert.equal(verifyPkceS256(`${verifier}-alt`, challenge), false, "PKCE altere doit echouer");

  // 2. Validation schema echange /oauth/token
  const authCodeGrant = V1OAuthTokenSchema.safeParse({
    grant_type: "authorization_code",
    client_id: "clw_app_123",
    client_secret: "clw_sec_456",
    code: "clw_code_abc",
    redirect_uri: "https://partner.exemple.bj/callback",
    code_verifier: verifier,
  });
  assert.equal(authCodeGrant.success, true);

  const refreshGrant = V1OAuthTokenSchema.safeParse({
    grant_type: "refresh_token",
    client_id: "clw_app_123",
    client_secret: "clw_sec_456",
    refresh_token: "clw_pref_xyz",
  });
  assert.equal(refreshGrant.success, true);

  // 3. Provisionnement entreprise partenaire (IFU 13 chiffres + scopes obligatoires)
  const partnerCompanyOk = V1PartnerCompanyCreateSchema.safeParse({
    name: "Boutique Cotonou Partner",
    ifu: "3202612345678",
    email: "dirigeant@partnerclient.bj",
    tax_regime: "reel",
    environment: "live",
    scopes: ["invoices:read", "invoices:write", "invoices:validate"],
  });
  assert.equal(partnerCompanyOk.success, true);

  const partnerBadIfu = V1PartnerCompanyCreateSchema.safeParse({
    name: "Boutique",
    ifu: "123",
    email: "a@b.bj",
    scopes: ["invoices:read"],
  });
  assert.equal(partnerBadIfu.success, false, "IFU partenaire invalide doit etre rejete");

  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  testUs5PartnerOAuth();
  console.log("[PASS] US5: partner-oauth");
}
