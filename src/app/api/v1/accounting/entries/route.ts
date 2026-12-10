import { withApiV1Handler, ApiV1DomainError } from "@/lib/api-v1-auth";
import {
  apiV1CursorPaginated,
  apiV1Error,
  zodIssuesToV1Errors,
} from "@/lib/api-v1-response";
import { runWithIdempotency } from "@/lib/idempotency";
import { V1JournalEntryCreateSchema } from "@/lib/validators/api-v1";
import { AccountingService } from "@/lib/services/accounting.service";
import { toNumber } from "@/lib/accounting";

function serializeEntry(entry: any) {
  return {
    id: entry.id,
    reference: entry.reference,
    external_ref: entry.external_ref ?? null,
    date: entry.date,
    journal: entry.journal,
    description: entry.description,
    status: entry.status,
    currency: "XOF",
    lines: (entry.lines || []).map((l: any) => ({
      id: l.id,
      account_code: l.account_code,
      account_name: l.account?.name,
      debit: Math.round(toNumber(l.debit)),
      credit: Math.round(toNumber(l.credit)),
      description: l.description,
      third_party: l.third_party ?? null,
    })),
    created_at: entry.created_at,
  };
}

export async function GET(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["accounting:read"], routeName: "/api/v1/accounting/entries" },
    async (ctx) => {
      const { searchParams } = new URL(req.url);
      const cursor = searchParams.get("cursor") || undefined;
      const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));
      const journal = (searchParams.get("journal") || undefined) as any;
      const status = (searchParams.get("status") || undefined) as any;
      const from = searchParams.get("from") ? new Date(searchParams.get("from")!) : undefined;
      const to = searchParams.get("to") ? new Date(searchParams.get("to")!) : undefined;

      const res = await AccountingService.listEntries({
        companyId: ctx.companyId,
        journal,
        status,
        from,
        to,
        cursor,
        limit,
      });

      return apiV1CursorPaginated(res.items.map(serializeEntry), res.meta, {
        requestId: ctx.requestId,
      });
    }
  );
}

export async function POST(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["accounting:write"], routeName: "/api/v1/accounting/entries" },
    async (ctx) => {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return apiV1Error({
          error: "Corps JSON invalide",
          error_code: "VALIDATION_ERROR",
          status: 400,
          request_id: ctx.requestId,
        });
      }

      const parsed = V1JournalEntryCreateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Ecriture comptable invalide",
          error_code: "UNBALANCED_JOURNAL_ENTRY",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      if (parsed.data.auto_validate && !ctx.scopes.has("accounting:validate")) {
        return apiV1Error({
          error: "Le scope 'accounting:validate' est requis lorsque auto_validate=true",
          error_code: "INSUFFICIENT_SCOPE",
          status: 403,
          request_id: ctx.requestId,
        });
      }

      const idem = await runWithIdempotency({
        req,
        companyId: ctx.companyId,
        actorKey: ctx.actorKey,
        method: "POST",
        path: "/api/v1/accounting/entries",
        rawBody: body,
        requestId: ctx.requestId,
        handler: async () => {
          try {
            const entry = await AccountingService.createJournalEntry(
              {
                companyId: ctx.companyId,
                environment: ctx.environment,
                actorType: ctx.actorType,
                apiKeyId: ctx.apiKeyId,
                partnerAppId: ctx.partnerAppId,
                requestId: ctx.requestId,
              },
              parsed.data
            );

            return {
              status: 201,
              body: {
                success: true,
                data: serializeEntry(entry),
                error: null,
              },
            };
          } catch (err) {
            if (err instanceof ApiV1DomainError) {
              return {
                status: err.status,
                body: {
                  success: false,
                  data: null,
                  error: err.message,
                  error_code: err.errorCode,
                  request_id: ctx.requestId,
                },
              };
            }
            throw err;
          }
        },
      });

      return idem.response;
    }
  );
}
