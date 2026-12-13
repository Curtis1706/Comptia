import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/require-permission";
import { handleServiceError } from "@/lib/api-response";
import { PdfService, parsePdfFormat } from "@/lib/services/pdf.service";
import { logger } from "@/lib/observability/logger";

export const maxDuration = 60;

/**
 * GET /api/invoices/[id]/pdf
 * Retourne le PDF serveur immuable (archive Cloudflare R2/S3 si disponible)
 * au format A4 (par defaut) ou ticket thermique 80mm (?format=ticket).
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const permCheck = await requirePermission(req, "invoices", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const { searchParams } = new URL(req.url);
    const format = parsePdfFormat(searchParams.get("format"));
    const disposition =
      searchParams.get("disposition") === "inline" ? "inline" : "attachment";

    const pdf = await PdfService.getOrGenerateInvoicePdf(
      user.company_id,
      id,
      format
    );
    const etag = `"${pdf.sha256}"`;
    const ifNoneMatch = req.headers.get("if-none-match");

    if (pdf.immutable && ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: etag },
      });
    }

    return new NextResponse(new Uint8Array(pdf.buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${pdf.filename}"`,
        "Content-Length": String(pdf.buffer.length),
        ETag: etag,
        "Cache-Control": pdf.immutable
          ? "private, max-age=31536000, immutable"
          : "no-store",
      },
    });
  } catch (err) {
    logger.error("invoice.pdf_render_failed", {
      invoice_id: id,
      company_id: user.company_id,
      reason: err instanceof Error ? err.message : String(err),
    });
    return handleServiceError(err);
  }
}
