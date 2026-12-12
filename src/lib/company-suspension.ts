import { prisma } from "@/lib/prisma";

export interface CompanySuspensionStatus {
  suspended: boolean;
  reason: string | null;
  suspended_at: Date | null;
}

interface CacheEntry {
  status: CompanySuspensionStatus;
  expiresAt: number;
}

const suspensionCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 20_000;

/**
 * Verifie si une entreprise est suspendue au niveau plateforme (avec cache 20s par ID).
 */
export async function isCompanySuspended(
  companyOrId:
    | string
    | {
        is_suspended?: boolean | null;
        suspended_reason?: string | null;
        suspension_reason?: string | null;
        suspended_at?: Date | null;
      }
): Promise<CompanySuspensionStatus> {
  if (typeof companyOrId !== "string") {
    return {
      suspended: Boolean(companyOrId.is_suspended),
      reason: companyOrId.suspended_reason ?? companyOrId.suspension_reason ?? null,
      suspended_at: companyOrId.suspended_at ?? null,
    };
  }

  if (!companyOrId) {
    return { suspended: false, reason: null, suspended_at: null };
  }

  const now = Date.now();
  const cached = suspensionCache.get(companyOrId);
  if (cached && cached.expiresAt > now) {
    return cached.status;
  }

  try {
    const company = await prisma.company.findUnique({
      where: { id: companyOrId },
      select: {
        is_suspended: true,
        suspended_reason: true,
        suspension_reason: true,
        suspended_at: true,
      },
    });

    const status: CompanySuspensionStatus = !company
      ? { suspended: false, reason: null, suspended_at: null }
      : {
          suspended: company.is_suspended,
          reason: company.suspended_reason ?? company.suspension_reason ?? null,
          suspended_at: company.suspended_at ?? null,
        };

    suspensionCache.set(companyOrId, {
      status,
      expiresAt: now + CACHE_TTL_MS,
    });
    return status;
  } catch (err) {
    console.error("[isCompanySuspended] Erreur lors de la lecture du statut :", err);
    return { suspended: false, reason: null, suspended_at: null };
  }
}

/**
 * Invalide immediatement le cache de suspension pour une entreprise donnee.
 */
export function invalidateCompanySuspensionCache(companyId: string): void {
  suspensionCache.delete(companyId);
}
