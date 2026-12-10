import { prisma } from "@/lib/prisma";

export interface CompanySuspensionStatus {
  suspended: boolean;
  reason: string | null;
  suspended_at: Date | null;
}

/**
 * Verifie si une entreprise est suspendue au niveau plateforme.
 */
export async function isCompanySuspended(
  companyOrId:
    | string
    | { is_suspended?: boolean | null; suspended_reason?: string | null; suspended_at?: Date | null }
): Promise<CompanySuspensionStatus> {
  if (typeof companyOrId !== "string") {
    return {
      suspended: Boolean(companyOrId.is_suspended),
      reason: companyOrId.suspended_reason ?? null,
      suspended_at: companyOrId.suspended_at ?? null,
    };
  }

  const company = await prisma.company.findUnique({
    where: { id: companyOrId },
    select: {
      is_suspended: true,
      suspended_reason: true,
      suspended_at: true,
    },
  });

  if (!company) {
    return { suspended: false, reason: null, suspended_at: null };
  }

  return {
    suspended: company.is_suspended,
    reason: company.suspended_reason ?? null,
    suspended_at: company.suspended_at ?? null,
  };
}
