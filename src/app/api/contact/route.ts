import { NextRequest } from "next/server";
import { z } from "zod";
import { successJson, errorResponse, zodErrorResponse } from "@/lib/api-response";
import { rateLimit, RATE_LIMITS, getClientIp } from "@/lib/rate-limit";
import { sendContactLeadEmail } from "@/lib/email";
import { logger } from "@/lib/observability/logger";

const ContactLeadSchema = z.object({
  kind: z.enum(["contact", "demo"]).default("contact"),
  nom: z.string().trim().min(1, "Votre nom est obligatoire").max(120),
  entreprise: z.string().trim().min(1, "Le nom de l'entreprise est obligatoire").max(160),
  email: z.string().trim().email("Adresse email invalide"),
  telephone: z.string().trim().min(4, "Numero de telephone obligatoire").max(40),
  sujet: z.string().trim().min(1).max(100).default("demo"),
  secteur: z.string().trim().max(120).optional(),
  tailleEquipe: z.string().trim().max(60).optional(),
  message: z.string().trim().max(4000).optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`contact:${ip}`, RATE_LIMITS.auth);
  if (!rl.success) {
    return errorResponse("Trop de demandes envoyees. Reessayez dans quelques minutes.", 429);
  }

  try {
    const body = await req.json();
    const parsed = ContactLeadSchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const res = await sendContactLeadEmail(parsed.data);

    if (!res.ok) {
      logger.error("contact.email_delivery_failed", {
        kind: parsed.data.kind,
        reason: res.error,
      });
      return errorResponse(
        "L'envoi de votre message a echoue temporairement. Contactez-nous sur WhatsApp ou reessayez.",
        502
      );
    }

    return successJson(
      { id: res.id ?? null, sent: true },
      "Votre message a bien ete transmis a notre equipe."
    );
  } catch (err) {
    logger.error("contact.route_error", {
      reason: err instanceof Error ? err.message : String(err),
    });
    return errorResponse("Erreur lors du traitement de votre demande.", 500);
  }
}
