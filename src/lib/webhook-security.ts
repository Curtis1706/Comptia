import dns from "node:dns/promises";
import net from "node:net";
import http from "node:http";
import https from "node:https";
import { computeHmacSha256Hex, timingSafeEqualStr } from "@/lib/crypto";

export interface SsrfValidationResult {
  url: URL;
  resolvedAddress: string;
  family: 4 | 6;
}

/**
 * Verifie si une adresse IPv4 appartient a une plage privee, loopback, link-local ou reservee.
 */
export function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 127) return true; // Loopback 127.0.0.0/8
  if (a === 169 && b === 254) return true; // Link-local / Metadata cloud 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918 172.16.0.0/12
  if (a === 192 && b === 168) return true; // RFC1918 192.168.0.0/16
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast & reserve
  return false;
}

/**
 * Verifie si une adresse IPv6 appartient a une plage loopback, ULA, link-local ou IPv4-mapped privee.
 */
export function isBlockedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase().split("%")[0];
  if (lower === "::" || lower === "::1") return true;
  if (lower.startsWith("fe80:") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) {
    return true; // Link-local fe80::/10
  }
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // Unique local fc00::/7
  if (lower.startsWith("ff")) return true; // Multicast
  if (lower.startsWith("::ffff:")) {
    const v4 = lower.slice(7);
    if (net.isIPv4(v4)) return isBlockedIpv4(v4);
  }
  return false;
}

export function isBlockedIpAddress(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return isBlockedIpv4(ip);
  if (kind === 6) return isBlockedIpv6(ip);
  return true;
}

/**
 * Valide une URL de webhook contre les attaques SSRF :
 * - HTTPS obligatoire en production (HTTP tolere uniquement en dev/test explicite)
 * - Aucune IP litérale privee ou DNS resolvant vers une plage privee/loopback/metadata
 */
export async function validateWebhookUrl(rawUrl: string): Promise<SsrfValidationResult> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("URL de webhook invalide");
  }

  const allowHttp =
    process.env.NODE_ENV !== "production" && process.env.WEBHOOK_ALLOW_HTTP_DEV === "true";

  if (parsed.protocol !== "https:" && !(allowHttp && parsed.protocol === "http:")) {
    throw new Error("Le protocole HTTPS est obligatoire pour les endpoints webhook");
  }

  if (parsed.username || parsed.password) {
    throw new Error("Les identifiants integres dans l'URL ne sont pas autorises");
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!hostname || hostname === "localhost" || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error(`Hote webhook interdit pour des raisons de securite (${hostname})`);
  }

  if (net.isIP(hostname) !== 0) {
    if (isBlockedIpAddress(hostname)) {
      throw new Error(`Adresse IP privee ou reservee interdite (${hostname})`);
    }
    return {
      url: parsed,
      resolvedAddress: hostname,
      family: net.isIPv6(hostname) ? 6 : 4,
    };
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error(`Resolution DNS impossible pour ${hostname}`);
  }

  for (const rec of records) {
    if (isBlockedIpAddress(rec.address)) {
      throw new Error(`Le nom d'hote ${hostname} resout vers une adresse IP interdite (${rec.address})`);
    }
  }

  return {
    url: parsed,
    resolvedAddress: records[0].address,
    family: records[0].family === 6 ? 6 : 4,
  };
}

export function signWebhookPayload(secret: string, rawBody: string, timestampSec?: number): {
  header: string;
  timestamp: number;
} {
  const ts = timestampSec ?? Math.floor(Date.now() / 1000);
  const sig = computeHmacSha256Hex(secret, `${ts}.${rawBody}`);
  return {
    timestamp: ts,
    header: `t=${ts},v1=${sig}`,
  };
}

export function verifyWebhookSignature(params: {
  secret: string;
  rawBody: string;
  signatureHeader: string;
  toleranceSeconds?: number;
  nowSec?: number;
}): boolean {
  const parts = Object.fromEntries(
    params.signatureHeader.split(",").map((kv) => {
      const idx = kv.indexOf("=");
      return idx > 0 ? [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()] : ["", ""];
    })
  );

  const ts = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isFinite(ts) || !v1) return false;

  const now = params.nowSec ?? Math.floor(Date.now() / 1000);
  const tolerance = params.toleranceSeconds ?? 300;
  if (Math.abs(now - ts) > tolerance) return false;

  const expected = computeHmacSha256Hex(params.secret, `${ts}.${params.rawBody}`);
  return timingSafeEqualStr(v1, expected);
}

/**
 * Delivre une requete webhook vers l'IP pre-validee (protection anti-DNS rebinding)
 * sans suivre les redirections 3xx et avec timeout strict de 5 secondes.
 */
export async function deliverSignedWebhook(params: {
  url: string;
  secret: string;
  event: string;
  deliveryId: string;
  environment: string;
  payloadJson: string;
}): Promise<{ ok: boolean; status: number | null; responseBody: string; error?: string }> {
  let validated: SsrfValidationResult;
  try {
    validated = await validateWebhookUrl(params.url);
  } catch (err) {
    return {
      ok: false,
      status: null,
      responseBody: "",
      error: err instanceof Error ? err.message : "Validation SSRF echouee",
    };
  }

  const { header: sigHeader } = signWebhookPayload(params.secret, params.payloadJson);
  const targetUrl = validated.url;
  const isHttps = targetUrl.protocol === "https:";
  const transport = isHttps ? https : http;
  const port = targetUrl.port ? Number(targetUrl.port) : isHttps ? 443 : 80;
  const pathWithQuery = `${targetUrl.pathname}${targetUrl.search}`;

  return new Promise((resolve) => {
    let settled = false;
    const done = (res: { ok: boolean; status: number | null; responseBody: string; error?: string }) => {
      if (!settled) {
        settled = true;
        resolve(res);
      }
    };

    const req = transport.request(
      {
        host: validated.resolvedAddress,
        port,
        path: pathWithQuery,
        method: "POST",
        servername: isHttps ? targetUrl.hostname : undefined,
        headers: {
          Host: targetUrl.host,
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": Buffer.byteLength(params.payloadJson, "utf8"),
          "User-Agent": "Ceilow-Webhooks/1.0",
          "X-Ceilow-Event": params.event,
          "X-Ceilow-Delivery-Id": params.deliveryId,
          "X-Ceilow-Environment": params.environment,
          "X-Ceilow-Signature": sigHeader,
        },
        timeout: 5000,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          done({
            ok: false,
            status,
            responseBody: "",
            error: `Redirection HTTP ${status} refusee par politique anti-SSRF`,
          });
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        res.on("data", (chunk: Buffer) => {
          if (totalBytes < 4096) {
            chunks.push(chunk.subarray(0, 4096 - totalBytes));
            totalBytes += chunk.length;
          }
        });
        res.on("end", () => {
          const responseBody = Buffer.concat(chunks).toString("utf8");
          const ok = status >= 200 && status < 300;
          done({
            ok,
            status,
            responseBody,
            ...(ok ? {} : { error: `Reponse HTTP ${status} du destinataire` }),
          });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("Timeout webhook apres 5000 ms"));
    });
    req.on("error", (err) => {
      done({
        ok: false,
        status: null,
        responseBody: "",
        error: err.message || "Erreur reseau webhook",
      });
    });

    req.write(params.payloadJson);
    req.end();
  });
}
