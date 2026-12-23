"use client";

import { useState, type ReactNode } from "react";
import { AppHeader } from "./AppHeader";
import { AppSidebar } from "./AppSidebar";
import { PlanLimitModal } from "@/components/features/billing/PlanLimitModal";
import { TrialExpiryBanner } from "@/components/features/billing/TrialExpiryBanner";

export const AppShell = ({ children }: { children: ReactNode }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-h-screen w-full bg-background-secondary font-sans text-ink">
      <AppSidebar open={open} onClose={() => setOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col lg:pl-16 transition-all duration-200">
        <AppHeader onOpenSidebar={() => setOpen(true)} />
        <main className="flex-1 w-full bg-background-secondary px-4 lg:px-space-lg py-space-lg animate-fade-in">
          <TrialExpiryBanner />
          {children}
        </main>
      </div>
      <PlanLimitModal />
    </div>
  );
};
