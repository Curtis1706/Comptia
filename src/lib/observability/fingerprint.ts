import { createHash } from "crypto";

export interface ErrorFingerprintResult {
  fingerprint: string;
  title: string;
  sampleStack: string | null;
}

/**
 * Normalise une chaîne de stack trace pour regrouper les erreurs identiques
 * indépendamment des chemins absolus locaux/serveur, numéros de lignes et identifiants volatils.
 */
export function normalizeStackTrace(stack: string): { normalizedFrames: string[]; sampleStack: string } {
  if (!stack) {
    return { normalizedFrames: [], sampleStack: "" };
  }

  const lines = stack.split("\n").map((l) => l.trim()).filter(Boolean);

  // Normaliser chaque ligne de stack
  const normalizedFrames: string[] = [];

  for (const line of lines) {
    // Si c'est la ligne du message initial, on l'ignore pour la stack
    if (!line.startsWith("at ")) {
      continue;
    }

    let frame = line;

    // Supprimer les chemins absolus (Windows: C:\... ou Unix: /home/... /var/... /app/...)
    frame = frame.replace(/([a-zA-Z]:)?[\\/][\w.\-_\\/]+/g, "<path>");

    // Supprimer les numéros de ligne et de colonne :123:45 ou (line 123, col 45)
    frame = frame.replace(/:\d+:\d+/g, ":<pos>");
    frame = frame.replace(/:\d+/g, ":<pos>");

    // Supprimer les UUIDs
    frame = frame.replace(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, "<uuid>");

    // Supprimer les cuids ou tokens hexadécimaux / hashes
    frame = frame.replace(/\b(c[a-z0-9]{24}|[0-9a-fA-F]{24,})\b/g, "<id>");

    // Supprimer les nombres isolés
    frame = frame.replace(/\b\d+\b/g, "<num>");

    normalizedFrames.push(frame);
    if (normalizedFrames.length >= 5) {
      break;
    }
  }

  return {
    normalizedFrames,
    sampleStack: stack.slice(0, 4000), // Conserve les 4000 premiers caractères de la stack réelle
  };
}

/**
 * Normalise le message d'erreur pour éliminer les IDs, dates, UUIDs et valeurs volatiles.
 */
export function normalizeErrorMessage(msg: string): string {
  if (!msg) return "Erreur inconnue";

  let normalized = msg;

  // Supprimer les UUIDs
  normalized = normalized.replace(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, "<uuid>");

  // Supprimer les cuids ou IDs
  normalized = normalized.replace(/\b(c[a-z0-9]{24})\b/g, "<id>");

  // Supprimer les adresses IP
  normalized = normalized.replace(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g, "<ip>");

  // Supprimer les dates ISO
  normalized = normalized.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z?/g, "<date>");

  // Supprimer les nombres dans les messages (ex: "ID 1234 introuvable" -> "ID <num> introuvable")
  normalized = normalized.replace(/\b\d+\b/g, "<num>");

  return normalized.trim();
}

/**
 * Calcule l'empreinte SHA-256 stable d'une erreur selon la spécification Jalon 3:
 * message d'erreur + nom de l'erreur + 5 premières frames de la stack après normalisation.
 */
export function computeErrorFingerprint(err: unknown): ErrorFingerprintResult {
  let errorName = "Error";
  let rawMessage = "Erreur inconnue";
  let rawStack = "";

  if (err instanceof Error) {
    errorName = err.name || "Error";
    rawMessage = err.message || "";
    rawStack = err.stack || "";
  } else if (typeof err === "string") {
    rawMessage = err;
  } else if (err && typeof err === "object") {
    const obj = err as Record<string, any>;
    errorName = obj.name || "Error";
    rawMessage = obj.message || JSON.stringify(err);
    rawStack = obj.stack || "";
  }

  const normalizedMessage = normalizeErrorMessage(rawMessage);
  const { normalizedFrames, sampleStack } = normalizeStackTrace(rawStack);

  const title = `${errorName}: ${normalizedMessage.slice(0, 200)}`;

  // Construction de la chaîne d'empreinte
  const fingerprintPayload = [
    errorName,
    normalizedMessage,
    ...normalizedFrames,
  ].join("|");

  const fingerprint = createHash("sha256").update(fingerprintPayload, "utf8").digest("hex");

  return {
    fingerprint,
    title,
    sampleStack: sampleStack || null,
  };
}
