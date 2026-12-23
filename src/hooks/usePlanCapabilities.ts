"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetcher } from "@/lib/fetcher";
import type { PlanGatedModule, QuotaMetric } from "@/constants/subscription-plans";

export interface PlanCapabilitiesData {
  effective_plan: "gratuit" | "pro" | "entreprise" | "cabinet";
  plan_label: string;
  status: string;
  billing_frequency: "monthly" | "yearly";
  current_period_end: string;
  trial_ends_at: string | null;
  trial_days_remaining: number | null;
  trial_eligible: boolean;
  can_manage_billing: boolean;
  limits: {
    max_invoices_per_month: number | null;
    max_users: number | null;
    max_employees: number | null;
    max_ocr_per_month: number | null;
  };
  usage: {
    certified_invoices_this_month: number;
    collaborators: number;
    active_employees: number;
    ocr_scans_this_month: number;
    documents: number;
    storage_bytes: number;
  };
  modules: Record<
    PlanGatedModule | "invoicing",
    {
      access: "full" | "read_only" | "locked";
      has_history?: boolean;
    }
  >;
  month_window: {
    start_utc: string;
    reset_utc: string;
  };
}

export const BILLING_CAPABILITIES_QUERY_KEY = ["billing-capabilities"] as const;

export function usePlanCapabilities() {
  const queryClient = useQueryClient();

  const query = useQuery<PlanCapabilitiesData>({
    queryKey: BILLING_CAPABILITIES_QUERY_KEY,
    queryFn: () => fetcher<PlanCapabilitiesData>("/api/settings/billing/capabilities"),
    staleTime: 30_000,
    retry: 1,
  });

  const data = query.data;
  const effectivePlan = data?.effective_plan ?? "pro";

  const getModuleAccess = useCallback(
    (module: PlanGatedModule | "invoicing"): "full" | "read_only" | "locked" => {
      if (!data) return "full";
      return data.modules?.[module]?.access ?? "full";
    },
    [data]
  );

  const canWriteModule = useCallback(
    (module: PlanGatedModule | "invoicing"): boolean => {
      return getModuleAccess(module) === "full";
    },
    [getModuleAccess]
  );

  const isReadOnlyModule = useCallback(
    (module: PlanGatedModule): boolean => {
      return getModuleAccess(module) === "read_only";
    },
    [getModuleAccess]
  );

  const isLockedModule = useCallback(
    (module: PlanGatedModule): boolean => {
      return getModuleAccess(module) === "locked";
    },
    [getModuleAccess]
  );

  const isQuotaReached = useCallback(
    (metric: QuotaMetric): boolean => {
      if (!data) return false;
      if (metric === "certified_invoices_per_month") {
        const l = data.limits.max_invoices_per_month;
        return l !== null && data.usage.certified_invoices_this_month >= l;
      }
      if (metric === "active_users") {
        const l = data.limits.max_users;
        return l !== null && data.usage.collaborators >= l;
      }
      if (metric === "active_employees") {
        const l = data.limits.max_employees;
        return l !== null && data.usage.active_employees >= l;
      }
      if (metric === "ocr_scans_per_month") {
        const l = data.limits.max_ocr_per_month;
        return l !== null && data.usage.ocr_scans_this_month >= l;
      }
      return false;
    },
    [data]
  );

  const refreshCapabilities = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: BILLING_CAPABILITIES_QUERY_KEY });
    await queryClient.invalidateQueries({ queryKey: ["settings-billing"] });
  }, [queryClient]);

  return {
    capabilities: data ?? null,
    isLoading: query.isLoading,
    effectivePlan,
    status: data?.status ?? "active",
    trialDaysRemaining: data?.trial_days_remaining ?? null,
    trialEligible: data?.trial_eligible ?? false,
    canManageBilling: data?.can_manage_billing ?? false,
    getModuleAccess,
    canWriteModule,
    isReadOnlyModule,
    isLockedModule,
    isQuotaReached,
    refreshCapabilities,
  };
}
