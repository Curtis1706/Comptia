import { prisma } from "@/lib/prisma";
import { computeErrorFingerprint } from "./fingerprint";
import { logEvent, LogEventInput } from "./logger";
import { ErrorGroupStatus, LogLevel } from "@prisma/client";

export interface CaptureErrorContext {
  company_id?: string | null;
  user_id?: string | null;
  route?: string | null;
  request_id?: string | null;
  source?: string | null;
  http_status?: number | null;
  level?: LogLevel; // Par défaut LogLevel.error
  extra?: Record<string, any>;
}

/**
 * Capture une erreur survenue dans l'application, calcule son empreinte normalisée,
 * l'agrège dans ErrorGroup, crée une ErrorOccurrence et écrit un AppLog.
 * Zéro impact : ne propage JAMAIS d'exception.
 */
export async function captureError(
  err: unknown,
  ctx: CaptureErrorContext = {}
): Promise<string | null> {
  try {
    const { fingerprint, title, sampleStack } = computeErrorFingerprint(err);
    const now = new Date();

    // 1. Recherche du groupe d'erreur existant
    const existingGroup = await prisma.errorGroup.findUnique({
      where: { fingerprint },
      select: { id: true, status: true },
    });

    let groupId: string;

    if (!existingGroup) {
      // Création d'un nouveau groupe
      const created = await prisma.errorGroup.create({
        data: {
          fingerprint,
          title,
          sample_stack: sampleStack,
          status: ErrorGroupStatus.nouveau,
          occurrences: 1,
          first_seen_at: now,
          last_seen_at: now,
        },
        select: { id: true },
      });
      groupId = created.id;
    } else {
      groupId = existingGroup.id;
      // Régression : si le groupe était résolu et qu'une nouvelle occurrence survient,
      // il repasse automatiquement en statut "nouveau".
      const shouldReopen = existingGroup.status === ErrorGroupStatus.resolu;

      await prisma.errorGroup.update({
        where: { id: groupId },
        data: {
          occurrences: { increment: 1 },
          last_seen_at: now,
          ...(shouldReopen
            ? {
                status: ErrorGroupStatus.nouveau,
                resolved_at: null,
                resolved_by_admin_id: null,
              }
            : {}),
        },
      });
    }

    // 2. Création de l'occurrence d'erreur
    await prisma.errorOccurrence.create({
      data: {
        group_id: groupId,
        company_id: ctx.company_id ?? null,
        user_id: ctx.user_id ?? null,
        route: ctx.route ?? null,
        created_at: now,
      },
    });

    // 3. Émission d'un AppLog correspondant
    const rawMessage = err instanceof Error ? err.message : String(err);
    logEvent({
      level: ctx.level ?? LogLevel.error,
      message: `[${title}] ${rawMessage}`,
      source: ctx.source ?? "captureError",
      http_status: ctx.http_status ?? 500,
      route: ctx.route ?? null,
      company_id: ctx.company_id ?? null,
      user_id: ctx.user_id ?? null,
      request_id: ctx.request_id ?? null,
      context: {
        error_group_id: groupId,
        fingerprint,
        stack: sampleStack,
        ...ctx.extra,
      },
    });

    return groupId;
  } catch (loggingErr) {
    // Règle d'or : ne jamais impacter la production locataire
    if (process.env.NODE_ENV !== "production") {
      console.warn("[captureError] Échec d'enregistrement de l'erreur :", loggingErr);
    }
    return null;
  }
}
