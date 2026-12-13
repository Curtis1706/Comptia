import { NextResponse } from "next/server";
import { buildOpenApiSpec } from "@/lib/openapi";
import { resolveRequestId } from "@/lib/api-v1-response";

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
  const url = new URL(req.url);
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
    `${url.protocol}//${url.host}`;

  const spec = buildOpenApiSpec(baseUrl);
  const isDownload = url.searchParams.get("download") === "1";

  const headers: Record<string, string> = {
    "X-Request-Id": requestId,
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=300",
  };

  if (isDownload) {
    headers["Content-Type"] = "application/json; charset=utf-8";
    headers["Content-Disposition"] =
      'attachment; filename="ceilow-api-v1-openapi.json"';
    return new NextResponse(JSON.stringify(spec, null, 2), {
      status: 200,
      headers,
    });
  }

  return NextResponse.json(spec, {
    status: 200,
    headers,
  });
}
