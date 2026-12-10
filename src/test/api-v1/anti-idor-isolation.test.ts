import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import { requireApiAuth } from "@/lib/api-v1-auth";
import { isCompanySuspended } from "@/lib/company-suspension";
import { API_V1_PRESETS, API_V1_SCOPES } from "@/lib/validators/api-v1";

export async function testAntiIdorAndIsolation(): Promise<boolean> {
  // 1. Mode maintenance plateforme : full (503) et read_only (503 sur POST, autorise GET)
  const prevMaint = process.env.PLATFORM_MAINTENANCE_MODE;
  try {
    process.env.PLATFORM_MAINTENANCE_MODE = "full";
    const fullReq = new NextRequest("http://localhost/api/v1/company", { method: "GET" });
    const fullRes = await middleware(fullReq);
    assert.equal(fullRes.status, 503);
    const fullBody = await fullRes.json();
    assert.equal(fullBody.error_code, "MAINTENANCE_MODE");

    process.env.PLATFORM_MAINTENANCE_MODE = "read_only";
    const postMaintReq = new NextRequest("http://localhost/api/v1/invoices", { method: "POST" });
    const postMaintRes = await middleware(postMaintReq);
    assert.equal(postMaintRes.status, 503);
  } finally {
    process.env.PLATFORM_MAINTENANCE_MODE = prevMaint;
  }

  // 2. Politique CORS stricte : autorisee sur /health et /openapi.json, absente sur routes authentifiees
  const healthReq = new NextRequest("http://localhost/api/v1/health", { method: "GET" });
  const healthRes = await middleware(healthReq);
  assert.equal(healthRes.headers.get("access-control-allow-origin"), "*");
  assert.ok(healthRes.headers.get("x-request-id"), "X-Request-Id doit etre injecte");

  const privReq = new NextRequest("http://localhost/api/v1/invoices", { method: "GET" });
  const privRes = await middleware(privReq);
  assert.equal(privRes.headers.get("access-control-allow-origin"), null);

  // 3. Rejet sans Bearer sur requireApiAuth (401 UNAUTHORIZED)
  const noBearer = new NextRequest("http://localhost/api/v1/invoices", { method: "GET" });
  const authRes = await requireApiAuth(noBearer, ["invoices:read"]);
  assert.equal(authRes.ok, false);
  if (!authRes.ok) {
    assert.equal(authRes.status, 401);
    assert.equal(authRes.errorCode, "UNAUTHORIZED");
  }

  // 4. Detection suspension entreprise
  const suspTrue = await isCompanySuspended({
    is_suspended: true,
    suspended_reason: "Facture impayee",
    suspended_at: new Date(),
  });
  assert.equal(suspTrue.suspended, true);
  assert.equal(suspTrue.reason, "Facture impayee");

  const suspFalse = await isCompanySuspended({ is_suspended: false });
  assert.equal(suspFalse.suspended, false);

  // 5. Exclusion explicite : aucun scope ne permet de gerer le jeton DGI sur /api/v1/*
  assert.equal(
    (API_V1_SCOPES as readonly string[]).includes("mecef:write"),
    false,
    "Aucun scope API ne doit permettre d'ecrire le jeton DGI"
  );
  assert.ok(API_V1_PRESETS.pos.includes("invoices:validate"));
  assert.equal(API_V1_PRESETS.read_only.includes("invoices:write"), false);

  // 6. Protection /oauth/authorize sans session -> redirection /login
  const oauthReq = new NextRequest("http://localhost/oauth/authorize?client_id=test", {
    method: "GET",
  });
  const oauthRes = await middleware(oauthReq);
  assert.equal(oauthRes.status, 307);
  assert.ok(
    oauthRes.headers.get("location")?.includes("/login"),
    "/oauth/authorize doit rediriger vers /login sans session"
  );

  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  testAntiIdorAndIsolation()
    .then(() => console.log("[PASS] US1: anti-idor-isolation"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
