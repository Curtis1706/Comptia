import { prisma } from "@/lib/prisma";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, handleServiceError } from "@/lib/api-response";

export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const { searchParams } = new URL(req.url);
    const environment = searchParams.get("environment") as "test" | "live" | null;
    const statusGroup = searchParams.get("status_group"); // 2xx | 4xx | 5xx
    const apiKeyId = searchParams.get("api_key_id");
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));
    const cursor = searchParams.get("cursor") || undefined;

    const statusFilter =
      statusGroup === "2xx"
        ? { gte: 200, lt: 300 }
        : statusGroup === "4xx"
        ? { gte: 400, lt: 500 }
        : statusGroup === "5xx"
        ? { gte: 500 }
        : undefined;

    const items = await prisma.apiCallLog.findMany({
      where: {
        company_id: user.company_id,
        ...(environment ? { environment } : {}),
        ...(apiKeyId ? { api_key_id: apiKeyId } : {}),
        ...(statusFilter ? { status_code: statusFilter } : {}),
      },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = items.length > limit;
    const sliced = hasMore ? items.slice(0, limit) : items;
    const nextCursor = hasMore ? sliced[sliced.length - 1]?.id ?? null : null;

    return successJson({
      logs: sliced,
      meta: {
        next_cursor: nextCursor,
        has_more: hasMore,
        limit,
      },
    });
  } catch (err) {
    return handleServiceError(err);
  }
}
