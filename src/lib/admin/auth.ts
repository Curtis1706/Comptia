import { SignJWT, jwtVerify, JWTPayload } from "jose";
import { AdminRole } from "@prisma/client";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export interface AdminTokenPayload extends JWTPayload {
  adminId: string;
  email: string;
  name: string;
  role: AdminRole;
  sessionVersion: number;
  twoFactorVerified: boolean;
}

export interface Pre2faTokenPayload extends JWTPayload {
  adminId: string;
  email: string;
  type: "pre2fa";
}

const DEFAULT_SESSION_MAX_AGE_SECONDS = 8 * 60 * 60; // 8 heures
const PRE2FA_MAX_AGE_SECONDS = 5 * 60; // 5 minutes

export function getAdminSecret(): Uint8Array {
  const secret = process.env.ADMIN_AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("ADMIN_AUTH_SECRET est obligatoire en environnement de production.");
    }
    return new TextEncoder().encode("ceilow_dev_admin_auth_secret_must_be_32_chars_min!");
  }
  return new TextEncoder().encode(secret);
}

export function getAdminCookieName(): string {
  return process.env.NODE_ENV === "production"
    ? "__Secure-authjs.admin-session-token"
    : "authjs.admin-session-token";
}

export function getPre2faCookieName(): string {
  return process.env.NODE_ENV === "production"
    ? "__Secure-admin-pre2fa"
    : "admin-pre2fa";
}

/**
 * Signs a full admin session JWT (8 hours validity)
 */
export async function signAdminToken(
  payload: Omit<AdminTokenPayload, "iat" | "exp">
): Promise<string> {
  const secret = getAdminSecret();
  const maxAge = Number(process.env.ADMIN_SESSION_MAX_AGE_SECONDS) || DEFAULT_SESSION_MAX_AGE_SECONDS;

  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(secret);
}

/**
 * Verifies and decodes an admin session JWT
 */
export async function verifyAdminToken(
  token: string
): Promise<AdminTokenPayload | null> {
  try {
    const secret = getAdminSecret();
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });

    if (
      !payload.adminId ||
      !payload.role ||
      payload.twoFactorVerified !== true
    ) {
      return null;
    }

    return payload as AdminTokenPayload;
  } catch {
    return null;
  }
}

/**
 * Signs a short-lived (5 min) pre-2FA intermediate token
 */
export async function signPre2faToken(
  payload: Omit<Pre2faTokenPayload, "iat" | "exp" | "type">
): Promise<string> {
  const secret = getAdminSecret();
  return new SignJWT({ ...payload, type: "pre2fa" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${PRE2FA_MAX_AGE_SECONDS}s`)
    .sign(secret);
}

/**
 * Verifies a pre-2FA token
 */
export async function verifyPre2faToken(
  token: string
): Promise<Pre2faTokenPayload | null> {
  try {
    const secret = getAdminSecret();
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });

    if (payload.type !== "pre2fa" || !payload.adminId) {
      return null;
    }

    return payload as Pre2faTokenPayload;
  } catch {
    return null;
  }
}

/**
 * Helper to set the admin session cookie on an outgoing NextResponse
 */
export function setAdminSessionCookie(response: NextResponse, token: string): void {
  const isProd = process.env.NODE_ENV === "production";
  const maxAge = Number(process.env.ADMIN_SESSION_MAX_AGE_SECONDS) || DEFAULT_SESSION_MAX_AGE_SECONDS;

  response.cookies.set(getAdminCookieName(), token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "strict",
    path: "/",
    maxAge,
  });
}

/**
 * Helper to set the temporary pre-2FA cookie on an outgoing NextResponse
 */
export function setPre2faCookie(response: NextResponse, token: string): void {
  const isProd = process.env.NODE_ENV === "production";

  response.cookies.set(getPre2faCookieName(), token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "strict",
    path: "/",
    maxAge: PRE2FA_MAX_AGE_SECONDS,
  });
}

/**
 * Clears the admin session cookie
 */
export function clearAdminSessionCookie(response: NextResponse): void {
  const isProd = process.env.NODE_ENV === "production";
  response.cookies.set(getAdminCookieName(), "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Clears the temporary pre-2FA cookie
 */
export function clearPre2faCookie(response: NextResponse): void {
  const isProd = process.env.NODE_ENV === "production";
  response.cookies.set(getPre2faCookieName(), "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Retrieves the current admin token from cookies in a Server Component or Route Handler
 */
export async function getAdminSessionFromCookies(): Promise<AdminTokenPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(getAdminCookieName())?.value;
    if (!token) return null;
    return verifyAdminToken(token);
  } catch {
    return null;
  }
}
