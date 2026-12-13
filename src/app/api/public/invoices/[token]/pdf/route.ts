import { NextResponse } from "next/server";
import { ApiPublicLinkService } from "@/lib/services/api-public-link.service";
import { PdfService, parsePdfFormat } from "@/lib/services/pdf.service";

export const maxDuration = 60;

/**
 * GET /api/public/invoices/[token]/pdf?format=ticket|ticket58|a4
 * Flux PDF public temporaire sans authentification, non indexable et non mis en cache.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const resolved = await ApiPublicLinkService.resolveValidLink(token);

  if (resolved.status === "not_found") {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: "Document public introuvable.",
        error_code: "RESOURCE_NOT_FOUND",
      },
      {
        status: 404,
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
          "X-Robots-Tag": "noindex, nofollow",
        },
      }
    );
  }

  if (resolved.status === "expired") {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: "Ce lien d'aperçu n'est plus valide ou a expire.",
        error_code: "PUBLIC_LINK_EXPIRED",
      },
      {
        status: 410,
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
          "X-Robots-Tag": "noindex, nofollow",
        },
      }
    );
  }

  const formatParam = new URL(req.url).searchParams.get("format");
  const format = parsePdfFormat(formatParam || resolved.defaultFormat);
  const pdf = await PdfService.getOrGenerateInvoicePdf(
    resolved.companyId,
    resolved.invoice.id,
    format,
    resolved.fiscalProfileId
  );

  return new NextResponse(new Uint8Array(pdf.buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${pdf.filename}"`,
      "Content-Length": String(pdf.buffer.length),
      "Cache-Control": "private, no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
