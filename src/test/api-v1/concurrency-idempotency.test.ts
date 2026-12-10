import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { NextRequest } from "next/server";
import {
  distributedRateLimit,
  buildRateLimitHeaders,
  rateLimit,
  withDgiConcurrencySlot,
} from "@/lib/rate-limit";
import { runWithIdempotency } from "@/lib/idempotency";
import { ApiV1DomainError } from "@/lib/api-v1-auth";

export async function testConcurrencyAndIdempotency(): Promise<boolean> {
  // 1. Rate limiting memoire & fallback Redis fail-open
  const key = `test:rl:${Date.now()}`;
  const r1 = rateLimit(key, { limit: 3, windowMs: 60_000 });
  const r2 = rateLimit(key, { limit: 3, windowMs: 60_000 });
  const r3 = rateLimit(key, { limit: 3, windowMs: 60_000 });
  const r4 = rateLimit(key, { limit: 3, windowMs: 60_000 });
  assert.equal(r1.success, true);
  assert.equal(r2.remaining, 1);
  assert.equal(r3.remaining, 0);
  assert.equal(r4.success, false);

  const headersExceeded = buildRateLimitHeaders(r4);
  assert.equal(headersExceeded["X-RateLimit-Limit"], "3");
  assert.equal(headersExceeded["X-RateLimit-Remaining"], "0");
  assert.ok(Number(headersExceeded["Retry-After"]) >= 1);

  // Fallback fail-open si UPSTASH_REDIS_REST_URL pointe sur un port injoignable
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.UPSTASH_REDIS_REST_URL = "http://127.0.0.1:19999";
  process.env.UPSTASH_REDIS_REST_TOKEN = "invalid-token";
  try {
    const fallbackRes = await distributedRateLimit(`failopen:${Date.now()}`, {
      limit: 10,
      windowMs: 60_000,
    });
    assert.equal(fallbackRes.success, true);
    assert.equal(fallbackRes.backend, "memory");
  } finally {
    process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
  }

  // 2. Exigence Idempotency-Key (400 IDEMPOTENCY_KEY_REQUIRED)
  const reqNoKey = new NextRequest("http://localhost/api/v1/invoices", {
    method: "POST",
    headers: { "content-type": "application/json" },
  });
  const noKeyResult = await runWithIdempotency({
    req: reqNoKey,
    companyId: "cmp_test",
    actorKey: "key:test",
    method: "POST",
    path: "/api/v1/invoices",
    rawBody: { test: 1 },
    requestId: "req_test_no_key",
    handler: async () => ({ status: 201, body: { success: true } }),
  });
  assert.equal(noKeyResult.status, 400);
  assert.equal(noKeyResult.errorCode, "IDEMPOTENCY_KEY_REQUIRED");

  // 3. Concurrence DGI bornee par entreprise (max 2 simultanes pour test)
  let active = 0;
  let maxObserved = 0;
  await Promise.all(
    Array.from({ length: 6 }, () =>
      withDgiConcurrencySlot(
        "cmp_concurrency_slot",
        async () => {
          active++;
          maxObserved = Math.max(maxObserved, active);
          await new Promise((r) => setTimeout(r, 25));
          active--;
        },
        2
      )
    )
  );
  assert.ok(maxObserved <= 2, `Concurrence DGI attendue <= 2, observee: ${maxObserved}`);

  // 4. Erreur domaine typee
  const err = new ApiV1DomainError("Conflit", "IDEMPOTENCY_CONFLICT", 409);
  assert.equal(err.status, 409);
  assert.equal(err.errorCode, "IDEMPOTENCY_CONFLICT");

  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  testConcurrencyAndIdempotency()
    .then(() => console.log("[PASS] US1: concurrency-idempotency"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
