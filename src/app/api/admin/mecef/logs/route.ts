import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { redact } from "@/lib/observability/redact";
import { Prisma } from "@prisma/client";

/**
 * GET /api/admin/mecef/logs
 * Journalisation des requêtes et réponses e-MECeF DGI.
 * Permission requise : mecef:read
 */
export const GET = withAdmin("mecef:read", async (req: NextRequest) => {
  const url = req.nextUrl;
  const companyId = url.searchParams.get("companyId") || undefined;
  const invoiceRef = url.searchParams.get("invoiceRef") || undefined;
  const httpStatusStr = url.searchParams.get("httpStatus");
  const hasErrorStr = url.searchParams.get("hasError");
  const minDurationMsStr = url.searchParams.get("minDurationMs");
  const fromStr = url.searchParams.get("from");
  const toStr = url.searchParams.get("to");
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(url.searchParams.get("pageSize") || "20", 10)));

  const where: Prisma.MecefLogWhereInput = {};

  if (companyId) {
    where.company_id = companyId;
  }

  if (invoiceRef) {
    where.invoice = {
      reference: {
        contains: invoiceRef,
        mode: "insensitive",
      },
    };
  }

  if (httpStatusStr) {
    const httpStatus = parseInt(httpStatusStr, 10);
    if (!isNaN(httpStatus)) {
      where.http_status = httpStatus;
    }
  }

  if (hasErrorStr === "true") {
    where.OR = [
      { http_status: { gte: 400 } },
      { error_code: { not: null } },
      { error_desc: { not: null } },
    ];
  } else if (hasErrorStr === "false") {
    where.AND = [
      {
        OR: [
          { http_status: { lt: 400 } },
          { http_status: null },
        ],
      },
      { error_code: null },
      { error_desc: null },
    ];
  }

  if (minDurationMsStr) {
    const minMs = parseInt(minDurationMsStr, 10);
    if (!isNaN(minMs)) {
      where.duration_ms = { gte: minMs };
    }
  }

  if (fromStr || toStr) {
    where.created_at = {};
    if (fromStr) {
      const fromDate = new Date(fromStr);
      if (!isNaN(fromDate.getTime())) {
        where.created_at.gte = fromDate;
      }
    }
    if (toStr) {
      const toDate = new Date(toStr);
      if (!isNaN(toDate.getTime())) {
        where.created_at.lte = toDate;
      }
    }
  }

  const [total, logs] = await Promise.all([
    prisma.mecefLog.count({ where }),
    prisma.mecefLog.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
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
          },
        },
      },
    }),
  ]);

  const items = logs.map((log) => ({
    id: log.id,
    companyId: log.company_id,
    companyName: log.company.name,
    companyIfu: log.company.ifu,
    invoiceId: log.invoice_id,
    invoiceRef: log.invoice?.reference || null,
    invoiceStatus: log.invoice?.mecef_status || null,
    invoiceTotalTtc: log.invoice?.total_ttc ? Number(log.invoice.total_ttc) : null,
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
  }));

  return adminSuccessResponse({
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
    items,
  });
});
