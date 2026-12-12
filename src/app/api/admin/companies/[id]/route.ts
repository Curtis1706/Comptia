import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { runAdminMutation } from "@/lib/admin/audit";
import { UpdateCompanySupportSchema } from "@/lib/admin/company-validators";
import { AdminAuditAction } from "@prisma/client";

/**
 * GET /api/admin/companies/[id]
 * Fiche 360° complète d'une entreprise.
 * Permission requise : companies:read
 */
export const GET = withAdmin(
  "companies:read",
  async (_req: NextRequest, { admin, params }) => {
    const id = params?.id;
    if (!id) return adminErrorResponse("Identifiant entreprise manquant", 400);

    const company = await prisma.company.findUnique({
      where: { id },
      include: {
        subscription: {
          include: {
            payments: {
              orderBy: { created_at: "desc" },
              take: 5,
            },
          },
        },
        admin_notes: {
          where: { deleted_at: null },
          orderBy: [{ is_pinned: "desc" }, { created_at: "desc" }],
          include: {
            admin: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        },
      },
    });

    if (!company) {
      return adminErrorResponse("Entreprise introuvable", 404);
    }

    // Volumétrie agrégée
    const [userCount, invoiceCount, journalEntryCount] = await Promise.all([
      prisma.user.count({ where: { company_id: id } }),
      prisma.invoice.count({ where: { company_id: id } }),
      prisma.journalEntry.count({ where: { company_id: id } }),
    ]);

    // 20 derniers logs d'audit locataire
    const tenantAuditLogs = await prisma.auditLog.findMany({
      where: { company_id: id },
      orderBy: { created_at: "desc" },
      take: 20,
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });

    // 20 dernières actions d'administration sur cette entreprise
    const adminActionLogs = await prisma.adminAuditLog.findMany({
      where: { target_type: "company", target_id: id },
      orderBy: { created_at: "desc" },
      take: 20,
      include: {
        admin: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    // Masquage du NIM pour la sécurité : 4 derniers caractères visibles
    const rawNim = company.mecef_nim_configured;
    const maskedNim = rawNim
      ? rawNim.length > 4
        ? `****${rawNim.slice(-4)}`
        : "****"
      : null;

    const mecefMode = (process.env.MECEF_MODE || "sandbox").toLowerCase();

    return adminSuccessResponse({
      identity: {
        id: company.id,
        name: company.name,
        ifu: company.ifu,
        rccm: company.rccm,
        type: company.type,
        tax_regime: company.tax_regime,
        sector: company.sector,
        address: company.address,
        postal_code: company.postal_code,
        city: company.city,
        country: company.country,
        currency: company.currency,
        phone: company.phone,
        email: company.email,
        website: company.website,
        is_suspended: company.is_suspended,
        suspension_reason: company.suspension_reason,
        created_at: company.created_at.toISOString(),
        last_activity_at: company.last_activity_at.toISOString(),
      },
      mecef: {
        mode: mecefMode,
        configured: Boolean(company.mecef_nim_configured),
        nim_masked: maskedNim,
      },
      volumetry: {
        users: userCount,
        invoices: invoiceCount,
        journal_entries: journalEntryCount,
      },
      subscription: company.subscription
        ? {
            id: company.subscription.id,
            plan: company.subscription.plan,
            status: company.subscription.status,
            billing_frequency: company.subscription.billing_frequency,
            amount_xof: Number(company.subscription.amount_xof),
            is_custom_price: company.subscription.is_custom_price,
            current_period_start: company.subscription.current_period_start.toISOString(),
            current_period_end: company.subscription.current_period_end.toISOString(),
            trial_ends_at: company.subscription.trial_ends_at
              ? company.subscription.trial_ends_at.toISOString()
              : null,
            recent_payments: company.subscription.payments.map((p) => ({
              id: p.id,
              amount_xof: Number(p.amount_xof),
              payment_method: p.payment_method,
              status: p.status,
              created_at: p.created_at.toISOString(),
            })),
          }
        : {
            plan: "gratuit",
            status: "trialing",
            billing_frequency: "monthly",
            amount_xof: 0,
            is_custom_price: false,
            trial_ends_at: null,
            current_period_end: null,
            recent_payments: [],
          },
      notes: company.admin_notes.map((n) => ({
        id: n.id,
        content: n.content,
        is_pinned: n.is_pinned,
        created_at: n.created_at.toISOString(),
        admin: {
          id: n.admin.id,
          name: n.admin.name,
          email: n.admin.email,
          role: n.admin.role,
        },
      })),
      tenant_audit_logs: tenantAuditLogs.map((l) => ({
        id: l.id,
        action: l.action,
        resource: l.resource,
        resource_id: l.resource_id,
        created_at: l.created_at.toISOString(),
        user: l.user,
      })),
      admin_audit_logs: adminActionLogs.map((a) => ({
        id: a.id,
        action: a.action,
        reason: a.reason,
        previous_state: a.previous_state,
        new_state: a.new_state,
        created_at: a.created_at.toISOString(),
        admin: a.admin,
      })),
    });
  }
);

/**
 * PATCH /api/admin/companies/[id]
 * Mise à jour de champs d'information non sensibles (support).
 * Permission requise : companies:write
 */
export const PATCH = withAdmin(
  "companies:write",
  async (req: NextRequest, { admin, params }) => {
    const id = params?.id;
    if (!id) return adminErrorResponse("Identifiant entreprise manquant", 400);

    const body = await req.json().catch(() => null);
    const parsed = UpdateCompanySupportSchema.safeParse(body);
    if (!parsed.success) {
      return adminErrorResponse(
        "Données invalides : " + parsed.error.errors.map((e) => e.message).join(", "),
        400
      );
    }

    const { reason, ...allowedFields } = parsed.data;

    const existing = await prisma.company.findUnique({
      where: { id },
    });
    if (!existing) return adminErrorResponse("Entreprise introuvable", 404);

    const previousState: Record<string, any> = {};
    const newState: Record<string, any> = {};

    for (const [key, val] of Object.entries(allowedFields)) {
      if (val !== undefined) {
        previousState[key] = (existing as any)[key];
        newState[key] = val;
      }
    }

    if (Object.keys(newState).length === 0) {
      return adminErrorResponse("Aucun champ valide à mettre à jour", 400);
    }

    const result = await runAdminMutation(
      admin.id,
      AdminAuditAction.SYSTEM_CONFIG_UPDATE,
      "company",
      id,
      async (tx) => {
        return tx.company.update({
          where: { id },
          data: allowedFields as any,
        });
      },
      {
        previous_state: previousState,
        new_state: newState,
        reason,
        req,
      }
    );

    return adminSuccessResponse(result, "Informations de l'entreprise mises à jour");
  }
);
