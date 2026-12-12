import { AdminRole } from "@prisma/client";

export type { AdminRole };

export const ADMIN_PERMISSIONS = [
  "dashboard:read",
  "companies:read",
  "companies:write",
  "companies:suspend",
  "companies:activate",
  "companies:delete",
  "companies:plan_override",
  "companies:trial_extend",
  "companies:mecef_reset",
  "users:read",
  "users:reset_password",
  "users:force_logout",
  "users:deactivate",
  "users:role_change",
  "mecef:read",
  "mecef:retry",
  "logs:read",
  "logs:write",
  "audit:read",
  "subscriptions:read",
  "subscriptions:write",
  "notes:read",
  "notes:write",
  "metrics:read",
  "system:read",
  "system:write",
  "admin_users:manage",
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

export const PERMISSIONS: Record<AdminRole, ReadonlySet<AdminPermission>> = {
  super_admin: new Set<AdminPermission>(ADMIN_PERMISSIONS),

  support: new Set<AdminPermission>([
    "dashboard:read",
    "companies:read",
    "companies:write",
    "companies:suspend",
    "companies:activate",
    "companies:trial_extend",
    "companies:mecef_reset",
    "users:read",
    "users:reset_password",
    "users:force_logout",
    "users:deactivate",
    "mecef:read",
    "mecef:retry",
    "logs:read",
    "logs:write",
    "subscriptions:read",
    "notes:read",
    "notes:write",
    "metrics:read",
  ]),

  billing_ops: new Set<AdminPermission>([
    "dashboard:read",
    "companies:read",
    "companies:plan_override",
    "companies:trial_extend",
    "mecef:read",
    "subscriptions:read",
    "subscriptions:write",
    "notes:read",
    "metrics:read",
  ]),

  auditor: new Set<AdminPermission>([
    "dashboard:read",
    "companies:read",
    "users:read",
    "mecef:read",
    "logs:read",
    "audit:read",
    "subscriptions:read",
    "notes:read",
    "metrics:read",
    "system:read",
  ]),
};

/**
 * Checks whether an admin role has a specific permission.
 */
export function hasPermission(role: AdminRole, permission: AdminPermission): boolean {
  const allowed = PERMISSIONS[role];
  if (!allowed) return false;
  return allowed.has(permission);
}
