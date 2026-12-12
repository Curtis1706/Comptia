import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { successJson, errorResponse, zodErrorResponse, handlePrismaError } from "@/lib/api-response";
import { RegisterSchema } from "@/lib/validators";
import { logAction } from "@/lib/audit";
import { rateLimit, distributedRateLimit, RATE_LIMITS, getClientIp } from "@/lib/rate-limit";
import { seedAccountsForCompany } from "@/lib/syscohada-seed";
import { sendWelcomeEmail } from "@/lib/email";
import { verifySignupOtpChallenge } from "@/lib/otp";
import bcrypt from "bcryptjs";

const RegisterWithOtpSchema = RegisterSchema.extend({
  otp_code: z
    .string({ required_error: "Code de verification a 6 chiffres obligatoire" })
    .trim()
    .regex(/^\d{6}$/, "Le code de verification doit comporter 6 chiffres"),
  otp_token: z
    .string({ required_error: "Jeton de verification manquant" })
    .min(16, "Jeton de verification invalide"),
});

/**
 * POST /api/auth/register
 * Verifies signup OTP, creates a new Company + Admin user and seeds the SYSCOHADA chart of accounts in a single transaction.
 */
export async function POST(req: NextRequest) {
  // Rate limit: 5 registrations per IP per 15 minutes
  const ip = getClientIp(req);
  const rl = rateLimit(`register:${ip}`, RATE_LIMITS.auth);
  if (!rl.success) {
    return errorResponse("Trop de tentatives. Réessayez dans 15 minutes.", 429);
  }

  try {
    const body = await req.json();
    const parsed = RegisterWithOtpSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const { email, password, name, company: companyData, otp_code, otp_token } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();
    const companyEmail = (companyData.email ?? normalizedEmail).toLowerCase().trim();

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

    // Check for duplicate email (case-insensitive)
    const existingUser = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: "insensitive" },
      },
    });
    if (existingUser) {
      return errorResponse("Cet email est déjà utilisé", 409);
    }

    // Check for duplicate IFU (live companies only)
    const existingCompany = await prisma.company.findFirst({
      where: { ifu: companyData.ifu, is_sandbox_tenant: false },
    });
    if (existingCompany) {
      return errorResponse("Cet IFU est déjà enregistré", 409);
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    // Create company, admin user and seed SYSCOHADA chart of accounts in a transaction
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

      // Seed SYSCOHADA chart of accounts atomically
      await seedAccountsForCompany(tx, company.id);

      return { company, user };
    });

    await logAction({
      company_id: result.company.id,
      user_id: result.user.id,
      action: "CREATE",
      resource: "Company",
      resource_id: result.company.id,
      new_data: { company: result.company },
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
      { user: result.user, company: result.company },
      "Compte créé avec succès",
      201
    );
  } catch (err) {
    return handlePrismaError(err);
  }
}
