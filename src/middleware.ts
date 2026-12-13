import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { jwtVerify } from "jose";
import {
  DEFAULT_PERMISSIONS,
  Module,
  UserRole,
  hasAccess,
} from "@/lib/permissions";

const ADMIN_PUBLIC_PATHS = [
  "/admin/login",
  "/admin/login/2fa",
  "/admin/login/enroll",
];

function applyAdminSecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate"
  );
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

async function verifyEdgeAdminToken(req: NextRequest) {
  const cookieName =
    process.env.NODE_ENV === "production"
      ? "__Secure-authjs.admin-session-token"
      : "authjs.admin-session-token";

  const tokenStr = req.cookies.get(cookieName)?.value;
  if (!tokenStr) return null;

  try {
    const secret = new TextEncoder().encode(
      process.env.ADMIN_AUTH_SECRET ||
        "ceilow_dev_admin_auth_secret_must_be_32_chars_min!"
    );
    const { payload } = await jwtVerify(tokenStr, secret, {
      algorithms: ["HS256"],
    });

    if (!payload.adminId || payload.twoFactorVerified !== true) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

const MAINTENANCE_WHITELIST_PATHS = [
  "/admin",
  "/api/admin",
  "/api/v1",
  "/api/cron",
  "/api/system/status",
  "/api/health",
  "/health",
  "/api/webhooks",
  "/public/invoices",
  "/api/public/invoices",
  "/maintenance",
  "/compte-suspendu",
  "/_next",
  "/favicon.ico",
  "/logo",
  "/images",
];

export function isMaintenanceWhitelisted(pathname: string): boolean {
  return MAINTENANCE_WHITELIST_PATHS.some((prefix) =>
    prefix === "/maintenance" ? pathname === "/maintenance" : pathname.startsWith(prefix)
  );
}

let edgeCachedMaintenance: {
  enabled: boolean;
  message: string | null;
  estimatedEndAt: string | null;
  scope: "full" | "read_only";
} | null = null;
let edgeLastCheckTime = 0;

async function getEdgeMaintenanceStatus(origin: string) {
  const now = Date.now();
  if (edgeCachedMaintenance && now - edgeLastCheckTime < 15_000) {
    return edgeCachedMaintenance;
  }

  try {
    const res = await fetch(`${origin}/api/system/status`, {
      cache: "no-store",
      headers: { "x-internal-middleware": "true" },
    });
    if (res.ok) {
      const json = await res.json();
      if (json.success && json.data?.maintenance) {
        edgeCachedMaintenance = json.data.maintenance;
        edgeLastCheckTime = now;
      }
    }
  } catch {
    // Ne pas bloquer si echec temporaire
  }
  return edgeCachedMaintenance;
}

const PAGE_ROUTE_MODULES: { prefix: string; module: Module }[] = [
  { prefix: "/dashboard", module: "dashboard" },
  { prefix: "/facturation", module: "invoices" },
  { prefix: "/comptabilite", module: "accounting_entries" },
  { prefix: "/tiers", module: "third_parties" },
  { prefix: "/tva", module: "vat_declarations" },
  { prefix: "/rapprochement", module: "bank_reconciliation" },
  { prefix: "/paie", module: "payroll" },
  { prefix: "/documents", module: "documents" },
  { prefix: "/reporting", module: "reporting" },
  { prefix: "/cabinet", module: "cabinet_management" },
];

const PROTECTED_APP_PREFIXES = [
  ...PAGE_ROUTE_MODULES.map((r) => r.prefix),
  "/parametres",
  "/oauth/authorize",
];

function isPathMatch(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // =========================================================================
  // BRANCHE PRIORITAIRE SÉCURISÉE : BACK OFFICE SUPER-ADMIN (/admin & /api/admin)
  // =========================================================================
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    const allowlistStr = process.env.ADMIN_IP_ALLOWLIST?.trim();
    if (allowlistStr) {
      const allowedIps = allowlistStr.split(",").map((ip) => ip.trim()).filter(Boolean);
      const forwarded = req.headers.get("x-forwarded-for");
      const clientIp = forwarded ? forwarded.split(",")[0].trim() : "unknown";
      if (!allowedIps.includes(clientIp)) {
        if (pathname.startsWith("/api/")) {
          return applyAdminSecurityHeaders(
            NextResponse.json(
              { success: false, data: null, error: "Adresse IP non autorisée pour le back office." },
              { status: 403 }
            )
          );
        }
        return applyAdminSecurityHeaders(
          new NextResponse("Accès interdit (restriction d'adresse IP)", { status: 403 })
        );
      }
    }

    const isPublicAdminApi = pathname.startsWith("/api/admin/auth");
    const isPublicAdminPage = ADMIN_PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p));

    const adminPayload = await verifyEdgeAdminToken(req);

    if (adminPayload && isPublicAdminPage) {
      return applyAdminSecurityHeaders(NextResponse.redirect(new URL("/admin", req.url)));
    }

    if (isPublicAdminApi || isPublicAdminPage) {
      return applyAdminSecurityHeaders(NextResponse.next());
    }

    if (!adminPayload) {
      if (pathname.startsWith("/api/")) {
        return applyAdminSecurityHeaders(
          NextResponse.json(
            { success: false, data: null, error: "Session administrateur requise." },
            { status: 401 }
          )
        );
      }
      return applyAdminSecurityHeaders(NextResponse.redirect(new URL("/admin/login", req.url)));
    }

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-admin-id", (adminPayload.adminId as string) || "");
    requestHeaders.set("x-admin-role", (adminPayload.role as string) || "");
    requestHeaders.set("x-admin-email", (adminPayload.email as string) || "");

    return applyAdminSecurityHeaders(NextResponse.next({ request: { headers: requestHeaders } }));
  }

  // =========================================================================
  // CONTRÔLE DU MODE MAINTENANCE LOCATAIRE (JALON 4)
  // =========================================================================
  if (!isMaintenanceWhitelisted(pathname)) {
    const maintenance = await getEdgeMaintenanceStatus(req.nextUrl.origin);

    if (maintenance?.enabled) {
      const isApi = pathname.startsWith("/api/");
      const isMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method.toUpperCase());

      if (maintenance.scope === "full") {
        if (isApi) {
          return NextResponse.json(
            {
              success: false,
              data: null,
              error:
                maintenance.message ||
                "Plateforme en maintenance programmée. Réessayez ultérieurement.",
            },
            { status: 503 }
          );
        }
        return NextResponse.redirect(new URL("/maintenance", req.url));
      }

      if (maintenance.scope === "read_only" && isMutation) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error:
              "Plateforme temporairement en lecture seule pour maintenance. Les modifications sont suspendues.",
          },
          { status: 503 }
        );
      }
    }
  }

  // Branche dediee API Publique Ceilow (/api/v1/*) & Cron (/api/cron/*) :
  // - Bypass NextAuth cookie redirect
  // - Injection X-Request-Id si absent
  // - Garde maintenance plateforme (full / read_only)
  // - CORS autorise uniquement sur /api/v1/health et /api/v1/openapi.json
  if (pathname.startsWith("/api/v1/") || pathname === "/api/v1" || pathname.startsWith("/api/cron/")) {
    const requestId = req.headers.get("x-request-id")?.trim() || `req_${crypto.randomUUID().replace(/-/g, "")}`;
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-request-id", requestId);

    const isPublicV1Route =
      pathname === "/api/v1/health" || pathname === "/api/v1/openapi.json";

    if (pathname.startsWith("/api/v1/")) {
      const maint = (process.env.PLATFORM_MAINTENANCE_MODE || process.env.API_MAINTENANCE_MODE || "none").toLowerCase();
      if (maint === "full") {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "L'API Ceilow est temporairement en maintenance programmee.",
            error_code: "MAINTENANCE_MODE",
            request_id: requestId,
          },
          { status: 503, headers: { "X-Request-Id": requestId, "Retry-After": "60" } }
        );
      }
      if (maint === "read_only" && !["GET", "HEAD", "OPTIONS"].includes(req.method.toUpperCase())) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: "L'API Ceilow est temporairement en mode lecture seule pour maintenance.",
            error_code: "MAINTENANCE_MODE",
            request_id: requestId,
          },
          { status: 503, headers: { "X-Request-Id": requestId, "Retry-After": "60" } }
        );
      }
    }

    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set("X-Request-Id", requestId);
    if (isPublicV1Route) {
      res.headers.set("Access-Control-Allow-Origin", "*");
      res.headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
      res.headers.set("Access-Control-Allow-Headers", "Content-Type, X-Request-Id");
    }
    return res;
  }

  // =========================================================================
  // PAGES & PDF PUBLICS TEMPORAIRES (FR-007) : NOINDEX, NO-STORE, SANS AUTH
  // =========================================================================
  if (
    pathname.startsWith("/public/invoices/") ||
    pathname.startsWith("/api/public/invoices/")
  ) {
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    return res;
  }

  const isProtectedApi =
    pathname.startsWith("/api/") &&
    !pathname.startsWith("/api/auth") &&
    pathname !== "/api/system/status" &&
    pathname !== "/api/contact";

  const isProtectedPage = PROTECTED_APP_PREFIXES.some((prefix) =>
    isPathMatch(pathname, prefix)
  );

  // 1. Validate JWT token
  let token = await getToken({
    req,
    secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  });

  if (!token) {
    token = await getToken({
      req,
      secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
      cookieName:
        process.env.NODE_ENV === "production"
          ? "__Secure-authjs.session-token"
          : "authjs.session-token",
    });
  }

  // Fiche S1 : Rejet immédiat si le compte utilisateur est suspendu
  if (token && token.is_active === false) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { success: false, data: null, error: "Compte suspendu" },
        { status: 401 }
      );
    }
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("error", "account_suspended");
    return NextResponse.redirect(loginUrl);
  }

  // Redirect authenticated users away from auth pages
  if (token && (pathname === "/login" || pathname === "/register")) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  // 2. Allow public routes, robots.txt, sitemap.xml, and unknown URLs (so Next.js serves /not-found with HTTP 404)
  if (!isProtectedApi && !isProtectedPage) {
    return NextResponse.next();
  }

  // Unauthenticated API requests → 401
  if (!token && isProtectedApi) {
    return NextResponse.json(
      { success: false, data: null, error: "Non authentifié" },
      { status: 401 }
    );
  }

  // Unauthenticated protected page requests → redirect to login
  if (!token && isProtectedPage) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const userRole = ((token.role as string) || "viewer") as UserRole;

  // =========================================================================
  // NOTE D'ARCHITECTURE DE SÉCURITÉ (RBAC & EDGE RUNTIME) :
  // Le middleware Next.js s'exécute dans l'Edge Runtime sans accès direct à Prisma.
  // Ce contrôle de page fournit un confort de navigation optimiste et une
  // redirection immédiate basée sur les rôles par défaut.
  //
  // LA SÉCURITÉ RÉELLE ET STRICTE est assurée côté serveur par `requirePermission()`
  // sur l'ensemble des 59 routes API et dans les Server/Client Components avec `usePermissions()`.
  // Si une entreprise personnalise sa matrice RBAC, les routes API bloquent
  // formellement toute action non autorisée même si l'URL de page était visitée.
  // =========================================================================
  const matrix = DEFAULT_PERMISSIONS;

  // 3. Protection des routes de pages (P4)
  if (!pathname.startsWith("/api/")) {
    // Cas spécial /parametres : accessible si AU MOINS UNE section l'est
    if (pathname.startsWith("/parametres")) {
      const isSettingsAccessible =
        hasAccess(matrix, userRole, "company_settings") ||
        hasAccess(matrix, userRole, "chart_of_accounts") ||
        hasAccess(matrix, userRole, "user_management") ||
        hasAccess(matrix, userRole, "mecef_settings") ||
        hasAccess(matrix, userRole, "audit_log") ||
        hasAccess(matrix, userRole, "subscription_billing");

      if (!isSettingsAccessible) {
        return redirectToFirstAccessibleRoute(req, userRole);
      }
    } else {
      // Cas général des routes de pages
      const matchedRoute = PAGE_ROUTE_MODULES.find((r) =>
        pathname.startsWith(r.prefix)
      );

      if (matchedRoute) {
        const canAccessModule =
          matchedRoute.module === "payroll"
            ? hasAccess(matrix, userRole, "payroll") || hasAccess(matrix, userRole, "employees")
            : hasAccess(matrix, userRole, matchedRoute.module);

        if (!canAccessModule) {
          return redirectToFirstAccessibleRoute(req, userRole);
        }
      }
    }
  }

  // Inject user data as request headers for downstream handlers
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-user-id", (token.id as string) ?? "");
  requestHeaders.set("x-company-id", (token.company_id as string) ?? "");
  requestHeaders.set("x-user-role", userRole);
  requestHeaders.set("x-user-email", (token.email as string) ?? "");

  return NextResponse.next({ request: { headers: requestHeaders } });
}

function redirectToFirstAccessibleRoute(req: NextRequest, role: UserRole) {
  const matrix = DEFAULT_PERMISSIONS;

  for (const r of PAGE_ROUTE_MODULES) {
    if (hasAccess(matrix, role, r.module)) {
      return NextResponse.redirect(new URL(r.prefix, req.url));
    }
  }

  // Fallback si paramètres accessible
  if (
    hasAccess(matrix, role, "company_settings") ||
    hasAccess(matrix, role, "chart_of_accounts") ||
    hasAccess(matrix, role, "user_management") ||
    hasAccess(matrix, role, "mecef_settings")
  ) {
    return NextResponse.redirect(new URL("/parametres", req.url));
  }

  return NextResponse.redirect(new URL("/access-denied", req.url));
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|txt|xml)).*)",
  ],
};
