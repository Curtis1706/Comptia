import { requirePermission } from "@/lib/require-permission";
import {
  successJson,
  zodErrorResponse,
  handleServiceError,
  paginatedResponse,
} from "@/lib/api-response";
import { AccountingService } from "@/lib/services/accounting.service";
import { assertPlanModuleWriteAllowed } from "@/lib/services/plan-entitlements.service";
import { prisma } from "@/lib/prisma";
import * as z from "zod";

const CreateJournalEntrySchema = z.object({
  date: z.string().min(1),
  journal: z.enum(["purchases", "sales", "bank", "cash", "payroll", "od"]),
  description: z.string().min(3),
  lines: z
    .array(
      z.object({
        account_code: z.string().min(1),
        description: z.string().optional(),
        debit: z.number().min(0),
        credit: z.number().min(0),
        third_party: z.string().optional(),
      })
    )
    .min(2),
});

/**
 * GET /api/accounting/entries
 */
export async function GET(req: Request) {
  const permCheck = await requirePermission(req, "accounting_entries", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = parseInt(searchParams.get("limit") || "20", 10);
    const journal = searchParams.get("journal");
    const status = searchParams.get("status");
    const search = searchParams.get("search");

    const where: any = {
      company_id: user.company_id,
      ...(journal && { journal }),
      ...(status && { status }),
      ...(search && {
        OR: [
          { reference: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
        ],
      }),
    };

    const [entries, total] = await Promise.all([
      prisma.journalEntry.findMany({
        where,
        include: { lines: { include: { account: true } } },
        orderBy: { date: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.journalEntry.count({ where }),
    ]);

    return paginatedResponse(entries, total, page, limit);
  } catch (err) {
    return handleServiceError(err);
  }
}

/**
 * POST /api/accounting/entries
 */
export async function POST(req: Request) {
  const permCheck = await requirePermission(req, "accounting_entries", "write");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const modCheck = await assertPlanModuleWriteAllowed(
      user.company_id,
      "accounting_entries",
      { userId: user.id, userRole: user.role }
    );
    if (!modCheck.ok) return modCheck.response;

    const body = await req.json();
    const parsed = CreateJournalEntrySchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const data = parsed.data;
    const entry = await AccountingService.createJournalEntry(
      {
        companyId: user.company_id,
        environment: "live",
        actorType: "user",
        userId: user.id,
      },
      {
        date: new Date(data.date),
        journal: data.journal,
        description: data.description,
        lines: data.lines,
        auto_validate: false,
      }
    );

    return successJson(entry, "Écriture comptable enregistrée en brouillon", 201);
  } catch (err) {
    return handleServiceError(err);
  }
}
