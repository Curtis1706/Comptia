import crypto from "crypto";
import bcrypt from "bcryptjs";

// RFC 4648 Base32 alphabet
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/**
 * Decodes a base32 string to a Buffer
 */
export function base32Decode(input: string): Buffer {
  const sanitized = input.toUpperCase().replace(/=+$/, "").replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (let i = 0; i < sanitized.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(sanitized[i]);
    if (idx === -1) {
      throw new Error(`Caractère base32 invalide : ${sanitized[i]}`);
    }
    value = (value << 5) | idx;
    bits += 5;

    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }

  return Buffer.from(output);
}

/**
 * Encodes a buffer into a base32 string
 */
export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;

    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

/**
 * Generates a random base32 TOTP secret (20 bytes / 160 bits)
 */
export function generateTotpSecret(): string {
  const randomBytes = crypto.randomBytes(20);
  return base32Encode(randomBytes);
}

/**
 * Generates an otpauth:// URL for authenticator apps
 */
export function getTotpUri(
  secret: string,
  email: string,
  issuer = "Ceilow Super-Admin"
): string {
  const label = `${issuer}:${email}`;
  return `otpauth://totp/${encodeURIComponent(label)}?secret=${secret}&issuer=${encodeURIComponent(
    issuer
  )}&algorithm=SHA1&digits=6&period=30`;
}

/**
 * Computes the 6-digit TOTP token for a given base32 secret and time counter step
 */
export function generateTotpToken(secret: string, timeStep: bigint): string {
  const key = base32Decode(secret);
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigInt64BE(timeStep, 0);

  const hmac = crypto.createHmac("sha1", key);
  hmac.update(counterBuffer);
  const digest = hmac.digest();

  // Dynamic truncation (RFC 4226 §5.4)
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);

  const otp = binary % 1000000;
  return otp.toString().padStart(6, "0");
}

/**
 * Verifies a 6-digit TOTP code against a secret with window ±1 step and anti-replay protection.
 */
export function verifyTotpToken(params: {
  secret: string;
  code: string;
  lastAcceptedStep?: bigint | number | null;
  timestampMs?: number;
  windowSteps?: number;
}): { valid: boolean; acceptedStep?: bigint; reason?: string } {
  const {
    secret,
    code,
    lastAcceptedStep,
    timestampMs = Date.now(),
    windowSteps = 1,
  } = params;

  const cleanCode = code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return { valid: false, reason: "Format de code invalide (6 chiffres requis)" };
  }

  const currentStep = BigInt(Math.floor(timestampMs / 1000 / 30));
  const minStep = currentStep - BigInt(windowSteps);
  const maxStep = currentStep + BigInt(windowSteps);

  const lastStep =
    lastAcceptedStep !== undefined && lastAcceptedStep !== null
      ? BigInt(lastAcceptedStep)
      : null;

  for (let step = maxStep; step >= minStep; step--) {
    // Anti-replay: step must be strictly greater than lastAcceptedStep
    if (lastStep !== null && step <= lastStep) {
      continue;
    }

    try {
      const expectedToken = generateTotpToken(secret, step);
      if (crypto.timingSafeEqual(Buffer.from(cleanCode), Buffer.from(expectedToken))) {
        return { valid: true, acceptedStep: step };
      }
    } catch {
      // In case of decoding issue
      return { valid: false, reason: "Erreur de décodage de la clé TOTP" };
    }
  }

  return { valid: false, reason: "Code TOTP incorrect ou expiré" };
}

// ============================================================
// CHIFFREMENT AES-256-GCM DU SECRET TOTP
// ============================================================

function getEncryptionKey(overrideKey?: string): Buffer {
  const keySource = overrideKey ?? process.env.ADMIN_2FA_ENCRYPTION_KEY;
  if (!keySource) {
    throw new Error(
      "ADMIN_2FA_ENCRYPTION_KEY est absente de la configuration système."
    );
  }

  // Support base64 32 bytes or utf8 string hashed
  let keyBuf: Buffer;
  try {
    keyBuf = Buffer.from(keySource, "base64");
    if (keyBuf.length !== 32) {
      keyBuf = crypto.createHash("sha256").update(keySource).digest();
    }
  } catch {
    keyBuf = crypto.createHash("sha256").update(keySource).digest();
  }
  return keyBuf;
}

/**
 * Encrypts a TOTP secret using AES-256-GCM.
 * Output format: "iv:tag:ciphertext" (all base64)
 */
export function encryptSecret(secret: string, key?: string): string {
  const encryptionKey = getEncryptionKey(key);
  const iv = crypto.randomBytes(12); // Standard 96-bit IV for GCM
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey, iv);

  const encrypted = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString(
    "base64"
  )}`;
}

/**
 * Decrypts a TOTP secret using AES-256-GCM.
 */
export function decryptSecret(encryptedPayload: string, key?: string): string {
  const parts = encryptedPayload.split(":");
  if (parts.length !== 3) {
    throw new Error("Format de charge utile chiffrée invalide (iv:tag:cipher attendu)");
  }

  const [ivB64, tagB64, cipherB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const ciphertext = Buffer.from(cipherB64, "base64");

  const encryptionKey = getEncryptionKey(key);
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}

// ============================================================
// CODES DE RÉCUPÉRATION (RECOVERY CODES)
// ============================================================

/**
 * Generates 10 secure, human-readable recovery codes (format: xxxx-xxxx).
 * Returns plain codes (shown once) and their bcrypt hashes for storage.
 */
export async function generateRecoveryCodes(): Promise<{
  plainCodes: string[];
  hashedCodes: string[];
}> {
  const plainCodes: string[] = [];
  const hashedCodes: string[] = [];

  for (let i = 0; i < 10; i++) {
    const raw = crypto.randomBytes(4).toString("hex").toUpperCase();
    const raw2 = crypto.randomBytes(4).toString("hex").toUpperCase();
    const formatted = `${raw}-${raw2}`;
    plainCodes.push(formatted);
    const hash = await bcrypt.hash(formatted, 10);
    hashedCodes.push(hash);
  }

  return { plainCodes, hashedCodes };
}

/**
 * Verifies and consumes a recovery code.
 * If valid, returns { valid: true, remainingHashes } with the matched code removed.
 */
export async function verifyAndConsumeRecoveryCode(
  enteredCode: string,
  hashedCodes: string[]
): Promise<{ valid: boolean; remainingHashes: string[] }> {
  const normalized = enteredCode.trim().toUpperCase();

  for (let i = 0; i < hashedCodes.length; i++) {
    const match = await bcrypt.compare(normalized, hashedCodes[i]);
    if (match) {
      const remainingHashes = [
        ...hashedCodes.slice(0, i),
        ...hashedCodes.slice(i + 1),
      ];
      return { valid: true, remainingHashes };
    }
  }

  return { valid: false, remainingHashes: hashedCodes };
}
