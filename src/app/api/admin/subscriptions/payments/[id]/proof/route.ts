import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAdmin } from "@/lib/admin/guard";
import { adminErrorResponse } from "@/lib/admin/api-response";
import { storage } from "@/lib/storage";

/**
 * GET /api/admin/subscriptions/payments/[id]/proof
 * Sert le justificatif de paiement SaaS depuis R2 prive sans cache navigateur.
 */
export const GET = withAdmin("subscriptions:read", async (_req: NextRequest, { params }) => {
  const id = params?.id;
  if (!id) {
    return adminErrorResponse("Identifiant de paiement manquant", 400);
  }

  const payment = await prisma.subscriptionPayment.findUnique({
    where: { id },
    select: {
      id: true,
      proof_storage_key: true,
      proof_mime_type: true,
    },
  });

  if (!payment || !payment.proof_storage_key) {
    return adminErrorResponse("Aucun justificatif associe a ce paiement.", 404);
  }

  const buffer = await storage.getFileBuffer(payment.proof_storage_key);
  if (!buffer) {
    return adminErrorResponse("Fichier justificatif introuvable sur le stockage.", 404);
  }

  const contentType = payment.proof_mime_type || "application/octet-stream";

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="justificatif-saas-${payment.id}"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
