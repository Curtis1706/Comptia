import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/require-permission";
import { handleServiceError } from "@/lib/api-response";
import { PdfService } from "@/lib/services/pdf.service";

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
    const format: "a4" | "ticket" =
      searchParams.get("format") === "ticket" ? "ticket" : "a4";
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
    return handleServiceError(err);
  }
}
