import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

function loadEnvFallback() {
  if (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL) return;
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main() {
  loadEnvFallback();
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL ou DATABASE_URL_UNPOOLED manquant.");
  }

  const pool = new Pool({
    connectionString,
    ssl: connectionString.includes("sslmode=require")
      ? { rejectUnauthorized: false }
      : undefined,
  });

  const statements: string[] = [
    // 1. Enums
    `DO $$ BEGIN
      CREATE TYPE "ApiProfileType" AS ENUM ('establishment', 'branch');
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$`,
    `DO $$ BEGIN
      CREATE TYPE "ApiMecefTokenSource" AS ENUM ('dedicated', 'copied_from_web', 'inherited_from_parent');
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$`,
    `ALTER TYPE "AdminAuditAction" ADD VALUE IF NOT EXISTS 'API_PROFILE_UPDATED'`,
    `ALTER TYPE "AdminAuditAction" ADD VALUE IF NOT EXISTS 'API_PROFILE_REVOKED'`,
    `ALTER TYPE "AdminAuditAction" ADD VALUE IF NOT EXISTS 'API_PROFILE_REACTIVATED'`,

    // 2. Table ApiFiscalProfile
    `CREATE TABLE IF NOT EXISTS "ApiFiscalProfile" (
      "id" TEXT NOT NULL,
      "owner_company_id" TEXT NOT NULL,
      "parent_profile_id" TEXT,
      "profile_type" "ApiProfileType" NOT NULL DEFAULT 'establishment',
      "name" TEXT NOT NULL,
      "branch_name" TEXT,
      "ifu" TEXT NOT NULL,
      "rccm" TEXT,
      "address" TEXT,
      "city" TEXT,
      "country" TEXT NOT NULL DEFAULT 'Benin',
      "phone" TEXT,
      "email" TEXT,
      "website" TEXT,
      "logo_url" TEXT,
      "tax_regime" "TaxRegime" NOT NULL DEFAULT 'reel',
      "mecef_token_encrypted" TEXT,
      "mecef_token_source" "ApiMecefTokenSource" NOT NULL DEFAULT 'dedicated',
      "mecef_mode" TEXT NOT NULL DEFAULT 'production',
      "mecef_nim" TEXT,
      "mecef_verified_at" TIMESTAMP(3),
      "sync_to_web_accounting" BOOLEAN NOT NULL DEFAULT false,
      "billing_status" "ApiBillingStatus" NOT NULL DEFAULT 'not_started',
      "billing_frequency" "ApiBillingFrequency" NOT NULL DEFAULT 'monthly',
      "monthly_fee_xof" DECIMAL(12,2) NOT NULL DEFAULT 13000,
      "annual_fee_xof" DECIMAL(12,2) NOT NULL DEFAULT 130000,
      "included_monthly_invoices" INTEGER NOT NULL DEFAULT 5000,
      "overage_unit_fee_xof" DECIMAL(12,2) NOT NULL DEFAULT 3,
      "trial_started_at" TIMESTAMP(3),
      "trial_ends_at" TIMESTAMP(3),
      "grace_ends_at" TIMESTAMP(3),
      "current_period_start" TIMESTAMP(3),
      "current_period_end" TIMESTAMP(3),
      "payment_review_since" TIMESTAMP(3),
      "revoked_at" TIMESTAMP(3),
      "revoked_reason" TEXT,
      "is_active" BOOLEAN NOT NULL DEFAULT true,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "ApiFiscalProfile_pkey" PRIMARY KEY ("id")
    )`,
    `CREATE INDEX IF NOT EXISTS "ApiFiscalProfile_owner_company_id_is_active_idx" ON "ApiFiscalProfile"("owner_company_id", "is_active")`,
    `CREATE INDEX IF NOT EXISTS "ApiFiscalProfile_owner_company_id_ifu_idx" ON "ApiFiscalProfile"("owner_company_id", "ifu")`,
    `CREATE INDEX IF NOT EXISTS "ApiFiscalProfile_parent_profile_id_idx" ON "ApiFiscalProfile"("parent_profile_id")`,
    `CREATE INDEX IF NOT EXISTS "ApiFiscalProfile_billing_status_current_period_end_idx" ON "ApiFiscalProfile"("billing_status", "current_period_end")`,
    `CREATE INDEX IF NOT EXISTS "ApiFiscalProfile_revoked_at_idx" ON "ApiFiscalProfile"("revoked_at")`,
    `DO $$ BEGIN
      ALTER TABLE "ApiFiscalProfile" ADD CONSTRAINT "ApiFiscalProfile_owner_company_id_fkey"
        FOREIGN KEY ("owner_company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null; END $$`,
    `DO $$ BEGIN
      ALTER TABLE "ApiFiscalProfile" ADD CONSTRAINT "ApiFiscalProfile_parent_profile_id_fkey"
        FOREIGN KEY ("parent_profile_id") REFERENCES "ApiFiscalProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null; END $$`,

    // 3. Additive columns on ApiKey, Invoice, ApiPaymentProof
    `ALTER TABLE "ApiKey" ADD COLUMN IF NOT EXISTS "fiscal_profile_id" TEXT`,
    `CREATE INDEX IF NOT EXISTS "ApiKey_fiscal_profile_id_idx" ON "ApiKey"("fiscal_profile_id")`,
    `DO $$ BEGIN
      ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_fiscal_profile_id_fkey"
        FOREIGN KEY ("fiscal_profile_id") REFERENCES "ApiFiscalProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null; END $$`,

    `ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "fiscal_profile_id" TEXT`,
    `ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "branch_name" TEXT`,
    `ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "operator_name" TEXT`,
    `ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "mecef_qr_raw" TEXT`,
    `ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "is_web_accounting_synced" BOOLEAN NOT NULL DEFAULT true`,
    `CREATE INDEX IF NOT EXISTS "Invoice_company_id_fiscal_profile_id_idx" ON "Invoice"("company_id", "fiscal_profile_id")`,
    `DO $$ BEGIN
      ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_fiscal_profile_id_fkey"
        FOREIGN KEY ("fiscal_profile_id") REFERENCES "ApiFiscalProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null; END $$`,

    `ALTER TABLE "ApiPaymentProof" ADD COLUMN IF NOT EXISTS "fiscal_profile_id" TEXT`,
    `CREATE INDEX IF NOT EXISTS "ApiPaymentProof_fiscal_profile_id_created_at_idx" ON "ApiPaymentProof"("fiscal_profile_id", "created_at")`,
    `DO $$ BEGIN
      ALTER TABLE "ApiPaymentProof" ADD CONSTRAINT "ApiPaymentProof_fiscal_profile_id_fkey"
        FOREIGN KEY ("fiscal_profile_id") REFERENCES "ApiFiscalProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null; END $$`,

    // 4. Table ApiInvoicePublicLink
    `CREATE TABLE IF NOT EXISTS "ApiInvoicePublicLink" (
      "id" TEXT NOT NULL,
      "invoice_id" TEXT NOT NULL,
      "company_id" TEXT NOT NULL,
      "fiscal_profile_id" TEXT,
      "token_hash" TEXT NOT NULL,
      "default_format" TEXT NOT NULL DEFAULT 'ticket',
      "expires_at" TIMESTAMP(3) NOT NULL,
      "revoked_at" TIMESTAMP(3),
      "view_count" INTEGER NOT NULL DEFAULT 0,
      "last_viewed_at" TIMESTAMP(3),
      "created_by_api_key_id" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "ApiInvoicePublicLink_pkey" PRIMARY KEY ("id")
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ApiInvoicePublicLink_token_hash_key" ON "ApiInvoicePublicLink"("token_hash")`,
    `CREATE INDEX IF NOT EXISTS "ApiInvoicePublicLink_invoice_id_idx" ON "ApiInvoicePublicLink"("invoice_id")`,
    `CREATE INDEX IF NOT EXISTS "ApiInvoicePublicLink_company_id_idx" ON "ApiInvoicePublicLink"("company_id")`,
    `CREATE INDEX IF NOT EXISTS "ApiInvoicePublicLink_expires_at_idx" ON "ApiInvoicePublicLink"("expires_at")`,
    `DO $$ BEGIN
      ALTER TABLE "ApiInvoicePublicLink" ADD CONSTRAINT "ApiInvoicePublicLink_invoice_id_fkey"
        FOREIGN KEY ("invoice_id") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null; END $$`,
    `DO $$ BEGIN
      ALTER TABLE "ApiInvoicePublicLink" ADD CONSTRAINT "ApiInvoicePublicLink_company_id_fkey"
        FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null; END $$`,
    `DO $$ BEGIN
      ALTER TABLE "ApiInvoicePublicLink" ADD CONSTRAINT "ApiInvoicePublicLink_fiscal_profile_id_fkey"
        FOREIGN KEY ("fiscal_profile_id") REFERENCES "ApiFiscalProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null; END $$`,

    // 5. Table ApiProfileMonthlyUsage
    `CREATE TABLE IF NOT EXISTS "ApiProfileMonthlyUsage" (
      "id" TEXT NOT NULL,
      "fiscal_profile_id" TEXT NOT NULL,
      "owner_company_id" TEXT NOT NULL,
      "billing_month" TEXT NOT NULL,
      "certified_invoices" INTEGER NOT NULL DEFAULT 0,
      "included_quota" INTEGER NOT NULL DEFAULT 5000,
      "overage_invoices" INTEGER NOT NULL DEFAULT 0,
      "base_fee_xof" DECIMAL(12,2) NOT NULL DEFAULT 0,
      "overage_fee_xof" DECIMAL(12,2) NOT NULL DEFAULT 0,
      "total_due_xof" DECIMAL(12,2) NOT NULL DEFAULT 0,
      "recomputed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "ApiProfileMonthlyUsage_pkey" PRIMARY KEY ("id")
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ApiProfileMonthlyUsage_fiscal_profile_id_billing_month_key" ON "ApiProfileMonthlyUsage"("fiscal_profile_id", "billing_month")`,
    `CREATE INDEX IF NOT EXISTS "ApiProfileMonthlyUsage_owner_company_id_billing_month_idx" ON "ApiProfileMonthlyUsage"("owner_company_id", "billing_month")`,
    `DO $$ BEGIN
      ALTER TABLE "ApiProfileMonthlyUsage" ADD CONSTRAINT "ApiProfileMonthlyUsage_fiscal_profile_id_fkey"
        FOREIGN KEY ("fiscal_profile_id") REFERENCES "ApiFiscalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null; END $$`,
    `DO $$ BEGIN
      ALTER TABLE "ApiProfileMonthlyUsage" ADD CONSTRAINT "ApiProfileMonthlyUsage_owner_company_id_fkey"
        FOREIGN KEY ("owner_company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null; END $$`,
  ];

  console.log(`Executing ${statements.length} additive DDL statements for 004...`);
  for (let i = 0; i < statements.length; i++) {
    await pool.query(statements[i]);
  }
  await pool.end();
  console.log("004_MULTIENTITY_DDL_OK");
}

main().catch((err) => {
  console.error("004_MULTIENTITY_DDL_FAILED:", err);
  process.exit(1);
});
