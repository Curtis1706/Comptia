export interface AdminPartnerOption {
  id: string;
  name: string;
  slug: string;
  owner_email: string;
  is_active: boolean;
  is_verified: boolean;
  default_monthly_fee_xof: number | null;
  default_annual_fee_xof: number | null;
  default_included_invoices: number | null;
  default_overage_fee_xof: number | null;
}

export interface ApiAccessRequestRow {
  id: string;
  company_id: string;
  use_case: string;
  estimated_monthly_volume: number;
  preferred_billing_mode: "direct" | "partner";
  preferred_frequency: "monthly" | "yearly";
  notes: string | null;
  status: string;
  decision_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
  company: { id: string; name: string; ifu: string; email: string };
  requested_by_user: { id: string; name: string; email: string };
  reviewed_by_admin: { id: string; name: string; email: string } | null;
}

export interface ApiClientSubscriptionRow {
  id: string;
  company_id: string;
  company: {
    id: string;
    name: string;
    ifu: string;
    email: string;
    mecef_verified_at: string | null;
  };
  access_status: "none" | "pending" | "approved" | "rejected" | "revoked";
  billing_status:
    | "not_started"
    | "trialing"
    | "active"
    | "grace"
    | "suspended"
    | "payment_review";
  raw_billing_status: string;
  billing_mode: "direct" | "partner";
  partner_app: { id: string; name: string; slug: string } | null;
  billing_frequency: "monthly" | "yearly";
  monthly_fee_xof: number;
  annual_fee_xof: number;
  included_monthly_invoices: number;
  overage_unit_fee_xof: number;
  sandbox_daily_limit: number;
  sandbox_blocked: boolean;
  trial_ends_at: string | null;
  grace_ends_at: string | null;
  current_period_end: string | null;
  decision_reason: string | null;
  active_live_keys: number;
  active_test_keys: number;
  calls_1h: number;
  errors_24h: number;
  usage: {
    billing_month: string;
    certified_invoices: number;
    included_quota: number;
    overage_invoices: number;
    base_fee_xof: number;
    overage_fee_xof: number;
    total_due_xof: number;
    is_billable: boolean;
  };
}

export interface AdminPaymentProofRow {
  id: string;
  company_id: string;
  company: { id: string; name: string; ifu: string };
  fiscal_profile?: {
    id: string;
    name: string;
    branch_name: string | null;
    ifu: string;
  } | null;
  partner_app: { id: string; name: string } | null;
  submitted_by_user: { id: string; name: string; email: string };
  reviewed_by_admin: { id: string; name: string } | null;
  billing_frequency: "monthly" | "yearly";
  months_covered: number;
  expected_amount_xof: number;
  payment_method: string;
  transaction_ref: string;
  proof_mime_type: string;
  notes: string | null;
  status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface PartnerConsolidatedStatement {
  partner_id: string;
  partner_name: string;
  billing_mode: "partner";
  establishments_count: number;
  certified_invoices: number;
  overage_invoices: number;
  base_fee_xof: number;
  overage_fee_xof: number;
  total_due_xof: number;
  children: ApiClientSubscriptionRow[];
}

export interface DirectEstablishmentStatement {
  id: string;
  company_id: string;
  name: string;
  ifu: string;
  billing_mode: "direct";
  billing_status: string;
  certified_invoices: number;
  included_quota: number;
  overage_invoices: number;
  base_fee_xof: number;
  overage_fee_xof: number;
  total_due_xof: number;
}

export interface AdminPaymentConfigData {
  mobile_number: string | null;
  holder_name: string | null;
  networks: string[];
  bank_details: string | null;
  instructions: string | null;
  is_configured: boolean;
}

export interface AdminFiscalProfileRow {
  id: string;
  owner_company_id: string;
  owner_company: { id: string; name: string; ifu: string };
  profile_type: "establishment" | "branch";
  name: string;
  branch_name: string | null;
  ifu: string;
  mecef_mode: string;
  mecef_nim: string | null;
  mecef_verified_at: string | null;
  mecef_token_source: string;
  billing_status: string;
  raw_billing_status: string;
  billing_frequency: "monthly" | "yearly";
  monthly_fee_xof: number;
  annual_fee_xof: number;
  included_monthly_invoices: number;
  overage_unit_fee_xof: number;
  current_period_end: string | null;
  trial_ends_at: string | null;
  revoked_at: string | null;
  revoked_reason: string | null;
  is_active: boolean;
  keys_count: number;
  pending_proofs_count: number;
  current_month_certified: number;
  total_due_xof: number;
}

export interface AdminApiBillingPayload {
  billing_month: string;
  kpis: {
    pending_requests: number;
    pending_payments: number;
    active_clients: number;
    expected_monthly_revenue_xof: number;
    overage_invoices_month: number;
  };
  requests: ApiAccessRequestRow[];
  clients: ApiClientSubscriptionRow[];
  payments: AdminPaymentProofRow[];
  statements: {
    billing_month: string;
    partner_consolidated: PartnerConsolidatedStatement[];
    direct_establishments: DirectEstablishmentStatement[];
  };
  payment_config: AdminPaymentConfigData;
  partners: AdminPartnerOption[];
  profiles?: AdminFiscalProfileRow[];
}

export function formatXofAdmin(value: number): string {
  return (
    new Intl.NumberFormat("fr-FR")
      .format(Math.round(value))
      .replace(/[\u202F\u00A0\s]/g, " ") + " FCFA"
  );
}
