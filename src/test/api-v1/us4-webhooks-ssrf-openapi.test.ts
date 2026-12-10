import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
  isBlockedIpAddress,
  signWebhookPayload,
  validateWebhookUrl,
  verifyWebhookSignature,
} from "@/lib/webhook-security";
import { computeNextWebhookRetry } from "@/lib/services/webhook-outbox.service";
import { buildOpenApiSpec } from "@/lib/openapi";

export async function testUs4WebhooksSsrfAndOpenApi(): Promise<boolean> {
  // 1. Blocage IP privees, loopback et metadata cloud (SSRF)
  for (const blockedIp of [
    "127.0.0.1",
    "127.10.0.5",
    "10.0.0.1",
    "172.16.0.1",
    "172.31.255.254",
    "192.168.1.10",
    "169.254.169.254",
    "0.0.0.0",
    "224.0.0.1",
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "::ffff:127.0.0.1",
  ]) {
    assert.equal(isBlockedIpAddress(blockedIp), true, `IP ${blockedIp} doit etre bloquee`);
  }

  assert.equal(isBlockedIpAddress("1.1.1.1"), false, "IP publique 1.1.1.1 autorisee");

  // Rejet URL HTTP non HTTPS ou localhost
  const prevDev = process.env.WEBHOOK_ALLOW_HTTP_DEV;
  process.env.WEBHOOK_ALLOW_HTTP_DEV = "false";
  try {
    await assert.rejects(() => validateWebhookUrl("http://exemple.bj/hook"));
    await assert.rejects(() => validateWebhookUrl("https://127.0.0.1/hook"));
    await assert.rejects(() => validateWebhookUrl("https://169.254.169.254/latest/meta-data"));
    await assert.rejects(() => validateWebhookUrl("https://localhost/hook"));
  } finally {
    process.env.WEBHOOK_ALLOW_HTTP_DEV = prevDev;
  }

  // 2. Signature HMAC X-Ceilow-Signature et fenetre anti-rejeu 300s
  const secret = "whsec_test_secret_kilimandjaro_123456";
  const body = JSON.stringify({ event: "invoice.normalized", id: "whdel_1" });
  const nowSec = 1_796_000_000;
  const signed = signWebhookPayload(secret, body, nowSec);
  assert.ok(signed.header.startsWith(`t=${nowSec},v1=`));

  assert.equal(
    verifyWebhookSignature({
      secret,
      rawBody: body,
      signatureHeader: signed.header,
      nowSec: nowSec + 120,
    }),
    true,
    "Signature valide dans la fenetre 300s doit passer"
  );

  assert.equal(
    verifyWebhookSignature({
      secret,
      rawBody: body,
      signatureHeader: signed.header,
      nowSec: nowSec + 301,
    }),
    false,
    "Signature expiree (> 300s) doit etre rejetee"
  );

  assert.equal(
    verifyWebhookSignature({
      secret,
      rawBody: `${body} `,
      signatureHeader: signed.header,
      nowSec,
    }),
    false,
    "Corps altere doit invalider la signature"
  );

  // 3. Backoff exponentiel 1m / 5m / 30m / 2h / 12h puis dead_letter au 6e echec
  const t0 = new Date("2026-12-10T10:00:00.000Z");
  const expectedSec = [60, 300, 1800, 7200, 43200];
  for (let i = 1; i <= 5; i++) {
    const res = computeNextWebhookRetry(i, t0);
    assert.equal(res.status, "pending");
    assert.equal(
      (res.nextRetryAt!.getTime() - t0.getTime()) / 1000,
      expectedSec[i - 1],
      `Tentative ${i} backoff inexact`
    );
  }
  const res6 = computeNextWebhookRetry(6, t0);
  assert.equal(res6.status, "dead_letter");
  assert.equal(res6.nextRetryAt, null);

  // 4. Specification OpenAPI 3.1
  const spec = buildOpenApiSpec("https://ceilow.com");
  assert.equal(spec.openapi, "3.1.0");
  assert.ok(spec.paths["/api/v1/health"]);
  assert.ok(spec.paths["/api/v1/invoices"]);
  assert.ok(spec.paths["/api/v1/accounting/entries"]);
  assert.ok(spec.paths["/api/v1/webhooks"]);
  assert.ok(spec.paths["/api/v1/oauth/token"]);

  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  testUs4WebhooksSsrfAndOpenApi()
    .then(() => console.log("[PASS] US4: webhooks-ssrf-openapi"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
