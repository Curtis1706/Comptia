import crypto from "node:crypto";
import { timingSafeEqualStr } from "@/lib/crypto";

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes

function resolveOtpSecret(): string {
  const secret =
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.CEILOW_KMS_MASTER_KEY;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Variable AUTH_SECRET manquante pour la verification OTP");
    }
    return "ceilow-dev-otp-secret-only";
  }
  return secret;
}

function signOtpPayload(payload: string, otpCode: string): string {
  return crypto
    .createHmac("sha256", resolveOtpSecret())
    .update(`${payload}|${otpCode}`, "utf8")
    .digest("hex");
}

/**
 * Genere un code OTP a 6 chiffres et son jeton signe HMAC (le code n'est jamais expose dans le jeton).
 */
export function createSignupOtpChallenge(email: string): {
  code: string;
  otpToken: string;
  expiresInSeconds: number;
} {
  const normalizedEmail = email.toLowerCase().trim();
  const code = String(crypto.randomInt(100_000, 1_000_000));
  const nonce = crypto.randomBytes(12).toString("hex");
  const expiresAt = Date.now() + OTP_TTL_MS;
  const payload = `${normalizedEmail}|${nonce}|${expiresAt}`;
  const sig = signOtpPayload(payload, code);
  const otpToken = `${Buffer.from(payload, "utf8").toString("base64url")}.${sig}`;

  return {
    code,
    otpToken,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
  };
}

/**
 * Verifie un code OTP a 6 chiffres face au jeton HMAC et a l'adresse email.
 */
export function verifySignupOtpChallenge(params: {
  email: string;
  otpCode: string;
  otpToken: string;
}): { valid: true } | { valid: false; error: string } {
  const code = params.otpCode.trim();
  if (!/^\d{6}$/.test(code)) {
    return { valid: false, error: "Le code de verification doit comporter 6 chiffres." };
  }

  const parts = params.otpToken.trim().split(".");
  if (parts.length !== 2) {
    return { valid: false, error: "Jeton de verification invalide." };
  }

  const [payloadB64, providedSig] = parts;
  let payload: string;
  try {
    payload = Buffer.from(payloadB64, "base64url").toString("utf8");
  } catch {
    return { valid: false, error: "Jeton de verification corrompu." };
  }

  const segments = payload.split("|");
  if (segments.length !== 3) {
    return { valid: false, error: "Format de jeton OTP invalide." };
  }

  const [tokenEmail, , expStr] = segments;
  const expiresAt = Number(expStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return { valid: false, error: "Ce code a expire. Cliquez sur Renvoyer le code." };
  }

  if (tokenEmail !== params.email.toLowerCase().trim()) {
    return { valid: false, error: "Ce code ne correspond pas a l'adresse e-mail saisie." };
  }

  const expectedSig = signOtpPayload(payload, code);
  if (!timingSafeEqualStr(providedSig, expectedSig)) {
    return { valid: false, error: "Code de verification incorrect." };
  }

  return { valid: true };
}
