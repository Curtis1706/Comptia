import { withApiV1Handler, ApiV1DomainError } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { V1InvoiceSendEmailSchema } from "@/lib/validators/api-v1";
import { InvoiceService } from "@/lib/services/invoice.service";
import { PdfService, parsePdfFormat } from "@/lib/services/pdf.service";
import { sendInvoicePdfEmail } from "@/lib/email";
import { logAction } from "@/lib/audit";
import { toNumber } from "@/lib/accounting";

export const maxDuration = 60;

/**
 * POST /api/v1/invoices/[id]/send-email
 * Envoie le PDF officiel (A4, 80 mm ou 58 mm) par e-mail au client de la facture
 * et enregistre l'operation dans l'AuditLog.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["invoices:write"], routeName: "/api/v1/invoices/[id]/send-email" },
    async (ctx) => {
      const body = await req.json().catch(() => ({}));
      const parsed = V1InvoiceSendEmailSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Parametres d'envoi e-mail invalides",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const invoice = await InvoiceService.getById(
        ctx.companyId,
        id,
        ctx.fiscalProfileId
      );

      const recipientEmail =
        parsed.data.to?.trim() || invoice.client?.email?.trim() || "";
      if (!recipientEmail || !recipientEmail.includes("@")) {
        throw new ApiV1DomainError(
          "Impossible d'envoyer la facture par e-mail : fournissez un champ 'to' valide ou renseignez l'adresse e-mail du client.",
          "MISSING_CLIENT_EMAIL",
          422
        );
      }

      const format = parsePdfFormat(parsed.data.format);
      const pdf = await PdfService.getOrGenerateInvoicePdf(
        ctx.companyId,
        invoice.id,
        format,
        ctx.fiscalProfileId
      );

      const issuerName =
        invoice.fiscal_profile?.name || invoice.company?.name || "Ceilow";
      const replyTo =
        invoice.fiscal_profile?.email || invoice.company?.email || undefined;

      const emailRes = await sendInvoicePdfEmail({
        to: recipientEmail,
        cc: parsed.data.cc,
        subject: parsed.data.subject,
        customMessage: parsed.data.message,
        companyName: invoice.branch_name
          ? `${issuerName} (${invoice.branch_name})`
          : issuerName,
        replyTo,
        invoiceRef: invoice.reference,
        clientName: invoice.client?.name,
        totalTtc: Math.round(toNumber(invoice.total_ttc)),
        mecefCode: invoice.mecef_dgi_code,
        mecefNim: invoice.mecef_nim,
        pdfBuffer: pdf.buffer,
        pdfFilename: pdf.filename,
      });

      if (!emailRes.ok) {
        throw new ApiV1DomainError(
          emailRes.error || "Echec d'envoi de l'e-mail via le prestataire d'envoi.",
          "INTERNAL_ERROR",
          502
        );
      }

      await logAction({
        company_id: ctx.companyId,
        actor_type: ctx.actorType,
        api_key_id: ctx.apiKeyId,
        partner_app_id: ctx.partnerAppId,
        request_id: ctx.requestId,
        action: "EXPORT",
        resource: "InvoiceEmail",
        resource_id: invoice.id,
        new_data: {
          to: recipientEmail,
          cc: parsed.data.cc,
          format,
          message_id: emailRes.id ?? null,
        },
      });

      return apiV1Success(
        {
          sent: true,
          invoice_id: invoice.id,
          to: recipientEmail,
          cc: parsed.data.cc,
          format,
          message_id: emailRes.id ?? null,
        },
        { requestId: ctx.requestId }
      );
    }
  );
}
