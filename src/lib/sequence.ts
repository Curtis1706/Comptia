import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

export type SequenceClient = Pick<typeof prisma, "$queryRaw">;

/**
 * Incremente atomiquement le compteur (company_id, prefix, year) en PostgreSQL
 * via INSERT ... ON CONFLICT DO UPDATE RETURNING current_value.
 */
export async function nextSequenceNumber(
  tx: SequenceClient,
  companyId: string,
  prefix: string,
  year: number = new Date().getFullYear()
): Promise<number> {
  const normalizedPrefix = prefix.toUpperCase();
  const id = `seq_${crypto.randomUUID().replace(/-/g, "")}`;

  const rows = await tx.$queryRaw<Array<{ current_value: number }>>`
    INSERT INTO "SequenceCounter" ("id", "company_id", "prefix", "year", "current_value", "updated_at")
    VALUES (${id}, ${companyId}, ${normalizedPrefix}, ${year}, 1, NOW())
    ON CONFLICT ("company_id", "prefix", "year")
    DO UPDATE SET
      "current_value" = "SequenceCounter"."current_value" + 1,
      "updated_at" = NOW()
    RETURNING "current_value"
  `;

  if (!rows || rows.length === 0) {
    throw new Error(`Impossible d'incrementer la sequence ${normalizedPrefix}-${year}`);
  }

  return Number(rows[0].current_value);
}

export async function nextFormattedReference(
  tx: SequenceClient,
  companyId: string,
  prefix: string,
  date: Date = new Date()
): Promise<string> {
  const year = date.getFullYear();
  const seq = await nextSequenceNumber(tx, companyId, prefix, year);
  return `${prefix.toUpperCase()}-${year}-${String(seq).padStart(5, "0")}`;
}
