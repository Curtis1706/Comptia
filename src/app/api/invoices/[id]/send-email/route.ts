import { z } from "zod";
import { requirePermission } from "@/lib/require-permission";
import {
  errorResponse,
  handleServiceError,
  successJson,
  zodErrorResponse,
} from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { PdfService } from "@/lib/services/pdf.service";
import { sendInvoicePdfEmail } from "@/lib/email";
import { logAction } from "@/lib/audit";
import { logger } from "@/lib/observability/logger";

export const maxDuration = 60;

const SendInvoiceEmailSchema = z.object({
  to: z.string().trim().email("Adresse e-mail destinataire invalide").optional(),
  cc: z
    .union([
      z.array(z.string().trim().min(1)).max(5, "Maximum 5 adresses e-mail en copie (CC)."),
      z.string().trim().max(500, "Champ CC trop long"),
    ])
    .optional(),
  subject: z
    .string()
    .trim()
    .min(1, "L'objet ne peut pas être vide")
    .max(200, "Objet trop long (200 caractères max)")
    .optional(),
  format: z.enum(["a4", "ticket", "ticket58"]).optional().default("a4"),
  message: z.string().trim().max(1500, "Message trop long (1500 caractères max)").optional(),
});

/**
 * POST /api/invoices/[id]/send-email
 * Génère (ou récupère depuis R2) le PDF A4/Ticket 80mm de la facture
 * et l'envoie par e-mail via Resend au destinataire.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const permCheck = await requirePermission(req, "invoices", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;
  const { id } = await context.params;

  try {
    const rawBody = await req.json().catch(() => ({}));
    const parsed = SendInvoiceEmailSchema.safeParse(rawBody);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const invoice = await prisma.invoice.findFirst({
      where: { id, company_id: user.company_id },
      include: {
        client: true,
        company: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    if (!invoice) {
      return errorResponse("Facture introuvable", 404);
    }

    const recipient = parsed.data.to || invoice.client?.email?.trim() || "";
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      return errorResponse(
        "Aucune adresse e-mail valide pour ce client. Saisissez un destinataire.",
        422
      );
    }

    const ccList: string[] = [];
    if (parsed.data.cc !== undefined) {
      const rawCc = Array.isArray(parsed.data.cc)
        ? parsed.data.cc.map((s) => s.trim()).filter(Boolean)
        : parsed.data.cc
            .split(/[,;]+/)
            .map((s) => s.trim())
            .filter(Boolean);

      const seenCc = new Set<string>();
      const recipientLower = recipient.toLowerCase();

      for (const addr of rawCc) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
          return errorResponse(`Adresse CC invalide : ${addr}`, 422);
        }
        const addrLower = addr.toLowerCase();
        if (addrLower === recipientLower || seenCc.has(addrLower)) {
          continue;
        }
        seenCc.add(addrLower);
        ccList.push(addr);
      }

      if (ccList.length > 5) {
        return errorResponse("Maximum 5 adresses e-mail en copie (CC).", 422);
      }
    }

    const pdf = await PdfService.getOrGenerateInvoicePdf(
      user.company_id,
      id,
      parsed.data.format
    );

    const emailRes = await sendInvoicePdfEmail({
      to: recipient,
      cc: ccList.length > 0 ? ccList : undefined,
      subject: parsed.data.subject || null,
      companyName: invoice.company?.name || "Ceilow",
      replyTo: invoice.company?.email || undefined,
      invoiceRef: invoice.reference,
      clientName: invoice.client?.name || null,
      totalTtc: Number(invoice.total_ttc || 0),
      mecefCode: invoice.mecef_dgi_code,
      mecefNim: invoice.mecef_nim,
      customMessage: parsed.data.message || null,
      pdfBuffer: pdf.buffer,
      pdfFilename: pdf.filename,
    });

    if (!emailRes.ok) {
      logger.error("invoice.send_email_failed", {
        invoice_id: id,
        company_id: user.company_id,
        to: recipient,
        reason: emailRes.error,
      });
      return errorResponse(
        emailRes.error || "Impossible d'envoyer l'e-mail via Resend",
        502
      );
    }

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "EXPORT",
      entity: "Invoice",
      entity_id: id,
      details: {
        channel: "email_pdf",
        to: recipient,
        cc: ccList,
        subject: parsed.data.subject || null,
        format: parsed.data.format,
        filename: pdf.filename,
        email_id: emailRes.id,
      },
    });

    return successJson(
      {
        email_id: emailRes.id,
        to: recipient,
        filename: pdf.filename,
        format: parsed.data.format,
      },
      `Facture envoyée à ${recipient}`
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
