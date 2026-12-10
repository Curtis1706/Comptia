import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { maskLast4, redactSecrets } from "@/lib/crypto";
import { buildOpenApiSpec } from "@/lib/openapi";

export function testSecretLeakAudit(): boolean {
  // 1. Redaction recursive des champs et jetons sensibles
  const rawPayload = {
    company_id: "cmp_1",
    mecef_token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.real.sig",
    mecef_token_encrypted: "v1:abc:def:ghi",
    secret_encrypted: "v1:xyz:123:456",
    key_hash: "deadbeef1234",
    client_secret: "clw_psec_secretvalue",
    nested: {
      Authorization: "Bearer clw_live_abcdef1234567890",
      note: "Cle test clw_test_1234567890abcdef dans une chaine",
      webhookSec: "whsec_abcdef1234567890",
    },
  };

  const sanitized = redactSecrets(rawPayload);
  const json = JSON.stringify(sanitized);

  assert.equal(sanitized.mecef_token, "[REDACTED]");
  assert.equal(sanitized.mecef_token_encrypted, "[REDACTED]");
  assert.equal(sanitized.secret_encrypted, "[REDACTED]");
  assert.equal(sanitized.key_hash, "[REDACTED]");
  assert.equal(sanitized.client_secret, "[REDACTED]");
  assert.equal(sanitized.nested.Authorization, "[REDACTED]");
  assert.equal(json.includes("clw_live_abcdef"), false, "Aucune cle clw_live_ ne doit fuiter");
  assert.equal(json.includes("clw_test_123456"), false, "Aucune cle clw_test_ ne doit fuiter");
  assert.equal(json.includes("whsec_abcdef"), false, "Aucun secret whsec_ ne doit fuiter");

  // 2. Masquage strict ****1234
  assert.equal(maskLast4("tok_abcdef1234"), "****1234");
  assert.equal(maskLast4("123"), "****");

  // 3. Specification OpenAPI exempte de tout secret
  const specJson = JSON.stringify(buildOpenApiSpec("https://ceilow.com"));
  assert.equal(/clw_(live|test)_[a-zA-Z0-9]{10,}/.test(specJson), false);
  assert.equal(/whsec_[a-zA-Z0-9]{10,}/.test(specJson), false);

  // 4. Page /developers et doc juridique exemptes de vrais secrets
  const devPage = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "developers", "page.tsx"),
    "utf8"
  );
  assert.equal(/clw_live_[a-zA-Z0-9]{12,}/.test(devPage), false);
  assert.equal(/whsec_[a-zA-Z0-9]{12,}/.test(devPage), false);

  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  testSecretLeakAudit();
  console.log("[PASS] Audit: secret-leak-audit");
}
