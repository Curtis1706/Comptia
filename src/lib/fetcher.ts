export interface PlanLimitEventPayload {
  code: "PLAN_LIMIT_REACHED" | "PLAN_MODULE_LOCKED";
  error: string;
  plan_limit: {
    metric: string;
    module?: string;
    current_plan: string;
    used: number;
    limit: number | null;
    trial_eligible: boolean;
    upgrade_url: string;
    reset_at?: string;
  };
}

export function dispatchPlanLimitIfApplicable(payload: unknown): boolean {
  if (typeof window === "undefined" || !payload || typeof payload !== "object") {
    return false;
  }
  const obj = payload as Record<string, unknown>;
  if (
    (obj.code === "PLAN_LIMIT_REACHED" || obj.code === "PLAN_MODULE_LOCKED") &&
    obj.plan_limit &&
    typeof obj.plan_limit === "object"
  ) {
    window.dispatchEvent(
      new CustomEvent<PlanLimitEventPayload>("ceilow:plan-limit", {
        detail: {
          code: obj.code,
          error: typeof obj.error === "string" ? obj.error : "Limite de votre forfait atteinte.",
          plan_limit: obj.plan_limit as PlanLimitEventPayload["plan_limit"],
        },
      })
    );
    return true;
  }
  return false;
}

/**
 * GET fetcher for use with react-query's useQuery.
 * Returns response.data directly from the standard ApiResponse envelope.
 */
export const fetcher = async <T = any>(url: string): Promise<T> => {
  const res = await fetch(url, { credentials: "include" });
  const json = await res.json().catch(() => ({ success: false, error: "Réponse invalide" }));

  if (res.status === 401 || (res.status === 403 && json.error?.toLowerCase().includes("suspendu"))) {
    if (typeof window !== "undefined") {
      const isSuspended = json.error && json.error.toLowerCase().includes("suspendu");
      window.location.href = isSuspended ? "/compte-suspendu" : "/login";
    }
    throw new Error(json.error || "Non authentifié ou compte suspendu");
  }

  if (!res.ok || !json.success) {
    dispatchPlanLimitIfApplicable(json);
    throw new Error(json.error || `Erreur HTTP ${res.status}`);
  }

  return json.data as T;
};

/**
 * Generic mutation helper — returns the full ApiResponse envelope
 * so callers can check success/error themselves.
 */
export const mutate = async <T = any>(
  url: string,
  options: RequestInit
): Promise<{
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  code?: string;
  plan_limit?: PlanLimitEventPayload["plan_limit"];
}> => {
  const isFormData = options.body instanceof FormData;

  const res = await fetch(url, {
    credentials: "include",
    headers: {
      ...(!isFormData ? { "Content-Type": "application/json" } : {}),
    },
    ...options,
  });

  const json = await res.json().catch(() => ({ success: false, error: "Réponse invalide" }));
  if (!res.ok || !json.success) {
    dispatchPlanLimitIfApplicable(json);
  }
  return json;
};
