import { NextRequest, NextResponse } from "next/server";
import { withAdmin } from "@/lib/admin/guard";
import { adminErrorResponse } from "@/lib/admin/api-response";
import { prisma } from "@/lib/prisma";
import { storage } from "@/lib/storage";

/**
 * GET /api/admin/api-billing/payments/[id]/proof
 * Retourne le flux binaire d'une capture de paiement depuis R2 uniquement pour le Super-Admin.
 */
export const GET = withAdmin<{ id: string }>(
  "system:read",
  async (_req: NextRequest, { params }) => {
    const proof = await prisma.apiPaymentProof.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        proof_storage_key: true,
        proof_mime_type: true,
        transaction_ref: true,
      },
    });

    if (!proof) {
      return adminErrorResponse("Justificatif de paiement introuvable.", 404);
    }

    const buf = await storage.getFileBuffer(proof.proof_storage_key);
    if (!buf) {
      return adminErrorResponse("Fichier justificatif introuvable dans le stockage prive.", 404);
    }

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": proof.proof_mime_type || "application/octet-stream",
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Disposition": `inline; filename="preuve-${proof.transaction_ref.replace(/[^a-zA-Z0-9_-]/g, "")}"`,
      },
    });
  }
);
