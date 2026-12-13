import { AdminAuditAction } from "@prisma/client";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { AdminHttpError } from "@/lib/admin/guard";
import { runAdminMutation } from "@/lib/admin/audit";
import {
  addDays,
  addMonths,
  computeEffectiveBillingState,
  computeProfileBillingState,
  getOrCreateApiSubscription,
  getPaymentInstructions,
} from "@/lib/services/api-access.service";
import {
  computeMonthlyCharges,
  countCertifiedApiInvoicesForMonth,
  getBeninBillingMonth,
} from "@/lib/services/api-usage.service";
import {
  sendApiAccessDecisionEmail,
  sendApiPaymentDecisionEmail,
} from "@/lib/email";
import type {
  AdminApiPaymentConfigInput,
  AdminApiPaymentDecisionInput,
  AdminApiRequestDecisionInput,
  AdminApiSubscriptionPatchInput,
} from "@/lib/validators/api-access";
import type { z } from "zod";
import type { AdminApiProfileActionSchema } from "@/lib/validators/api-profiles";

async function getCompanyNotifyEmail(companyId: string): Promise<{
  email: string | null;
  companyName: string;
}> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      name: true,
      email: true,
      users: {
        where: { is_active: true, role: { in: ["owner", "admin"] } },
        orderBy: { created_at: "asc" },
        take: 1,
        select: { email: true },
      },
    },
  });
  return {
    email: company?.users[0]?.email || company?.email || null,
    companyName: company?.name || "Entreprise",
  };
}

export class ApiBillingService {
  static async decideAccessRequest(params: {
    adminId: string;
    req: NextRequest;
    requestId: string;
    decision: AdminApiRequestDecisionInput;
  }) {
    const existing = await prisma.apiAccessRequest.findUnique({
      where: { id: params.requestId },
      include: { company: { select: { id: true, name: true, email: true } } },
    });
    if (!existing) {
      throw new AdminHttpError(404, "Demande d'acces API introuvable.");
    }
    if (existing.status !== "pending") {
      throw new AdminHttpError(409, "Cette demande a deja ete traitee.");
    }

    const now = new Date();
    const isApprove = params.decision.action === "approve";

    const updated = await runAdminMutation({
      adminId: params.adminId,
      action: isApprove
        ? AdminAuditAction.API_ACCESS_APPROVE
        : AdminAuditAction.API_ACCESS_REJECT,
      targetType: "ApiAccessRequest",
      targetId: existing.id,
      reason: params.decision.reason,
      req: params.req,
      mutation: async (tx) => {
        const sub = await getOrCreateApiSubscription(existing.company_id, tx);
        const prevState = {
          request_status: existing.status,
          access_status: sub.access_status,
          billing_mode: sub.billing_mode,
          monthly_fee_xof: Number(sub.monthly_fee_xof),
          annual_fee_xof: Number(sub.annual_fee_xof),
          included_monthly_invoices: sub.included_monthly_invoices,
        };

        const reqUpdated = await tx.apiAccessRequest.update({
          where: { id: existing.id },
          data: {
            status: isApprove ? "approved" : "rejected",
            reviewed_by_admin_id: params.adminId,
            reviewed_at: now,
            decision_reason: params.decision.reason,
          },
        });

        let subUpdated;
        if (isApprove && params.decision.action === "approve") {
          const d = params.decision;
          if (d.billing_mode === "partner" && d.partner_app_id) {
            const partnerExists = await tx.partnerApp.findUnique({
              where: { id: d.partner_app_id },
              select: { id: true },
            });
            if (!partnerExists) {
              throw new AdminHttpError(404, "Application partenaire selectionnee introuvable.");
            }
          }

          subUpdated = await tx.apiAccessSubscription.update({
            where: { id: sub.id },
            data: {
              access_status: "approved",
              billing_mode: d.billing_mode,
              partner_app_id: d.billing_mode === "partner" ? d.partner_app_id ?? null : null,
              billing_frequency: d.billing_frequency,
              monthly_fee_xof: d.monthly_fee_xof,
              annual_fee_xof: d.annual_fee_xof,
              included_monthly_invoices: d.included_monthly_invoices,
              overage_unit_fee_xof: d.overage_unit_fee_xof,
              sandbox_daily_limit: d.sandbox_daily_limit,
              production_enabled_at: sub.production_enabled_at ?? now,
              decision_reason: null,
            },
          });
        } else {
          subUpdated = await tx.apiAccessSubscription.update({
            where: { id: sub.id },
            data: {
              access_status: "rejected",
              decision_reason: params.decision.reason,
            },
          });
        }

        return {
          result: { request: reqUpdated, subscription: subUpdated },
          targetId: existing.id,
          previousState: prevState,
          newState: {
            request_status: reqUpdated.status,
            access_status: subUpdated.access_status,
            billing_mode: subUpdated.billing_mode,
            monthly_fee_xof: Number(subUpdated.monthly_fee_xof),
            annual_fee_xof: Number(subUpdated.annual_fee_xof),
            included_monthly_invoices: subUpdated.included_monthly_invoices,
          },
        };
      },
    });

    const recipient = await getCompanyNotifyEmail(existing.company_id);
    if (recipient.email) {
      void sendApiAccessDecisionEmail({
        to: recipient.email,
        companyName: recipient.companyName,
        decision: isApprove ? "approved" : "rejected",
        reason: params.decision.reason,
        monthlyFeeXof: Number(updated.subscription.monthly_fee_xof),
        annualFeeXof: Number(updated.subscription.annual_fee_xof),
        includedInvoices: updated.subscription.included_monthly_invoices,
        overageFeeXof: Number(updated.subscription.overage_unit_fee_xof),
      }).catch(() => {});
    }

    return updated;
  }

  static async updateSubscription(params: {
    adminId: string;
    req: NextRequest;
    companyId: string;
    payload: AdminApiSubscriptionPatchInput;
  }) {
    const company = await prisma.company.findUnique({
      where: { id: params.companyId },
      select: { id: true, name: true, is_sandbox_tenant: true },
    });
    if (!company || company.is_sandbox_tenant) {
      throw new AdminHttpError(404, "Entreprise introuvable.");
    }

    const currentSub = await getOrCreateApiSubscription(company.id);
    const now = new Date();
    const { action } = params.payload;

    const actionMap: Record<AdminApiSubscriptionPatchInput["action"], AdminAuditAction> = {
      configure: AdminAuditAction.API_PLAN_CONFIGURE,
      revoke_production: AdminAuditAction.API_ACCESS_REVOKE,
      reinstate_production: AdminAuditAction.API_ACCESS_APPROVE,
      block_sandbox: AdminAuditAction.API_SANDBOX_TOGGLE,
      unblock_sandbox: AdminAuditAction.API_SANDBOX_TOGGLE,
      extend_trial: AdminAuditAction.API_PLAN_CONFIGURE,
      waive_payment: AdminAuditAction.API_PLAN_CONFIGURE,
    };

    const updated = await runAdminMutation({
      adminId: params.adminId,
      action: actionMap[action],
      targetType: "ApiAccessSubscription",
      targetId: currentSub.id,
      reason: params.payload.reason,
      req: params.req,
      mutation: async (tx) => {
        const previousState = {
          access_status: currentSub.access_status,
          billing_status: currentSub.billing_status,
          billing_mode: currentSub.billing_mode,
          monthly_fee_xof: Number(currentSub.monthly_fee_xof),
          annual_fee_xof: Number(currentSub.annual_fee_xof),
          included_monthly_invoices: currentSub.included_monthly_invoices,
          overage_unit_fee_xof: Number(currentSub.overage_unit_fee_xof),
          sandbox_daily_limit: currentSub.sandbox_daily_limit,
          sandbox_blocked_at: currentSub.sandbox_blocked_at,
        };

        const data: Record<string, unknown> = {};
        if (params.payload.billing_mode !== undefined) {
          data.billing_mode = params.payload.billing_mode;
          if (params.payload.billing_mode === "direct") {
            data.partner_app_id = null;
          }
        }
        if (params.payload.partner_app_id !== undefined) {
          data.partner_app_id = params.payload.partner_app_id;
        }
        if (params.payload.billing_frequency !== undefined) {
          data.billing_frequency = params.payload.billing_frequency;
        }
        if (params.payload.monthly_fee_xof !== undefined) {
          data.monthly_fee_xof = params.payload.monthly_fee_xof;
        }
        if (params.payload.annual_fee_xof !== undefined) {
          data.annual_fee_xof = params.payload.annual_fee_xof;
        }
        if (params.payload.included_monthly_invoices !== undefined) {
          data.included_monthly_invoices = params.payload.included_monthly_invoices;
        }
        if (params.payload.overage_unit_fee_xof !== undefined) {
          data.overage_unit_fee_xof = params.payload.overage_unit_fee_xof;
        }
        if (params.payload.sandbox_daily_limit !== undefined) {
          data.sandbox_daily_limit = params.payload.sandbox_daily_limit;
        }

        let revokedKeysCount = 0;

        if (action === "revoke_production") {
          data.access_status = "revoked";
          data.decision_reason = params.payload.reason;

          const revokedKeys = await tx.apiKey.updateMany({
            where: {
              company_id: company.id,
              environment: "live",
              revoked_at: null,
            },
            data: { revoked_at: now },
          });
          revokedKeysCount = revokedKeys.count;

          await tx.partnerAccessToken.updateMany({
            where: {
              company_id: company.id,
              environment: "live",
              revoked_at: null,
            },
            data: { revoked_at: now },
          });
        } else if (action === "reinstate_production") {
          data.access_status = "approved";
          data.production_enabled_at = currentSub.production_enabled_at ?? now;
          data.decision_reason = null;
        } else if (action === "block_sandbox") {
          data.sandbox_blocked_at = now;
        } else if (action === "unblock_sandbox") {
          data.sandbox_blocked_at = null;
        } else if (action === "extend_trial") {
          const days = params.payload.extend_days ?? 7;
          const base =
            currentSub.trial_ends_at && currentSub.trial_ends_at > now
              ? currentSub.trial_ends_at
              : now;
          data.access_status = "approved";
          data.billing_status = "trialing";
          data.trial_started_at = currentSub.trial_started_at ?? now;
          data.trial_ends_at = addDays(base, days);
          data.grace_ends_at = null;
          data.reminder_stage = null;
        } else if (action === "waive_payment") {
          data.access_status = "approved";
          data.billing_status = "active";
          data.monthly_fee_xof = 0;
          data.annual_fee_xof = 0;
          data.current_period_start = now;
          data.current_period_end = addMonths(now, 12);
          data.grace_ends_at = null;
          data.payment_review_since = null;
          data.reminder_stage = null;
          data.decision_reason = null;
        }

        const res = await tx.apiAccessSubscription.update({
          where: { id: currentSub.id },
          data,
        });

        return {
          result: { subscription: res, revoked_live_keys: revokedKeysCount },
          targetId: currentSub.id,
          previousState,
          newState: {
            action,
            access_status: res.access_status,
            billing_status: res.billing_status,
            monthly_fee_xof: Number(res.monthly_fee_xof),
            annual_fee_xof: Number(res.annual_fee_xof),
            included_monthly_invoices: res.included_monthly_invoices,
            sandbox_daily_limit: res.sandbox_daily_limit,
            sandbox_blocked_at: res.sandbox_blocked_at,
            revoked_live_keys: revokedKeysCount,
          },
        };
      },
    });

    if (action === "revoke_production" || action === "reinstate_production") {
      const recipient = await getCompanyNotifyEmail(company.id);
      if (recipient.email) {
        void sendApiAccessDecisionEmail({
          to: recipient.email,
          companyName: recipient.companyName,
          decision: action === "revoke_production" ? "revoked" : "approved",
          reason: params.payload.reason,
          monthlyFeeXof: Number(updated.subscription.monthly_fee_xof),
          annualFeeXof: Number(updated.subscription.annual_fee_xof),
          includedInvoices: updated.subscription.included_monthly_invoices,
          overageFeeXof: Number(updated.subscription.overage_unit_fee_xof),
        }).catch(() => {});
      }
    }

    return updated;
  }

  static async decidePaymentProof(params: {
    adminId: string;
    req: NextRequest;
    proofId: string;
    decision: AdminApiPaymentDecisionInput;
  }) {
    const proof = await prisma.apiPaymentProof.findUnique({
      where: { id: params.proofId },
      include: {
        subscription: true,
        fiscal_profile: true,
        company: { select: { id: true, name: true } },
      },
    });
    if (!proof) {
      throw new AdminHttpError(404, "Justificatif de paiement introuvable.");
    }
    if (proof.status !== "pending") {
      throw new AdminHttpError(409, "Ce justificatif a deja ete traite.");
    }

    const now = new Date();
    const isApprove = params.decision.action === "approve";

    const updated = await runAdminMutation({
      adminId: params.adminId,
      action: isApprove
        ? AdminAuditAction.API_PAYMENT_APPROVE
        : AdminAuditAction.API_PAYMENT_REJECT,
      targetType: "ApiPaymentProof",
      targetId: proof.id,
      reason: params.decision.reason,
      req: params.req,
      mutation: async (tx) => {
        const sub = proof.subscription;
        const prevState = {
          proof_status: proof.status,
          billing_status: sub.billing_status,
          current_period_end: sub.current_period_end,
          grace_ends_at: sub.grace_ends_at,
        };

        const proofUpd = await tx.apiPaymentProof.update({
          where: { id: proof.id },
          data: {
            status: isApprove ? "approved" : "rejected",
            reviewed_by_admin_id: params.adminId,
            reviewed_at: now,
            rejection_reason: isApprove ? null : params.decision.reason,
          },
        });

        let subUpd = sub;
        let revokedKeysCount = 0;

        if (proof.fiscal_profile_id && proof.fiscal_profile) {
          const prof = proof.fiscal_profile;
          if (isApprove) {
            const baseDate =
              prof.current_period_end && prof.current_period_end > now
                ? prof.current_period_end
                : prof.trial_ends_at && prof.trial_ends_at > now
                ? prof.trial_ends_at
                : now;
            const nextPeriodEnd = addMonths(baseDate, proof.months_covered);

            await tx.apiFiscalProfile.update({
              where: { id: prof.id },
              data: {
                billing_status: "active",
                billing_frequency: proof.billing_frequency,
                current_period_start: prof.current_period_start ?? now,
                current_period_end: nextPeriodEnd,
                grace_ends_at: null,
                payment_review_since: null,
                revoked_at: null,
                revoked_reason: null,
              },
            });
          } else if (prof.billing_status === "payment_review") {
            const revokedKeys = await tx.apiKey.updateMany({
              where: {
                fiscal_profile_id: prof.id,
                environment: "live",
                revoked_at: null,
              },
              data: { revoked_at: now },
            });
            revokedKeysCount = revokedKeys.count;

            await tx.apiFiscalProfile.update({
              where: { id: prof.id },
              data: {
                billing_status: "suspended",
                revoked_at: now,
                revoked_reason: params.decision.reason,
              },
            });
          }
        } else if (isApprove) {
          const baseDate =
            sub.current_period_end && sub.current_period_end > now
              ? sub.current_period_end
              : sub.trial_ends_at && sub.trial_ends_at > now
              ? sub.trial_ends_at
              : now;
          const nextPeriodEnd = addMonths(baseDate, proof.months_covered);

          subUpd = await tx.apiAccessSubscription.update({
            where: { id: sub.id },
            data: {
              access_status: "approved",
              billing_status: "active",
              billing_frequency: proof.billing_frequency,
              current_period_start: sub.current_period_start ?? now,
              current_period_end: nextPeriodEnd,
              grace_ends_at: null,
              payment_review_since: null,
              reminder_stage: null,
            },
          });
        } else if (sub.billing_status === "payment_review") {
          // FR-021 : si un etablissement partenaire hors fenetre d'essai a une preuve refusee,
          // revoquer UNIQUEMENT ses cles live sans toucher aux autres etablissements du partenaire.
          const revokedKeys = await tx.apiKey.updateMany({
            where: {
              company_id: proof.company_id,
              environment: "live",
              revoked_at: null,
            },
            data: { revoked_at: now },
          });
          revokedKeysCount = revokedKeys.count;

          await tx.partnerAccessToken.updateMany({
            where: {
              company_id: proof.company_id,
              environment: "live",
              revoked_at: null,
            },
            data: { revoked_at: now },
          });

          subUpd = await tx.apiAccessSubscription.update({
            where: { id: sub.id },
            data: {
              billing_status: "suspended",
              decision_reason: params.decision.reason,
            },
          });
        }

        return {
          result: {
            proof: proofUpd,
            subscription: subUpd,
            revoked_live_keys: revokedKeysCount,
          },
          targetId: proof.id,
          previousState: prevState,
          newState: {
            proof_status: proofUpd.status,
            billing_status: subUpd.billing_status,
            current_period_end: subUpd.current_period_end,
            revoked_live_keys: revokedKeysCount,
          },
        };
      },
    });

    const recipient = await getCompanyNotifyEmail(proof.company_id);
    if (recipient.email) {
      void sendApiPaymentDecisionEmail({
        to: recipient.email,
        companyName: recipient.companyName,
        decision: isApprove ? "approved" : "rejected",
        reason: params.decision.reason,
        amountXof: Math.round(Number(proof.expected_amount_xof)),
        periodEnd: updated.subscription.current_period_end,
      }).catch(() => {});
    }

    return updated;
  }

  static async updatePaymentConfig(params: {
    adminId: string;
    req: NextRequest;
    input: AdminApiPaymentConfigInput;
  }) {
    const { reason, ...fields } = params.input;

    return runAdminMutation({
      adminId: params.adminId,
      action: AdminAuditAction.API_PAYMENT_CONFIG_UPDATE,
      targetType: "SystemConfig",
      targetId: "singleton",
      reason,
      req: params.req,
      mutation: async (tx) => {
        const previous = await tx.systemConfig.findUnique({
          where: { id: "singleton" },
          select: {
            api_pay_mobile_number: true,
            api_pay_holder_name: true,
            api_pay_mobile_networks: true,
            api_pay_bank_details: true,
            api_pay_instructions: true,
          },
        });

        const res = await tx.systemConfig.upsert({
          where: { id: "singleton" },
          create: {
            id: "singleton",
            api_pay_mobile_number: fields.mobile_number,
            api_pay_holder_name: fields.holder_name,
            api_pay_mobile_networks: fields.networks,
            api_pay_bank_details: fields.bank_details || null,
            api_pay_instructions: fields.instructions || null,
            updated_by_admin_id: params.adminId,
          },
          update: {
            api_pay_mobile_number: fields.mobile_number,
            api_pay_holder_name: fields.holder_name,
            api_pay_mobile_networks: fields.networks,
            api_pay_bank_details: fields.bank_details || null,
            api_pay_instructions: fields.instructions || null,
            updated_by_admin_id: params.adminId,
          },
          select: {
            api_pay_mobile_number: true,
            api_pay_holder_name: true,
            api_pay_mobile_networks: true,
            api_pay_bank_details: true,
            api_pay_instructions: true,
          },
        });

        return {
          result: res,
          targetId: "singleton",
          previousState: previous,
          newState: res,
        };
      },
    });
  }

  static async getCockpitData(params: {
    month?: string | null;
    q?: string | null;
    status?: string | null;
  }) {
    const billingMonth =
      params.month && /^\d{4}-\d{2}$/.test(params.month)
        ? params.month
        : getBeninBillingMonth();
    const q = params.q?.trim() || "";
    const statusFilter = params.status?.trim() || "";
    const now = new Date();
    const last1h = new Date(now.getTime() - 60 * 60 * 1000);

    const [
      pendingRequestsCount,
      pendingPaymentsCount,
      requests,
      subscriptions,
      payments,
      snapshots,
      paymentConfig,
      partners,
      activeLiveKeysByCompany,
      recentCallsByCompany,
      errors24hByCompany,
      fiscalProfiles,
      profileUsages,
    ] = await Promise.all([
      prisma.apiAccessRequest.count({ where: { status: "pending" } }),
      prisma.apiPaymentProof.count({ where: { status: "pending" } }),
      prisma.apiAccessRequest.findMany({
        where: q
          ? {
              OR: [
                { company: { name: { contains: q, mode: "insensitive" } } },
                { company: { ifu: { contains: q } } },
                { requested_by_user: { email: { contains: q, mode: "insensitive" } } },
              ],
            }
          : undefined,
        orderBy: [{ created_at: "desc" }],
        take: 100,
        include: {
          company: { select: { id: true, name: true, ifu: true, email: true } },
          requested_by_user: { select: { id: true, name: true, email: true } },
          reviewed_by_admin: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.apiAccessSubscription.findMany({
        where: {
          company: {
            is_sandbox_tenant: false,
            ...(q
              ? {
                  OR: [
                    { name: { contains: q, mode: "insensitive" } },
                    { ifu: { contains: q } },
                  ],
                }
              : {}),
          },
          ...(statusFilter ? { access_status: statusFilter as any } : {}),
        },
        orderBy: [{ updated_at: "desc" }],
        include: {
          company: {
            select: {
              id: true,
              name: true,
              ifu: true,
              email: true,
              mecef_verified_at: true,
            },
          },
          partner_app: { select: { id: true, name: true, slug: true } },
        },
      }),
      prisma.apiPaymentProof.findMany({
        where: q
          ? {
              OR: [
                { transaction_ref: { contains: q, mode: "insensitive" } },
                { company: { name: { contains: q, mode: "insensitive" } } },
                { company: { ifu: { contains: q } } },
              ],
            }
          : undefined,
        orderBy: [{ created_at: "desc" }],
        take: 100,
        include: {
          company: { select: { id: true, name: true, ifu: true } },
          fiscal_profile: { select: { id: true, name: true, branch_name: true, ifu: true } },
          partner_app: { select: { id: true, name: true } },
          submitted_by_user: { select: { id: true, name: true, email: true } },
          reviewed_by_admin: { select: { id: true, name: true } },
        },
      }),
      prisma.apiMonthlyUsageSnapshot.findMany({
        where: { billing_month: billingMonth },
      }),
      getPaymentInstructions(),
      prisma.partnerApp.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          slug: true,
          owner_email: true,
          is_active: true,
          is_verified: true,
          default_monthly_fee_xof: true,
          default_annual_fee_xof: true,
          default_included_invoices: true,
          default_overage_fee_xof: true,
        },
      }),
      prisma.apiKey.groupBy({
        by: ["company_id", "environment"],
        where: { revoked_at: null },
        _count: { _all: true },
      }),
      prisma.apiCallLog.groupBy({
        by: ["company_id"],
        where: { created_at: { gte: last1h } },
        _count: { _all: true },
      }),
      prisma.apiCallLog.groupBy({
        by: ["company_id"],
        where: {
          created_at: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
          status_code: { gte: 400 },
        },
        _count: { _all: true },
      }),
      prisma.apiFiscalProfile.findMany({
        where: q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { branch_name: { contains: q, mode: "insensitive" } },
                { ifu: { contains: q } },
                { owner_company: { name: { contains: q, mode: "insensitive" } } },
              ],
            }
          : undefined,
        include: {
          owner_company: { select: { id: true, name: true, ifu: true } },
          _count: {
            select: {
              api_keys: { where: { revoked_at: null } },
              payment_proofs: { where: { status: "pending" } },
            },
          },
        },
        orderBy: [{ created_at: "desc" }],
        take: 200,
      }),
      prisma.apiProfileMonthlyUsage.findMany({
        where: { billing_month: billingMonth },
      }),
    ]);

    const profileUsageMap = new Map(
      profileUsages.map((u) => [u.fiscal_profile_id, u])
    );

    const snapshotMap = new Map(snapshots.map((s) => [s.company_id, s]));
    const keysMap = new Map<string, { live: number; test: number }>();
    for (const row of activeLiveKeysByCompany) {
      const entry = keysMap.get(row.company_id) || { live: 0, test: 0 };
      if (row.environment === "live") entry.live = row._count._all;
      else entry.test = row._count._all;
      keysMap.set(row.company_id, entry);
    }
    const calls1hMap = new Map(recentCallsByCompany.map((r) => [r.company_id, r._count._all]));
    const err24hMap = new Map(errors24hByCompany.map((r) => [r.company_id, r._count._all]));

    const clients = await Promise.all(
      subscriptions.map(async (sub) => {
        const effective = computeEffectiveBillingState(sub, now);
        const snap = snapshotMap.get(sub.company_id);
        let certified = snap?.certified_invoices ?? 0;
        if (!snap && sub.access_status === "approved") {
          certified = await countCertifiedApiInvoicesForMonth(sub.company_id, billingMonth);
        }
        const charges = computeMonthlyCharges(sub, certified, now);
        const keysInfo = keysMap.get(sub.company_id) || { live: 0, test: 0 };

        return {
          id: sub.id,
          company_id: sub.company_id,
          company: sub.company,
          access_status: sub.access_status,
          billing_status: effective.effectiveStatus,
          raw_billing_status: sub.billing_status,
          billing_mode: sub.billing_mode,
          partner_app: sub.partner_app,
          billing_frequency: sub.billing_frequency,
          monthly_fee_xof: Math.round(Number(sub.monthly_fee_xof)),
          annual_fee_xof: Math.round(Number(sub.annual_fee_xof)),
          included_monthly_invoices: sub.included_monthly_invoices,
          overage_unit_fee_xof: Math.round(Number(sub.overage_unit_fee_xof)),
          sandbox_daily_limit: sub.sandbox_daily_limit,
          sandbox_blocked: Boolean(sub.sandbox_blocked_at),
          trial_ends_at: sub.trial_ends_at,
          grace_ends_at: effective.graceEndsAt,
          current_period_end: sub.current_period_end,
          decision_reason: sub.decision_reason,
          active_live_keys: keysInfo.live,
          active_test_keys: keysInfo.test,
          calls_1h: calls1hMap.get(sub.company_id) ?? 0,
          errors_24h: err24hMap.get(sub.company_id) ?? 0,
          usage: {
            billing_month: billingMonth,
            certified_invoices: charges.certifiedInvoices,
            included_quota: charges.includedQuota,
            overage_invoices: charges.overageInvoices,
            base_fee_xof: charges.baseFeeXof,
            overage_fee_xof: charges.overageFeeXof,
            total_due_xof: charges.totalDueXof,
            is_billable: charges.isBillable,
          },
        };
      })
    );

    // Releves mensuels : Option A (consolides par partenaire) et Option B (directs),
    // en excluant strictement les comptes Sandbox seul et les comptes en essai gratuit.
    const billableClients = clients.filter((c) => c.usage.is_billable);
    const partnerBuckets = new Map<
      string,
      {
        partner_id: string;
        partner_name: string;
        billing_mode: "partner";
        establishments_count: number;
        certified_invoices: number;
        overage_invoices: number;
        base_fee_xof: number;
        overage_fee_xof: number;
        total_due_xof: number;
        children: typeof billableClients;
      }
    >();

    const directStatements: Array<{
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
    }> = [];

    for (const c of billableClients) {
      if (c.billing_mode === "partner" && c.partner_app) {
        const pid = c.partner_app.id;
        const bucket = partnerBuckets.get(pid) || {
          partner_id: pid,
          partner_name: c.partner_app.name,
          billing_mode: "partner" as const,
          establishments_count: 0,
          certified_invoices: 0,
          overage_invoices: 0,
          base_fee_xof: 0,
          overage_fee_xof: 0,
          total_due_xof: 0,
          children: [],
        };
        bucket.establishments_count += 1;
        bucket.certified_invoices += c.usage.certified_invoices;
        bucket.overage_invoices += c.usage.overage_invoices;
        bucket.base_fee_xof += c.usage.base_fee_xof;
        bucket.overage_fee_xof += c.usage.overage_fee_xof;
        bucket.total_due_xof += c.usage.total_due_xof;
        bucket.children.push(c);
        partnerBuckets.set(pid, bucket);
      } else {
        directStatements.push({
          id: c.id,
          company_id: c.company_id,
          name: c.company.name,
          ifu: c.company.ifu,
          billing_mode: "direct",
          billing_status: c.billing_status,
          certified_invoices: c.usage.certified_invoices,
          included_quota: c.usage.included_quota,
          overage_invoices: c.usage.overage_invoices,
          base_fee_xof: c.usage.base_fee_xof,
          overage_fee_xof: c.usage.overage_fee_xof,
          total_due_xof: c.usage.total_due_xof,
        });
      }
    }

    const partnerStatements = Array.from(partnerBuckets.values());
    const expectedMonthlyRevenueXof = billableClients.reduce(
      (sum, c) => sum + c.usage.total_due_xof,
      0
    );
    const activeClientsCount = clients.filter(
      (c) =>
        c.access_status === "approved" &&
        c.billing_status !== "suspended" &&
        c.billing_status !== "not_started"
    ).length;

    return {
      billing_month: billingMonth,
      kpis: {
        pending_requests: pendingRequestsCount,
        pending_payments: pendingPaymentsCount,
        active_clients: activeClientsCount,
        expected_monthly_revenue_xof: expectedMonthlyRevenueXof,
        overage_invoices_month: billableClients.reduce(
          (sum, c) => sum + c.usage.overage_invoices,
          0
        ),
      },
      requests,
      clients,
      payments: payments.map((p) => ({
        id: p.id,
        company_id: p.company_id,
        company: p.company,
        fiscal_profile: p.fiscal_profile,
        partner_app: p.partner_app,
        submitted_by_user: p.submitted_by_user,
        reviewed_by_admin: p.reviewed_by_admin,
        billing_frequency: p.billing_frequency,
        months_covered: p.months_covered,
        expected_amount_xof: Math.round(Number(p.expected_amount_xof)),
        payment_method: p.payment_method,
        transaction_ref: p.transaction_ref,
        proof_mime_type: p.proof_mime_type,
        notes: p.notes,
        status: p.status,
        rejection_reason: p.rejection_reason,
        reviewed_at: p.reviewed_at,
        created_at: p.created_at,
      })),
      statements: {
        billing_month: billingMonth,
        partner_consolidated: partnerStatements,
        direct_establishments: directStatements,
      },
      payment_config: paymentConfig,
      partners: partners.map((p) => ({
        ...p,
        default_monthly_fee_xof: p.default_monthly_fee_xof
          ? Number(p.default_monthly_fee_xof)
          : null,
        default_annual_fee_xof: p.default_annual_fee_xof
          ? Number(p.default_annual_fee_xof)
          : null,
        default_overage_fee_xof: p.default_overage_fee_xof
          ? Number(p.default_overage_fee_xof)
          : null,
      })),
      profiles: fiscalProfiles.map((prof) => {
        const eff = computeProfileBillingState(prof, now);
        const u = profileUsageMap.get(prof.id);
        return {
          id: prof.id,
          owner_company_id: prof.owner_company_id,
          owner_company: prof.owner_company,
          profile_type: prof.profile_type,
          name: prof.name,
          branch_name: prof.branch_name,
          ifu: prof.ifu,
          mecef_mode: prof.mecef_mode,
          mecef_nim: prof.mecef_nim,
          mecef_verified_at: prof.mecef_verified_at,
          mecef_token_source: prof.mecef_token_source,
          billing_status: eff.effectiveStatus,
          raw_billing_status: prof.billing_status,
          billing_frequency: prof.billing_frequency,
          monthly_fee_xof: Math.round(Number(prof.monthly_fee_xof)),
          annual_fee_xof: Math.round(Number(prof.annual_fee_xof)),
          included_monthly_invoices: prof.included_monthly_invoices,
          overage_unit_fee_xof: Math.round(Number(prof.overage_unit_fee_xof)),
          current_period_end: prof.current_period_end,
          trial_ends_at: prof.trial_ends_at,
          revoked_at: prof.revoked_at,
          revoked_reason: prof.revoked_reason,
          is_active: prof.is_active,
          keys_count: prof._count.api_keys,
          pending_proofs_count: prof._count.payment_proofs,
          current_month_certified: u?.certified_invoices ?? 0,
          total_due_xof: u ? Math.round(Number(u.total_due_xof)) : 0,
        };
      }),
    };
  }

  static async manageFiscalProfile(params: {
    adminId: string;
    req: NextRequest;
    profileId: string;
    input: z.infer<typeof AdminApiProfileActionSchema>;
  }) {
    const existing = await prisma.apiFiscalProfile.findUnique({
      where: { id: params.profileId },
    });
    if (!existing) {
      throw new AdminHttpError(404, "Profil fiscal ou filiale introuvable.");
    }

    const now = new Date();
    const { input } = params;

    if (input.action === "update_pricing") {
      return runAdminMutation({
        adminId: params.adminId,
        action: AdminAuditAction.API_PROFILE_UPDATED,
        targetType: "ApiFiscalProfile",
        targetId: existing.id,
        reason: "Mise a jour tarifs profil API",
        req: params.req,
        mutation: async (tx) => {
          const updated = await tx.apiFiscalProfile.update({
            where: { id: existing.id },
            data: {
              monthly_fee_xof: input.monthly_fee_xof,
              annual_fee_xof: input.annual_fee_xof,
              included_monthly_invoices: input.included_monthly_invoices,
              overage_unit_fee_xof: input.overage_unit_fee_xof,
              ...(input.billing_frequency
                ? { billing_frequency: input.billing_frequency }
                : {}),
            },
          });
          return {
            result: updated,
            targetId: existing.id,
            previousState: {
              monthly_fee_xof: Number(existing.monthly_fee_xof),
              annual_fee_xof: Number(existing.annual_fee_xof),
              included_monthly_invoices: existing.included_monthly_invoices,
            },
            newState: {
              monthly_fee_xof: input.monthly_fee_xof,
              annual_fee_xof: input.annual_fee_xof,
              included_monthly_invoices: input.included_monthly_invoices,
            },
          };
        },
      });
    }

    if (input.action === "revoke") {
      return runAdminMutation({
        adminId: params.adminId,
        action: AdminAuditAction.API_PROFILE_REVOKED,
        targetType: "ApiFiscalProfile",
        targetId: existing.id,
        reason: input.reason,
        req: params.req,
        mutation: async (tx) => {
          const revokedKeys = await tx.apiKey.updateMany({
            where: { fiscal_profile_id: existing.id, revoked_at: null },
            data: { revoked_at: now },
          });
          const updated = await tx.apiFiscalProfile.update({
            where: { id: existing.id },
            data: {
              revoked_at: now,
              revoked_reason: input.reason,
              billing_status: "suspended",
            },
          });
          return {
            result: { profile: updated, revoked_keys_count: revokedKeys.count },
            targetId: existing.id,
            previousState: { revoked_at: existing.revoked_at, billing_status: existing.billing_status },
            newState: { revoked_at: now, revoked_reason: input.reason, revoked_keys_count: revokedKeys.count },
          };
        },
      });
    }

    return runAdminMutation({
      adminId: params.adminId,
      action: AdminAuditAction.API_PROFILE_REACTIVATED,
      targetType: "ApiFiscalProfile",
      targetId: existing.id,
      reason: "Reactivation profil fiscal API",
      req: params.req,
      mutation: async (tx) => {
        const nextStatus =
          existing.current_period_end && existing.current_period_end > now
            ? "active"
            : existing.trial_ends_at && existing.trial_ends_at > now
            ? "trialing"
            : "payment_review";
        const updated = await tx.apiFiscalProfile.update({
          where: { id: existing.id },
          data: {
            revoked_at: null,
            revoked_reason: null,
            is_active: true,
            billing_status: nextStatus,
          },
        });
        return {
          result: updated,
          targetId: existing.id,
          previousState: { revoked_at: existing.revoked_at, billing_status: existing.billing_status },
          newState: { revoked_at: null, billing_status: nextStatus },
        };
      },
    });
  }
}
