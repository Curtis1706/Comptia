import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { redact } from "@/lib/observability/redact";

/**
 * GET /api/admin/mecef/logs/[id]
 * Détail d'un appel e-MECeF spécifique avec payload et réponse masqués.
 * Permission requise : mecef:read
 */
export const GET = withAdmin(
  "mecef:read",
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    const log = await prisma.mecefLog.findUnique({
      where: { id },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            ifu: true,
          },
        },
        invoice: {
          select: {
            id: true,
            reference: true,
            mecef_status: true,
            total_ttc: true,
            created_at: true,
          },
        },
      },
    });

    if (!log) {
      return adminErrorResponse("Log e-MECeF introuvable.", 404);
    }

    return adminSuccessResponse({
      id: log.id,
      companyId: log.company_id,
      company: log.company,
      invoiceId: log.invoice_id,
      invoice: log.invoice,
      mode: log.mode,
      method: log.method,
      endpoint: log.endpoint,
      httpStatus: log.http_status,
      errorCode: log.error_code,
      errorDesc: log.error_desc,
      durationMs: log.duration_ms,
      createdAt: log.created_at.toISOString(),
      requestBody: log.request_body ? redact(log.request_body) : null,
      responseBody: log.response_body ? redact(log.response_body) : null,
    });
  }
);
