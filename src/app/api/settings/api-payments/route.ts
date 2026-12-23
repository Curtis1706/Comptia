import crypto from "node:crypto";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import {
  successJson,
  errorResponse,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { ApiPaymentProofMetaSchema } from "@/lib/validators/api-access";
import {
  getOrCreateApiSubscription,
  getPaymentInstructions,
  getSubscriptionExpectedAmount,
} from "@/lib/services/api-access.service";
import { storage } from "@/lib/storage";
import { logAction } from "@/lib/audit";
import { sendApiPaymentProofAdminEmail } from "@/lib/email";
import { logger } from "@/lib/observability/logger";

const MAX_PROOF_BYTES = 5 * 1024 * 1024; // 5 Mo
const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * GET /api/settings/api-payments
 * Liste les justificatifs soumis et les coordonnees officielles de reglement.
 */
export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const companyId = user.company_id;
    const [sub, instructions, proofs] = await Promise.all([
      getOrCreateApiSubscription(companyId),
      getPaymentInstructions(),
      prisma.apiPaymentProof.findMany({
        where: { company_id: companyId },
        orderBy: { created_at: "desc" },
        take: 30,
        select: {
          id: true,
          fiscal_profile_id: true,
          fiscal_profile: {
            select: { id: true, name: true, branch_name: true, ifu: true },
          },
          billing_frequency: true,
          months_covered: true,
          expected_amount_xof: true,
          payment_method: true,
          transaction_ref: true,
          proof_mime_type: true,
          notes: true,
          status: true,
          rejection_reason: true,
          reviewed_at: true,
          created_at: true,
        },
      }),
    ]);

    return successJson({
      instructions,
      contract: {
        monthly_fee_xof: Math.round(Number(sub.monthly_fee_xof)),
        annual_fee_xof: Math.round(Number(sub.annual_fee_xof)),
        billing_frequency: sub.billing_frequency,
      },
      proofs: proofs.map((p) => ({
        ...p,
        expected_amount_xof: Math.round(Number(p.expected_amount_xof)),
      })),
    });
  } catch (err) {
    return handleServiceError(err);
  }
}

/**
 * POST /api/settings/api-payments
 * Soumission multipart d'une capture de paiement + reference de transaction.
 */
export async function POST(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const companyId = user.company_id;
    const sub = await getOrCreateApiSubscription(companyId);

    if (sub.access_status !== "approved") {
      return errorResponse(
        "Votre acces API Production doit d'abord etre autorise avant de soumettre un paiement.",
        403
      );
    }

    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return errorResponse("Requete multipart invalide.", 400);
    }

    const proofFile = formData.get("proof");
    if (!proofFile || !(proofFile instanceof File)) {
      return errorResponse(
        "Joignez la capture d'ecran ou le recu PDF du paiement (champ proof).",
        422
      );
    }

    const ext = ALLOWED_MIME_EXT[proofFile.type];
    if (!ext) {
      return errorResponse(
        "Format de fichier non accepte. Formats autorises : PNG, JPEG, WebP ou PDF.",
        415
      );
    }

    if (proofFile.size <= 0 || proofFile.size > MAX_PROOF_BYTES) {
      return errorResponse(
        "Le fichier doit faire au maximum 5 Mo.",
        413
      );
    }

    const parsedMeta = ApiPaymentProofMetaSchema.safeParse({
      transaction_ref: formData.get("transaction_ref"),
      payment_method: formData.get("payment_method"),
      billing_frequency: formData.get("billing_frequency"),
      notes: formData.get("notes") ? String(formData.get("notes")) : undefined,
    });
    if (!parsedMeta.success) {
      return zodErrorResponse(parsedMeta.error);
    }

    const duplicate = await prisma.apiPaymentProof.findUnique({
      where: {
        payment_method_transaction_ref: {
          payment_method: parsedMeta.data.payment_method,
          transaction_ref: parsedMeta.data.transaction_ref,
        },
      },
      select: { id: true },
    });
    if (duplicate) {
      return errorResponse(
        "Cette reference de transaction a deja ete soumise pour ce moyen de paiement.",
        409
      );
    }

    const rawProfileId = formData.get("fiscal_profile_id");
    const fiscalProfileId =
      typeof rawProfileId === "string" && rawProfileId.trim()
        ? rawProfileId.trim()
        : null;

    let targetProfile: {
      id: string;
      name: string;
      branch_name: string | null;
      ifu: string;
      monthly_fee_xof: any;
      annual_fee_xof: any;
      revoked_at: Date | null;
      billing_status: any;
    } | null = null;

    if (fiscalProfileId) {
      targetProfile = await prisma.apiFiscalProfile.findFirst({
        where: { id: fiscalProfileId, owner_company_id: companyId },
        select: {
          id: true,
          name: true,
          branch_name: true,
          ifu: true,
          monthly_fee_xof: true,
          annual_fee_xof: true,
          revoked_at: true,
          billing_status: true,
        },
      });
      if (!targetProfile) {
        return errorResponse("Etablissement ou filiale introuvable", 404);
      }
      if (targetProfile.revoked_at) {
        return errorResponse(
          "Ce profil a ete revoque par un administrateur. Contactez le support.",
          403
        );
      }
    }

    const { expectedAmountXof, monthsCovered } = targetProfile
      ? parsedMeta.data.billing_frequency === "yearly"
        ? {
            expectedAmountXof: Math.round(Number(targetProfile.annual_fee_xof)),
            monthsCovered: 12,
          }
        : {
            expectedAmountXof: Math.round(Number(targetProfile.monthly_fee_xof)),
            monthsCovered: 1,
          }
      : getSubscriptionExpectedAmount(sub, parsedMeta.data.billing_frequency);

    const buffer = Buffer.from(await proofFile.arrayBuffer());
    const safeFilename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const storageKey = await storage.uploadPrivateFile(
      buffer,
      safeFilename,
      `api-payments/${companyId}`,
      proofFile.type
    );

    const [company, created] = await prisma.$transaction(async (tx) => {
      const comp = await tx.company.findUnique({
        where: { id: companyId },
        select: { name: true, ifu: true },
      });
      const proof = await tx.apiPaymentProof.create({
        data: {
          company_id: companyId,
          subscription_id: sub.id,
          fiscal_profile_id: targetProfile?.id ?? null,
          partner_app_id: sub.partner_app_id,
          submitted_by_user_id: user.id,
          billing_frequency: parsedMeta.data.billing_frequency,
          months_covered: monthsCovered,
          expected_amount_xof: expectedAmountXof,
          payment_method: parsedMeta.data.payment_method,
          transaction_ref: parsedMeta.data.transaction_ref,
          proof_storage_key: storageKey,
          proof_mime_type: proofFile.type,
          notes: parsedMeta.data.notes || null,
          status: "pending",
        },
        select: {
          id: true,
          fiscal_profile_id: true,
          billing_frequency: true,
          months_covered: true,
          expected_amount_xof: true,
          payment_method: true,
          transaction_ref: true,
          status: true,
          created_at: true,
        },
      });

      if (targetProfile) {
        const shouldMoveToReview =
          targetProfile.billing_status === "not_started" ||
          targetProfile.billing_status === "suspended" ||
          targetProfile.billing_status === "grace";
        await tx.apiFiscalProfile.update({
          where: { id: targetProfile.id },
          data: {
            billing_frequency: parsedMeta.data.billing_frequency,
            ...(shouldMoveToReview
              ? {
                  billing_status: "payment_review",
                  payment_review_since: new Date(),
                }
              : {}),
          },
        });
      }

      return [comp, proof] as const;
    });

    await logAction({
      company_id: companyId,
      user_id: user.id,
      action: "CREATE",
      resource: "ApiPaymentProof",
      resource_id: created.id,
      new_data: {
        billing_frequency: created.billing_frequency,
        expected_amount_xof: Number(created.expected_amount_xof),
        payment_method: created.payment_method,
        transaction_ref: created.transaction_ref,
      },
    });

    if (company) {
      const profileLabel = targetProfile
        ? targetProfile.branch_name
          ? `${targetProfile.name} (${targetProfile.branch_name})`
          : targetProfile.name
        : null;
      const notifyAdmin = async () => {
        try {
          const emailRes = await sendApiPaymentProofAdminEmail({
            companyName: company.name,
            companyIfu: company.ifu,
            profileLabel,
            billingFrequency: created.billing_frequency,
            expectedAmountXof: Math.round(Number(created.expected_amount_xof)),
            paymentMethod: created.payment_method,
            transactionRef: created.transaction_ref,
          });
          if (!emailRes.ok) {
            logger.error("admin_alert.api_payment_proof_failed", {
              company_id: companyId,
              proof_id: created.id,
              reason: emailRes.error,
            });
          }
        } catch (err) {
          logger.error("admin_alert.api_payment_proof_exception", {
            company_id: companyId,
            proof_id: created.id,
            reason: err instanceof Error ? err.message : String(err),
          });
        }
      };
      try {
        after(notifyAdmin);
      } catch {
        void notifyAdmin();
      }
    }

    return successJson(
      {
        proof: {
          ...created,
          expected_amount_xof: Math.round(Number(created.expected_amount_xof)),
        },
      },
      "Justificatif enregistre. Notre equipe va le verifier rapidement.",
      201
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
