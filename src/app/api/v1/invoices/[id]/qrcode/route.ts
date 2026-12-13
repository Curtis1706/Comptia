import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { InvoiceService } from "@/lib/services/invoice.service";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:read"], routeName: "/api/v1/invoices/[id]/qrcode" },
    async (ctx) => {
      const format = (new URL(req.url).searchParams.get("format") || "json").toLowerCase();
      const qr = await InvoiceService.getQrCodePayload(
        ctx.companyId,
        id,
        ctx.fiscalProfileId
      );

      if (format === "raw") {
        return new NextResponse(qr.qr_code_raw, {
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "private, max-age=3600",
            "X-Request-Id": ctx.requestId,
          },
        });
      }

      if (format === "png") {
        const pngBuffer = await QRCode.toBuffer(qr.qr_code_raw, {
          margin: 1,
          width: 280,
          errorCorrectionLevel: "M",
        });
        return new NextResponse(new Uint8Array(pngBuffer), {
          status: 200,
          headers: {
            "Content-Type": "image/png",
            "Content-Length": String(pngBuffer.length),
            "Cache-Control": "private, max-age=3600",
            "X-Request-Id": ctx.requestId,
          },
        });
      }

      if (format === "svg") {
        return new NextResponse(qr.qr_code_svg, {
          status: 200,
          headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "private, max-age=3600",
            "X-Request-Id": ctx.requestId,
          },
        });
      }

      return apiV1Success(qr, { requestId: ctx.requestId });
    }
  );
}
