import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminSuccessResponse, adminErrorResponse } from "@/lib/admin/api-response";
import { redact } from "@/lib/observability/redact";
import { LogLevel, Prisma } from "@prisma/client";

/**
 * GET /api/admin/logs/app
 * Consultation paginée par curseur des logs applicatifs (AppLog).
 * Recherche plein texte via index GIN PostgreSQL.
 * Fenêtre temporelle obligatoire ≤ 7 jours (défaut dernières 24 heures).
 * Permission requise : logs:read
 */
export const GET = withAdmin("logs:read", async (req: NextRequest) => {
  const url = req.nextUrl;
  const levelsParam = url.searchParams.getAll("level"); // ex: ?level=error&level=critical
  const companyId = url.searchParams.get("companyId") || undefined;
  const userId = url.searchParams.get("userId") || undefined;
  const q = url.searchParams.get("q")?.trim() || undefined;
  const cursor = url.searchParams.get("cursor");
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "50", 10)));

  // Fenêtre temporelle obligatoire
  const now = new Date();
  let toDate = url.searchParams.get("to") ? new Date(url.searchParams.get("to")!) : now;
  if (isNaN(toDate.getTime())) toDate = now;

  let fromDate = url.searchParams.get("from")
    ? new Date(url.searchParams.get("from")!)
    : new Date(toDate.getTime() - 24 * 60 * 60 * 1000);
  if (isNaN(fromDate.getTime())) fromDate = new Date(toDate.getTime() - 24 * 60 * 60 * 1000);

  // Vérifier la règle des 7 jours maximum
  const MAX_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
  if (toDate.getTime() - fromDate.getTime() > MAX_WINDOW_MS) {
    fromDate = new Date(toDate.getTime() - MAX_WINDOW_MS);
  }

  // Filtrage par niveaux de logs
  const validLevels: LogLevel[] = [];
  for (const lvl of levelsParam) {
    if (Object.values(LogLevel).includes(lvl as LogLevel)) {
      validLevels.push(lvl as LogLevel);
    }
  }

  // Si recherche textuelle avec mot-clé, on utilise $queryRaw paramétré avec l'index GIN
  if (q) {
    let cursorClause = Prisma.sql``;
    if (cursor) {
      cursorClause = Prisma.sql`AND "created_at" < (SELECT "created_at" FROM "AppLog" WHERE "id" = ${cursor})`;
    }

    let levelsClause = Prisma.sql``;
    if (validLevels.length > 0) {
      levelsClause = Prisma.sql`AND "level"::text = ANY(${validLevels})`;
    }

    let companyClause = Prisma.sql``;
    if (companyId) {
      companyClause = Prisma.sql`AND "company_id" = ${companyId}`;
    }

    let userClause = Prisma.sql``;
    if (userId) {
      userClause = Prisma.sql`AND "user_id" = ${userId}`;
    }

    const rawLogs = await prisma.$queryRaw<Array<{
      id: string;
      level: LogLevel;
      message: string;
      source: string | null;
      http_status: number | null;
      route: string | null;
      company_id: string | null;
      user_id: string | null;
      request_id: string | null;
      context: any;
      created_at: Date;
    }>>`
      SELECT id, level, message, source, http_status, route, company_id, user_id, request_id, context, created_at
      FROM "AppLog"
      WHERE created_at >= ${fromDate}
        AND created_at <= ${toDate}
        AND (
          to_tsvector('french', message) @@ plainto_tsquery('french', ${q})
          OR message ILIKE ${`%${q}%`}
        )
        ${levelsClause}
        ${companyClause}
        ${userClause}
        ${cursorClause}
      ORDER BY created_at DESC, id DESC
      LIMIT ${limit + 1}
    `;

    let nextCursor: string | null = null;
    let itemsToReturn = rawLogs;

    if (rawLogs.length > limit) {
      nextCursor = rawLogs[limit].id;
      itemsToReturn = rawLogs.slice(0, limit);
    }

    const items = itemsToReturn.map((log) => ({
      id: log.id,
      level: log.level,
      message: log.message,
      source: log.source,
      httpStatus: log.http_status,
      route: log.route,
      companyId: log.company_id,
      userId: log.user_id,
      requestId: log.request_id,
      context: log.context ? redact(log.context) : null,
      createdAt: new Date(log.created_at).toISOString(),
    }));

    return adminSuccessResponse({
      items,
      nextCursor,
      window: { from: fromDate.toISOString(), to: toDate.toISOString() },
    });
  }

  // Requête Prisma standard sans mot-clé libre
  const where: Prisma.AppLogWhereInput = {
    created_at: {
      gte: fromDate,
      lte: toDate,
    },
  };

  if (validLevels.length > 0) {
    where.level = { in: validLevels };
  }

  if (companyId) {
    where.company_id = companyId;
  }

  if (userId) {
    where.user_id = userId;
  }

  let cursorOptions: { cursor?: { id: string }; skip?: number } = {};
  if (cursor) {
    cursorOptions = {
      cursor: { id: cursor },
      skip: 1,
    };
  }

  const logs = await prisma.appLog.findMany({
    where,
    orderBy: [
      { created_at: "desc" },
      { id: "desc" },
    ],
    take: limit + 1,
    ...cursorOptions,
  });

  let nextCursor: string | null = null;
  let itemsToReturn = logs;

  if (logs.length > limit) {
    nextCursor = logs[limit].id;
    itemsToReturn = logs.slice(0, limit);
  }

  const items = itemsToReturn.map((log) => ({
    id: log.id,
    level: log.level,
    message: log.message,
    source: log.source,
    httpStatus: log.http_status,
    route: log.route,
    companyId: log.company_id,
    userId: log.user_id,
    requestId: log.request_id,
    context: log.context ? redact(log.context) : null,
    createdAt: log.created_at.toISOString(),
  }));

  return adminSuccessResponse({
    items,
    nextCursor,
    window: { from: fromDate.toISOString(), to: toDate.toISOString() },
  });
});
