import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, handleServiceError } from "@/lib/api-response";

const ALLOWED_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);

export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const { searchParams } = new URL(req.url);
    const envParam = searchParams.get("environment");
    const environment =
      envParam === "test" || envParam === "live" ? envParam : null;
    const statusGroup = searchParams.get("status_group"); // 2xx | 4xx | 5xx
    const methodParam = (searchParams.get("method") || "").toUpperCase();
    const method = ALLOWED_METHODS.has(methodParam) ? methodParam : null;
    const apiKeyId = searchParams.get("api_key_id") || null;
    const search = (searchParams.get("search") || "").trim();

    const limit = Math.min(
      100,
      Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20)
    );
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);

    const statusFilter =
      statusGroup === "2xx"
        ? { gte: 200, lt: 300 }
        : statusGroup === "4xx"
        ? { gte: 400, lt: 500 }
        : statusGroup === "5xx"
        ? { gte: 500 }
        : undefined;

    const where: Prisma.ApiCallLogWhereInput = {
      company_id: user.company_id,
      ...(environment ? { environment } : {}),
      ...(apiKeyId ? { api_key_id: apiKeyId } : {}),
      ...(method ? { method } : {}),
      ...(statusFilter ? { status_code: statusFilter } : {}),
      ...(search
        ? {
            OR: [
              { route: { contains: search, mode: "insensitive" } },
              { request_id: { contains: search, mode: "insensitive" } },
              { error_code: { contains: search, mode: "insensitive" } },
              { ip_address: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [total, agg, successCount, errorCount, keys] = await Promise.all([
      prisma.apiCallLog.count({ where }),
      prisma.apiCallLog.aggregate({
        where,
        _avg: { duration_ms: true },
      }),
      prisma.apiCallLog.count({
        where: { ...where, status_code: { gte: 200, lt: 300 } },
      }),
      prisma.apiCallLog.count({
        where: { ...where, status_code: { gte: 400 } },
      }),
      prisma.apiKey.findMany({
        where: { company_id: user.company_id },
        select: {
          id: true,
          name: true,
          prefix: true,
          environment: true,
          fiscal_profile: {
            select: {
              id: true,
              name: true,
              branch_name: true,
              ifu: true,
            },
          },
        },
        orderBy: { created_at: "desc" },
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);

    const items = await prisma.apiCallLog.findMany({
      where,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      skip: (safePage - 1) * limit,
      take: limit,
    });

    const keysMap = new Map(keys.map((k) => [k.id, k]));
    const logs = items.map((item) => {
      const matchedKey = item.api_key_id ? keysMap.get(item.api_key_id) ?? null : null;
      return {
        ...item,
        api_key: matchedKey
          ? {
              id: matchedKey.id,
              name: matchedKey.name,
              prefix: matchedKey.prefix,
              fiscal_profile: matchedKey.fiscal_profile,
            }
          : null,
      };
    });

    return successJson({
      logs,
      keys,
      stats: {
        total,
        success_count: successCount,
        error_count: errorCount,
        avg_duration_ms: Math.round(agg._avg.duration_ms ?? 0),
      },
      pagination: {
        page: safePage,
        limit,
        total,
        total_pages: totalPages,
      },
    });
  } catch (err) {
    return handleServiceError(err);
  }
}
