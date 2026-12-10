import { prisma } from "@/lib/prisma";
import { withApiV1Handler, ApiV1DomainError } from "@/lib/api-v1-auth";
import { apiV1Success } from "@/lib/api-v1-response";
import { toNumber } from "@/lib/accounting";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return withApiV1Handler(
    req,
    { requiredScopes: ["accounting:read"], routeName: "/api/v1/accounting/entries/[id]" },
    async (ctx) => {
      const entry = await prisma.journalEntry.findFirst({
        where: { id, company_id: ctx.companyId },
        include: { lines: { include: { account: { select: { code: true, name: true, type: true } } } } },
      });
      if (!entry) {
        throw new ApiV1DomainError("Ecriture comptable introuvable", "RESOURCE_NOT_FOUND", 404);
      }

      return apiV1Success(
        {
          id: entry.id,
          reference: entry.reference,
          external_ref: entry.external_ref,
          date: entry.date,
          journal: entry.journal,
          description: entry.description,
          status: entry.status,
          currency: "XOF",
          lines: entry.lines.map((l) => ({
            id: l.id,
            account_code: l.account_code,
            account_name: l.account.name,
            debit: Math.round(toNumber(l.debit)),
            credit: Math.round(toNumber(l.credit)),
            description: l.description,
            third_party: l.third_party,
          })),
          created_at: entry.created_at,
        },
        { requestId: ctx.requestId }
      );
    }
  );
}
