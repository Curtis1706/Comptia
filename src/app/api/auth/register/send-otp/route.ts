import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { successJson, errorResponse, zodErrorResponse, handlePrismaError } from "@/lib/api-response";
import { distributedRateLimit, RATE_LIMITS, getClientIp } from "@/lib/rate-limit";
import { createSignupOtpChallenge } from "@/lib/otp";
import { sendSignupOtpEmail } from "@/lib/email";
import { logger } from "@/lib/observability/logger";
import { isSaasTrialEligibleByIfu } from "@/lib/services/plan-entitlements.service";

const SendSignupOtpSchema = z.object({
  email: z.string({ required_error: "L'adresse email est obligatoire" }).trim().email("Adresse email invalide"),
  name: z.string({ required_error: "Le nom complet est obligatoire" }).trim().min(1, "Nom obligatoire"),
  ifu: z.string().trim().regex(/^\d{13}$/, "L'IFU doit comporter exactement 13 chiffres").optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rlIp = await distributedRateLimit(`register_otp_ip:${ip}`, RATE_LIMITS.auth);
  if (!rlIp.success) {
    return errorResponse("Trop de demandes de code. Reessayez dans 15 minutes.", 429);
  }

  try {
    const body = await req.json();
    const parsed = SendSignupOtpSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const normalizedEmail = parsed.data.email.toLowerCase();

    const rlEmail = await distributedRateLimit(`register_otp_mail:${normalizedEmail}`, RATE_LIMITS.auth);
    if (!rlEmail.success) {
      return errorResponse("Trop d'envois pour cette adresse. Reessayez dans 15 minutes.", 429);
    }

    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: "insensitive" } },
      select: { id: true },
    });
    if (existingUser) {
      return errorResponse("Cet email est déjà utilisé", 409);
    }

    let trialEligible = true;
    if (parsed.data.ifu) {
      const existingCompany = await prisma.company.findFirst({
        where: { ifu: parsed.data.ifu, is_sandbox_tenant: false },
        select: { id: true },
      });
      if (existingCompany) {
        return errorResponse("Cet IFU est déjà enregistré", 409);
      }
      trialEligible = await isSaasTrialEligibleByIfu(parsed.data.ifu);
    }

    const challenge = createSignupOtpChallenge(normalizedEmail);
    const mailRes = await sendSignupOtpEmail({
      to: normalizedEmail,
      name: parsed.data.name,
      code: challenge.code,
    });

    if (!mailRes.ok) {
      logger.error("auth.signup_otp_send_failed", {
        email: normalizedEmail,
        reason: mailRes.error,
      });
      return errorResponse(
        "Impossible d'envoyer le code de verification par e-mail pour le moment. Reessayez.",
        502
      );
    }

    return successJson(
      {
        otp_token: challenge.otpToken,
        expires_in_seconds: challenge.expiresInSeconds,
        trial_eligible: trialEligible,
      },
      "Code de verification envoye par e-mail."
    );
  } catch (err) {
    return handlePrismaError(err);
  }
}
