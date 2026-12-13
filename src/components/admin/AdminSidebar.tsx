"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
import {
  LayoutDashboard,
  Building2,
  Users,
  FileText,
  Activity,
  Receipt,
  CreditCard,
  LifeBuoy,
  BarChart3,
  Settings,
  Shield,
  Webhook,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AdminRole, AdminPermission, hasPermission } from "@/lib/admin/permissions";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: AdminPermission;
  isImplemented: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/admin",
    icon: LayoutDashboard,
    permission: "dashboard:read",
    isImplemented: true,
  },
  {
    label: "Entreprises",
    href: "/admin/companies",
    icon: Building2,
    permission: "companies:read",
    isImplemented: true,
  },
  {
    label: "Utilisateurs",
    href: "/admin/users",
    icon: Users,
    permission: "users:read",
    isImplemented: true,
  },
  {
    label: "Logs Applicatifs",
    href: "/admin/logs/app",
    icon: FileText,
    permission: "logs:read",
    isImplemented: true,
  },
  {
    label: "Erreurs",
    href: "/admin/errors",
    icon: Shield,
    permission: "logs:read",
    isImplemented: true,
  },
  {
    label: "Journal e-MECeF",
    href: "/admin/mecef/logs",
    icon: Receipt,
    permission: "mecef:read",
    isImplemented: true,
  },
  {
    label: "Audit Admin",
    href: "/admin/audit",
    icon: Shield,
    permission: "audit:read",
    isImplemented: true,
  },
  {
    label: "Performances",
    href: "/admin/performance",
    icon: Activity,
    permission: "metrics:read",
    isImplemented: true,
  },
  {
    label: "Régulation MECeF",
    href: "/admin/mecef",
    icon: Receipt,
    permission: "mecef:read",
    isImplemented: true,
  },
  {
    label: "Abonnements",
    href: "/admin/subscriptions",
    icon: CreditCard,
    permission: "subscriptions:read",
    isImplemented: true,
  },
  {
    label: "Support & Notes",
    href: "/admin/support",
    icon: LifeBuoy,
    permission: "notes:read",
    isImplemented: true,
  },
  {
    label: "Métriques Produit",
    href: "/admin/metrics",
    icon: BarChart3,
    permission: "metrics:read",
    isImplemented: true,
  },
  {
    label: "API & Partenaires",
    href: "/admin/api",
    icon: Webhook,
    permission: "system:read",
    isImplemented: true,
  },
  {
    label: "Configuration",
    href: "/admin/system",
    icon: Settings,
    permission: "system:read",
    isImplemented: true,
  },
];

interface AdminSidebarProps {
  role: AdminRole;
}

export function AdminSidebar({ role }: AdminSidebarProps) {
  const pathname = usePathname();
  const [apiAttentionCount, setApiAttentionCount] = useState(0);

  useEffect(() => {
    if (!hasPermission(role, "system:read")) return;
    let active = true;
    fetch("/api/admin/api-billing?tab=summary", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json?.success) return;
        setApiAttentionCount(Number(json.data?.total_attention || 0));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [role, pathname]);

  return (
    <aside className="w-64 bg-background-secondary border-r border-border flex flex-col shrink-0 min-h-screen">
      {/* Brand logo & portal badge */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-border">
        <Link href="/admin" className="flex items-center gap-2">
          <Image
            src="/logo/ceilow_web_sombre.svg"
            alt="Ceilow"
            width={110}
            height={26}
            className="h-6 w-auto dark:hidden"
            priority
          />
          <Image
            src="/logo/ceilow_web_jaune.svg"
            alt="Ceilow"
            width={110}
            height={26}
            className="h-6 w-auto hidden dark:block"
            priority
          />
        </Link>
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded bg-primary/25 text-ink border border-primary/50 dark:text-primary">
          <Shield className="w-3 h-3" />
          Admin
        </span>
      </div>

      {/* Navigation list */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <div className="px-3 pb-2 text-[11px] font-semibold text-muted uppercase tracking-wider">
          Plan de Contrôle
        </div>

        {NAV_ITEMS.map((item) => {
          const isAllowed = hasPermission(role, item.permission);
          if (!isAllowed) return null;

          const isActive =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname.startsWith(item.href);

          const Icon = item.icon;

          if (!item.isImplemented) {
            return (
              <div
                key={item.label}
                className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-muted/60 bg-transparent cursor-not-allowed select-none"
                title="Bientôt disponible (Jalons 2-4)"
              >
                <div className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 text-muted/50" />
                  <span>{item.label}</span>
                </div>
                <span className="text-[10px] uppercase font-semibold text-muted/50 border border-border/50 px-1.5 py-0.5 rounded">
                  Bientôt
                </span>
              </div>
            );
          }

          return (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors",
                isActive
                  ? "bg-primary/20 text-ink font-semibold dark:text-primary"
                  : "text-muted hover:text-ink hover:bg-background"
              )}
            >
              <Icon className={cn("w-4 h-4", isActive ? "text-ink dark:text-primary" : "text-muted")} />
              <span className="flex-1">{item.label}</span>
              {item.href === "/admin/api" && apiAttentionCount > 0 && (
                <span
                  title={`${apiAttentionCount} demande(s) ou preuve(s) API en attente`}
                  className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-[10px] font-bold text-ink tabular-nums"
                >
                  {apiAttentionCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer environment indicator */}
      <div className="p-3 border-t border-border text-[11px] text-muted space-y-1">
        <div className="flex items-center justify-between">
          <span>Environnement</span>
          <span className="font-mono text-ink font-semibold">
            {process.env.NODE_ENV === "production" ? "Production" : "Développement"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Auth & 2FA</span>
          <span className="text-success-deep font-semibold dark:text-success">Actif (RFC 6238)</span>
        </div>
      </div>
    </aside>
  );
}
