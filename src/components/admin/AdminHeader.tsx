"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, User, Loader2 } from "lucide-react";
import { AdminRole } from "@/lib/admin/permissions";

interface AdminHeaderProps {
  adminName: string;
  adminEmail: string;
  adminRole: AdminRole;
}

export function AdminHeader({
  adminName,
  adminEmail,
  adminRole,
}: AdminHeaderProps) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await fetch("/api/admin/auth/logout", {
        method: "POST",
      });
      router.push("/admin/login");
      router.refresh();
    } catch {
      router.push("/admin/login");
    } finally {
      setIsLoggingOut(false);
    }
  };

  const roleLabels: Record<AdminRole, string> = {
    super_admin: "Super Admin",
    support: "Support Opérations",
    billing_ops: "Facturation & Plans",
    auditor: "Auditeur",
  };

  return (
    <header className="h-16 px-6 bg-background border-b border-border flex items-center justify-between shrink-0">
      <div className="flex items-center gap-3">
        <h1 className="text-sm font-semibold text-ink">
          Console d&apos;Administration Centrale
        </h1>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-3 text-right">
          <div className="hidden sm:block">
            <p className="text-xs font-semibold text-ink leading-tight">
              {adminName}
            </p>
            <p className="text-[11px] text-muted leading-tight">{adminEmail}</p>
          </div>
          <span className="text-[10px] font-mono uppercase font-semibold px-2 py-0.5 rounded bg-background-secondary border border-border text-ink">
            {roleLabels[adminRole] ?? adminRole}
          </span>
          <div className="w-8 h-8 rounded-full bg-primary/25 text-ink border border-primary/50 dark:text-primary flex items-center justify-center font-semibold text-xs">
            {adminName.slice(0, 2).toUpperCase() || <User className="w-4 h-4" />}
          </div>
        </div>

        <div className="h-6 w-px bg-border" aria-hidden="true" />

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink hover:text-destructive-deep dark:text-muted dark:hover:text-error rounded-lg border border-border hover:border-destructive/40 transition-colors"
          title="Fermer la session administrateur"
        >
          {isLoggingOut ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <LogOut className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">Déconnexion</span>
        </button>
      </div>
    </header>
  );
}
