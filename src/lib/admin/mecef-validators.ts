import { z } from "zod";

export const MecefStatsQuerySchema = z.object({
  range: z.enum(["24h", "7d"]).default("24h"),
});

export const MecefRetrySchema = z.object({
  invoiceId: z.string().min(1, "Identifiant facture manquant"),
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
});

export const MecefRetryBatchSchema = z.object({
  invoiceIds: z
    .array(z.string().min(1))
    .min(1, "Au moins une facture doit être sélectionnée")
    .max(100, "Maximum 100 factures par lot de retransmission"),
  reason: z.string().min(10, "Le motif doit contenir au moins 10 caractères"),
});
