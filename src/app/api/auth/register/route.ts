import { NextRequest, after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { successJson, errorResponse, zodErrorResponse, handlePrismaError } from "@/lib/api-response";
import { RegisterBaseSchema } from "@/lib/validators";
import { logAction } from "@/lib/audit";
import { rateLimit, distributedRateLimit, RATE_LIMITS, getClientIp } from "@/lib/rate-limit";
import { seedAccountsForCompany } from "@/lib/syscohada-seed";
import { sendWelcomeEmail } from "@/lib/email";
import { verifySignupOtpChallenge } from "@/lib/otp";
import { isSaasTrialEligibleByIfu } from "@/lib/services/plan-entitlements.service";
import { PLAN_CAPABILITIES, SAAS_TRIAL_DAYS } from "@/constants/subscription-plans";
import bcrypt from "bcryptjs";

const RegisterWithOtpSchema = RegisterBaseSchema.extend({
  otp_code: z
    .string({ required_error: "Code de verification a 6 chiffres obligatoire" })
    .trim()
    .regex(/^\d{6}$/, "Le code de verification doit comporter 6 chiffres"),
  otp_token: z
    .string({ required_error: "Jeton de verification manquant" })
    .min(16, "Jeton de verification invalide"),
}).refine((d) => d.password === d.password_confirmation, {
  message: "Les mots de passe ne correspondent pas",
  path: ["password_confirmation"],
});

/**
 * POST /api/auth/register
 * Verifies signup OTP, creates Company + Admin user + SYSCOHADA chart of accounts + Subscription + Trial registry atomically.
 */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`register:${ip}`, RATE_LIMITS.auth);
  if (!rl.success) {
    return errorResponse("Trop de tentatives. Réessayez dans 15 minutes.", 429);
  }

  try {
    const body = await req.json();
    const parsed = RegisterWithOtpSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const {
      email,
      password,
      name,
      company: companyData,
      onboarding,
      plan_selection,
      otp_code,
      otp_token,
    } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();
    const companyEmail = (companyData.email ?? normalizedEmail).toLowerCase().trim();
    const selectedPlan = plan_selection?.plan ?? "gratuit";
    const billingFrequency = plan_selection?.billing_frequency ?? "monthly";

    const rlVerify = await distributedRateLimit(`register_otp_verify:${normalizedEmail}`, {
      limit: 5,
      windowMs: 10 * 60 * 1000,
    });
    if (!rlVerify.success) {
      return errorResponse(
        "Trop de tentatives de code incorrect. Demandez un nouveau code dans quelques minutes.",
        429
      );
    }

    const otpCheck = verifySignupOtpChallenge({
      email: normalizedEmail,
      otpCode: otp_code,
      otpToken: otp_token,
    });
    if (!otpCheck.valid) {
      return errorResponse(otpCheck.error, 400);
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (existingUser) {
      return errorResponse("Cet email est déjà utilisé", 409);
    }

    const existingCompany = await prisma.company.findFirst({
      where: { ifu: companyData.ifu, is_sandbox_tenant: false },
      select: { id: true },
    });
    if (existingCompany) {
      return errorResponse("Cet IFU est déjà enregistré", 409);
    }

    if (selectedPlan === "pro") {
      const trialEligible = await isSaasTrialEligibleByIfu(companyData.ifu);
      if (!trialEligible) {
        return errorResponse(
          "Cet IFU a déjà bénéficié de l'essai gratuit Pro de 14 jours. Veuillez sélectionner le Plan Gratuit pour démarrer.",
          409
        );
      }
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + SAAS_TRIAL_DAYS * 24 * 60 * 60 * 1000);
    const freePeriodEnd = new Date(now);
    freePeriodEnd.setFullYear(freePeriodEnd.getFullYear() + 10);

    const result = await prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          name: companyData.name,
          ifu: companyData.ifu,
          rccm: companyData.rccm,
          type: companyData.type,
          tax_regime: companyData.tax_regime,
          sector: companyData.sector,
          address: companyData.address,
          postal_code: companyData.postal_code,
          city: companyData.city,
          country: companyData.country,
          phone: companyData.phone,
          email: companyEmail,
          website: companyData.website,
          accounting_start_date: companyData.accounting_start_date,
          fiscal_year_end: companyData.fiscal_year_end,
          team_size_range: onboarding?.team_size_range ?? "1",
          primary_goal: onboarding?.primary_goal ?? "invoicing",
          onboarding_completed_at: now,
        },
      });

      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          password: hashedPassword,
          name,
          role: "owner",
          company_id: company.id,
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          company_id: true,
          created_at: true,
        },
      });

      await seedAccountsForCompany(tx, company.id);

      const isProTrial = selectedPlan === "pro";
      const subscription = await tx.subscription.create({
        data: {
          company_id: company.id,
          plan: isProTrial ? "pro" : "gratuit",
          status: isProTrial ? "trialing" : "active",
          billing_frequency: billingFrequency,
          current_period_start: now,
          current_period_end: isProTrial ? trialEndsAt : freePeriodEnd,
          trial_ends_at: isProTrial ? trialEndsAt : null,
          amount_xof: isProTrial
            ? billingFrequency === "yearly"
              ? PLAN_CAPABILITIES.pro.yearlyPriceXof
              : PLAN_CAPABILITIES.pro.monthlyPriceXof
            : 0,
          is_custom_price: false,
        },
      });

      if (isProTrial) {
        await tx.saasIfuTrialRegistry.create({
          data: {
            ifu: companyData.ifu.trim(),
            first_company_id: company.id,
            first_subscription_id: subscription.id,
            trial_started_at: now,
            trial_ends_at: trialEndsAt,
          },
        });
      }

      return { company, user, subscription };
    });

    await logAction({
      company_id: result.company.id,
      user_id: result.user.id,
      action: "CREATE",
      resource: "Company",
      resource_id: result.company.id,
      new_data: {
        company: result.company,
        subscription: {
          plan: result.subscription.plan,
          status: result.subscription.status,
          billing_frequency: result.subscription.billing_frequency,
          trial_ends_at: result.subscription.trial_ends_at,
        },
      },
      ip_address: ip,
    });

    const welcomeTask = async () => {
      await sendWelcomeEmail({
        to: result.user.email,
        name: result.user.name,
        companyName: result.company.name,
        ifu: result.company.ifu,
      });
    };
    try {
      after(welcomeTask);
    } catch {
      void welcomeTask();
    }

    return successJson(
      {
        user: result.user,
        company: result.company,
        subscription: {
          plan: result.subscription.plan,
          status: result.subscription.status,
          billing_frequency: result.subscription.billing_frequency,
          trial_ends_at: result.subscription.trial_ends_at,
        },
      },
      "Compte créé avec succès",
      201
    );
  } catch (err) {
    return handlePrismaError(err);
  }
}
