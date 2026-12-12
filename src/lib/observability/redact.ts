/**
 * Module de masquage récursif des données confidentielles et sensibles.
 * Conforme aux règles d'audit, de confidentialité et RGPD/DGI de Ceilow.
 */

const SENSITIVE_KEY_PATTERNS = [
  /passw(or)?d/i,
  /secret/i,
  /token/i,
  /auth(orization)?/i,
  /bearer/i,
  /cookie/i,
  /credit_?card/i,
  /card_?num(ber)?/i,
  /cvv|cvc/i,
  /two_?factor/i,
  /recovery_?codes?/i,
  /api_?key/i,
  /private_?key/i,
];

// Regex pour détecter les numéros de cartes de crédit (13 à 19 chiffres consécutifs ou avec tirets/espaces)
const CREDIT_CARD_REGEX = /\b(?:\d[ -]*?){13,19}\b/g;

// Regex pour tokens JWT
const JWT_REGEX = /eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/g;

/**
 * Masque une valeur scalaire ou sérialisée.
 */
function redactString(val: string): string {
  let redacted = val.replace(JWT_REGEX, "[JWT_MASQUÉ]");
  redacted = redacted.replace(CREDIT_CARD_REGEX, "[CARTE_MASQUÉE]");
  return redacted;
}

/**
 * Masque récursivement les clés et valeurs sensibles d'un objet ou tableau JSON.
 */
export function redact<T>(data: T): T {
  if (data === null || data === undefined) {
    return data;
  }

  if (typeof data === "string") {
    return redactString(data) as unknown as T;
  }

  if (typeof data !== "object") {
    return data;
  }

  if (Array.isArray(data)) {
    return data.map((item) => redact(item)) as unknown as T;
  }

  const result: Record<string, any> = {};

  for (const [key, value] of Object.entries(data as Record<string, any>)) {
    const isSensitiveKey = SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));

    if (isSensitiveKey) {
      result[key] = "[CONFIDENTIEL_MASQUÉ]";
    } else if (typeof value === "object" && value !== null) {
      result[key] = redact(value);
    } else if (typeof value === "string") {
      result[key] = redactString(value);
    } else {
      result[key] = value;
    }
  }

  return result as T;
}
