import { NextResponse } from "next/server";
import { withApiV1Handler } from "@/lib/api-v1-auth";
import { PdfService, parsePdfFormat } from "@/lib/services/pdf.service";

export const maxDuration = 60;

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:read"], routeName: "/api/v1/invoices/[id]/pdf" },
    async (ctx) => {
      const format = parsePdfFormat(new URL(req.url).searchParams.get("format"));
      const pdf = await PdfService.getOrGenerateInvoicePdf(
        ctx.companyId,
        id,
        format,
        ctx.fiscalProfileId
      );
      const etag = `"${pdf.sha256}"`;
      const ifNoneMatch = req.headers.get("if-none-match");

      if (pdf.immutable && ifNoneMatch === etag) {
        return new NextResponse(null, {
          status: 304,
          headers: {
            ETag: etag,
            "X-Request-Id": ctx.requestId,
          },
        });
      }

      return new NextResponse(new Uint8Array(pdf.buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${pdf.filename}"`,
          "Content-Length": String(pdf.buffer.length),
          ETag: etag,
          "Cache-Control": pdf.immutable ? "private, max-age=31536000, immutable" : "no-store",
          "X-Request-Id": ctx.requestId,
        },
      });
    }
  );
}
