import { after } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/require-permission";
import { errorResponse, handleServiceError, successJson, zodErrorResponse } from "@/lib/api-response";
import { storage } from "@/lib/storage";
import { logAction } from "@/lib/audit";
import { sendSaasPaymentProofAdminAlertEmail } from "@/lib/email";
import { getPlanLabel, PLAN_CAPABILITIES } from "@/constants/subscription-plans";
import { logger } from "@/lib/observability/logger";

export const runtime = "nodejs";
export const maxDuration = 60;

const ProofMetaSchema = z.object({
  target_plan: z.enum(["pro", "entreprise", "cabinet"]),
  target_frequency: z.enum(["monthly", "yearly"]),
  payment_method: z.enum([
    "mobile_money_mtn",
    "mobile_money_moov",
    "mobile_money_celtiis",
    "bank_transfer",
  ]),
  external_ref: z
    .string({ required_error: "Référence de transaction obligatoire" })
    .trim()
    .min(4, "La référence doit contenir au moins 4 caractères")
    .max(120, "Référence trop longue"),
  amount_xof: z.coerce
    .number()
    .int("Montant entier FCFA requis")
    .positive("Le montant doit être supérieur à 0"),
  notes: z.string().trim().max(500).optional(),
});

const ALLOWED_MIMES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const MAX_BYTES = 5 * 1024 * 1024; // 5 Mo

/**
 * POST /api/settings/billing/payment-proof
 * Depose une capture et reference de paiement Mobile Money pour activation ou renouvellement SaaS.
 * Passe en statut 'pending' et alerte immediatement l'equipe Super-Admin (Q5 Option A).
 */
export async function POST(req: Request) {
  const permCheck = await requirePermission(req, "company_settings", "write");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  if (user.role !== "owner" && user.role !== "admin") {
    return errorResponse(
      "Seul le propriétaire ou l'administrateur du dossier peut soumettre un justificatif de paiement.",
      403
    );
  }

  try {
    const formData = await req.formData();
    const proofFile = formData.get("proof_file") as File | null;

    if (!proofFile || typeof proofFile === "string" || !proofFile.name) {
      return errorResponse("Veuillez joindre une capture d'écran ou un reçu PDF.", 400);
    }

    if (proofFile.size > MAX_BYTES) {
      return errorResponse("Le fichier dépasse la taille maximale autorisée de 5 Mo.", 413);
    }

    const extFromName = proofFile.name.split(".").pop()?.toLowerCase() || "";
    const mime =
      ALLOWED_MIMES[proofFile.type]
        ? proofFile.type
        : extFromName === "pdf"
        ? "application/pdf"
        : extFromName === "png"
        ? "image/png"
        : extFromName === "webp"
        ? "image/webp"
        : extFromName === "jpg" || extFromName === "jpeg"
        ? "image/jpeg"
        : "";

    if (!mime || !ALLOWED_MIMES[mime]) {
      return errorResponse(
        "Format de justificatif non supporté. Formats acceptés : PNG, JPEG, WEBP ou PDF.",
        415
      );
    }

    const metaParsed = ProofMetaSchema.safeParse({
      target_plan: formData.get("target_plan"),
      target_frequency: formData.get("target_frequency"),
      payment_method: formData.get("payment_method"),
      external_ref: formData.get("external_ref"),
      amount_xof: formData.get("amount_xof"),
      notes: formData.get("notes") || undefined,
    });
    if (!metaParsed.success) return zodErrorResponse(metaParsed.error);

    const { target_plan, target_frequency, payment_method, external_ref, amount_xof, notes } =
      metaParsed.data;

    // Anti-doublon strict sur external_ref
    const existingRef = await prisma.subscriptionPayment.findUnique({
      where: { external_ref },
      select: { id: true },
    });
    if (existingRef) {
      return errorResponse(
        `La référence "${external_ref}" a déjà été soumise. Vérifiez vos paiements ou saisissez une autre référence.`,
        409
      );
    }

    const company = await prisma.company.findUnique({
      where: { id: user.company_id },
      select: { id: true, name: true, ifu: true, subscription: true },
    });
    if (!company) {
      return errorResponse("Entreprise introuvable", 404);
    }

    const now = new Date();
    const arrayBuffer = await proofFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const cleanExt = ALLOWED_MIMES[mime];
    const filename = `saas-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${cleanExt}`;
    const storageKey = await storage.uploadPrivateFile(
      buffer,
      filename,
      `private/saas-payment-proofs/${user.company_id}`,
      mime
    );

    const created = await prisma.$transaction(async (tx) => {
      let subscription = company.subscription;
      if (!subscription) {
        const periodEnd = new Date(now);
        periodEnd.setFullYear(periodEnd.getFullYear() + 10);
        subscription = await tx.subscription.create({
          data: {
            company_id: user.company_id,
            plan: "gratuit",
            status: "active",
            billing_frequency: "monthly",
            current_period_start: now,
            current_period_end: periodEnd,
            amount_xof: PLAN_CAPABILITIES.gratuit.monthlyPriceXof,
            is_custom_price: false,
          },
        });
      }

      return tx.subscriptionPayment.create({
        data: {
          subscription_id: subscription.id,
          amount_xof: new Prisma.Decimal(amount_xof),
          payment_method,
          status: "pending",
          external_ref,
          target_plan,
          target_frequency,
          proof_storage_key: storageKey,
          proof_mime_type: mime,
          proof_size_bytes: proofFile.size,
          submitted_by_user_id: user.id,
          notes: notes || null,
        },
      });
    });

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "CREATE",
      resource: "SubscriptionPayment",
      resource_id: created.id,
      details: {
        target_plan,
        target_frequency,
        amount_xof,
        payment_method,
        external_ref,
      },
    });

    const targetPlanLabel = getPlanLabel(target_plan);
    const notifyTask = async () => {
      try {
        const emailRes = await sendSaasPaymentProofAdminAlertEmail({
          companyName: company.name,
          companyIfu: company.ifu,
          submittedByEmail: user.email,
          targetPlanLabel,
          billingFrequency: target_frequency,
          amountXof: amount_xof,
          paymentMethod: payment_method,
          externalRef: external_ref,
        });
        if (!emailRes.ok) {
          logger.error("admin_alert.saas_payment_proof_failed", {
            company_id: user.company_id,
            payment_id: created.id,
            reason: emailRes.error,
          });
        }
      } catch (err) {
        logger.error("admin_alert.saas_payment_proof_exception", {
          company_id: user.company_id,
          payment_id: created.id,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    };
    try {
      after(notifyTask);
    } catch {
      void notifyTask();
    }

    return successJson(
      {
        id: created.id,
        status: created.status,
        target_plan: created.target_plan,
        target_frequency: created.target_frequency,
        amount_xof: Math.round(Number(created.amount_xof)),
        external_ref: created.external_ref,
        created_at: created.created_at,
      },
      "Justificatif enregistré. Notre équipe vérifie votre paiement et activera votre forfait sous peu.",
      201
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
