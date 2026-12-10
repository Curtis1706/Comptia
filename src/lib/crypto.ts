import crypto from "node:crypto";

export type SecretPurpose = "mecef" | "webhook";

const SENSITIVE_KEY_PATTERN =
  /^(token|secret|password|authorization|api_key|apikey|key_hash|mecef_token|mecef_token_encrypted|client_secret|client_secret_hash|secret_encrypted|refresh_token)$/i;

let warnedFallbackKey = false;

function resolveEncryptionKey(purpose: SecretPurpose): Buffer {
  const envName =
    purpose === "mecef" ? "MECEF_ENCRYPTION_KEY" : "WEBHOOK_ENCRYPTION_KEY";
  const raw =
    process.env[envName] || process.env.CEILOW_KMS_MASTER_KEY || "";

  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        `Variable d'environnement de chiffrement manquante (${envName} ou CEILOW_KMS_MASTER_KEY)`
      );
    }
    if (!warnedFallbackKey) {
      warnedFallbackKey = true;
    }
    const devSeed =
      process.env.AUTH_SECRET ||
      process.env.NEXTAUTH_SECRET ||
      "ceilow-dev-insecure-encryption-seed-only";
    return crypto
      .createHash("sha256")
      .update(`${purpose}:${devSeed}`)
      .digest();
  }

  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  if (/^[A-Za-z0-9+/=]{43,44}$/.test(trimmed)) {
    const decoded = Buffer.from(trimmed, "base64");
    if (decoded.length === 32) return decoded;
  }
  return crypto.createHash("sha256").update(`${purpose}:${trimmed}`).digest();
}

/**
 * Chiffre un secret en AES-256-GCM avec AAD obligatoire (company_id) au format v1:<iv>:<tag>:<ciphertext>.
 */
export function encryptSecret(
  plaintext: string,
  aadCompanyId: string,
  purpose: SecretPurpose = "mecef"
): string {
  if (!plaintext) {
    throw new Error("Impossible de chiffrer une chaine vide");
  }
  if (!aadCompanyId) {
    throw new Error("AAD company_id obligatoire pour le chiffrement");
  }

  const key = resolveEncryptionKey(purpose);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aadCompanyId, "utf8"));

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

/**
 * Dechiffre un secret versionne v1:<iv>:<tag>:<ciphertext> en verifiant strictement l'AAD (company_id).
 */
export function decryptSecret(
  payload: string,
  aadCompanyId: string,
  purpose: SecretPurpose = "mecef"
): string {
  if (!payload || !aadCompanyId) {
    throw new Error("Payload chiffre ou AAD manquant");
  }

  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Format de secret chiffre invalide (version v1 attendue)");
  }

  const [, ivStr, tagStr, cipherStr] = parts;
  const key = resolveEncryptionKey(purpose);
  const iv = Buffer.from(ivStr, "base64url");
  const tag = Buffer.from(tagStr, "base64url");
  const ciphertext = Buffer.from(cipherStr, "base64url");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from(aadCompanyId, "utf8"));
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/**
 * Empreinte SHA-256 hexadecimale deterministe (pour codes OAuth, tokens, PDF et cles API).
 */
export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

/**
 * Hache une cle API avec le poivre applicatif si configure.
 */
export function hashApiKey(rawKey: string): string {
  const pepper = process.env.API_KEY_PEPPER?.trim();
  if (!pepper) {
    return sha256Hex(rawKey);
  }
  return crypto.createHmac("sha256", pepper).update(rawKey).digest("hex");
}

/**
 * Genere un jeton opaque securise dote d'un prefixe lisible (clw_test_, clw_live_, whsec_, etc.).
 */
export function generatePrefixedToken(prefix: string, byteLength = 24): string {
  const random = crypto.randomBytes(byteLength).toString("base64url");
  return `${prefix}${random}`;
}

/**
 * Calcule le HMAC-SHA256 hex pour signature webhook ou verification.
 */
export function computeHmacSha256Hex(secret: string, message: string): string {
  return crypto.createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

/**
 * Comparaison en temps constant de deux chaines hexadecimales ou ASCII.
 */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Masque un secret en conservant uniquement les 4 derniers caracteres.
 */
export function maskLast4(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 4) return "****";
  return `****${clean.slice(-4)}`;
}

/**
 * Purge recursivement tout champ sensible avant journalisation ou audit.
 */
export function redactSecrets<T>(value: T, depth = 0): T {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === "string") {
    const scrubbed = value
      .replace(
        /(clw_(?:live|test|psec|pat|code)_[A-Za-z0-9_-]+|whsec_[A-Za-z0-9_-]+)/g,
        "[REDACTED]"
      )
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
      .replace(
        /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
        "[REDACTED_JWT]"
      );
    return scrubbed as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, depth + 1)) as unknown as T;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSecrets(v, depth + 1);
      }
    }
    return out as T;
  }
  return value;
}
