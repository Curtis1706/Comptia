import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import {
  successJson,
  errorResponse,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { ApiAccessRequestCreateSchema } from "@/lib/validators/api-access";
import { getOrCreateApiSubscription } from "@/lib/services/api-access.service";
import { sendApiAccessRequestAdminEmail } from "@/lib/email";
import { logAction } from "@/lib/audit";
import { logger } from "@/lib/observability/logger";

/**
 * POST /api/settings/api-access/request
 * Depose une demande d'acces au mode reel (Production) de l'API Ceilow.
 */
export async function POST(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const body = await req.json().catch(() => null);
    const parsed = ApiAccessRequestCreateSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const companyId = user.company_id;
    const sub = await getOrCreateApiSubscription(companyId);

    if (sub.access_status === "approved") {
      return errorResponse(
        "Votre acces API Production est deja autorise.",
        409
      );
    }

    const existingPending = await prisma.apiAccessRequest.findFirst({
      where: { company_id: companyId, status: "pending" },
      select: { id: true },
    });
    if (existingPending) {
      return errorResponse(
        "Une demande d'acces Production est deja en cours de verification.",
        409
      );
    }

    const [company, createdRequest] = await prisma.$transaction(async (tx) => {
      const comp = await tx.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true, ifu: true },
      });
      if (!comp) {
        throw new Error("Entreprise introuvable");
      }

      const reqRow = await tx.apiAccessRequest.create({
        data: {
          company_id: companyId,
          requested_by_user_id: user.id,
          use_case: parsed.data.use_case,
          estimated_monthly_volume: parsed.data.estimated_monthly_volume,
          preferred_billing_mode: parsed.data.preferred_billing_mode,
          preferred_frequency: parsed.data.preferred_frequency,
          notes: parsed.data.notes?.trim() || null,
          status: "pending",
        },
      });

      await tx.apiAccessSubscription.update({
        where: { id: sub.id },
        data: {
          access_status: "pending",
          billing_mode: parsed.data.preferred_billing_mode,
          billing_frequency: parsed.data.preferred_frequency,
          decision_reason: null,
        },
      });

      return [comp, reqRow] as const;
    });

    await logAction({
      company_id: companyId,
      user_id: user.id,
      action: "CREATE",
      resource: "ApiAccessRequest",
      resource_id: createdRequest.id,
      new_data: {
        use_case: createdRequest.use_case,
        estimated_monthly_volume: createdRequest.estimated_monthly_volume,
        preferred_billing_mode: createdRequest.preferred_billing_mode,
        preferred_frequency: createdRequest.preferred_frequency,
      },
    });

    const notifyAdmin = async () => {
      try {
        const emailRes = await sendApiAccessRequestAdminEmail({
          companyName: company.name,
          companyIfu: company.ifu,
          requesterName: user.name,
          requesterEmail: user.email,
          useCase: createdRequest.use_case,
          estimatedVolume: createdRequest.estimated_monthly_volume,
          preferredMode: createdRequest.preferred_billing_mode,
          preferredFrequency: createdRequest.preferred_frequency,
          notes: createdRequest.notes,
        });
        if (!emailRes.ok) {
          logger.error("admin_alert.api_access_request_failed", {
            company_id: companyId,
            request_id: createdRequest.id,
            reason: emailRes.error,
          });
        }
      } catch (err) {
        logger.error("admin_alert.api_access_request_exception", {
          company_id: companyId,
          request_id: createdRequest.id,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    };
    try {
      after(notifyAdmin);
    } catch {
      void notifyAdmin();
    }

    return successJson(
      { request: createdRequest },
      "Demande d'acces Production envoyee. Notre equipe va l'examiner rapidement.",
      201
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
