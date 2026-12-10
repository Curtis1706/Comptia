import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiV1Success, apiV1Error, resolveRequestId } from "@/lib/api-v1-response";

export async function OPTIONS(req: Request) {
  const requestId = resolveRequestId(req);
  return new NextResponse(null, {
    status: 204,
    headers: {
      "X-Request-Id": requestId,
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Request-Id",
    },
  });
}

export async function GET(req: Request) {
  const requestId = resolveRequestId(req);
  let dbStatus = "ok";

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = "degraded";
    return apiV1Error({
      error: "Base de donnees temporairement indisponible",
      error_code: "INTERNAL_ERROR",
      status: 503,
      request_id: requestId,
      headers: {
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  return apiV1Success(
    {
      status: "ok",
      version: "v1",
      database: dbStatus,
      timestamp: new Date().toISOString(),
    },
    { requestId, publicCors: true }
  );
}
