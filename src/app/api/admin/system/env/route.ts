import { NextRequest, NextResponse } from "next/server";
import { withAdmin } from "@/lib/admin/guard";

export const ENV_WHITELIST = [
  "NODE_ENV",
  "DATABASE_URL",
  "NEXTAUTH_URL",
  "MECEF_MODE",
  "MECEF_API_URL",
  "MECEF_TOKEN_URL",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_FROM",
  "APP_URL",
  "ADMIN_SESSION_TTL_HOURS",
  "ADMIN_LOCKOUT_MAX_ATTEMPTS",
] as const;

export const GET = withAdmin(
  "system:read",
  async (_req: NextRequest, { admin }: { admin: any }) => {
    try {
      if (admin.role !== "super_admin") {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "Seul un super administrateur a accès à la liste des variables d'environnement",
          },
          { status: 403 }
        );
      }

      const envList = ENV_WHITELIST.map((key) => {
        const rawValue = process.env[key];
        const isConfigured = typeof rawValue === "string" && rawValue.trim().length > 0;

        return {
          key,
          isConfigured,
          maskedValue: isConfigured ? "••••••••••••••••" : "Non configurée",
        };
      });

      return NextResponse.json({
        success: true,
        data: {
          items: envList,
          whitelistCount: ENV_WHITELIST.length,
          securityNotice: "Variables d'infrastructure exposées sous contrôle strict. Les secrets d'authentification admin ne sont jamais accessibles.",
        },
        error: null,
      });
    } catch (err: any) {
      return NextResponse.json(
        { success: false, data: null, error: err.message || "Erreur interne" },
        { status: 500 }
      );
    }
  }
);
