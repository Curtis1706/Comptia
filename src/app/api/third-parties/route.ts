import { requirePermission } from "@/lib/require-permission";
import {
  successJson,
  paginatedResponse,
  zodErrorResponse,
  handleServiceError,
} from "@/lib/api-response";
import { CreateThirdPartySchema, PaginationSchema } from "@/lib/validators";
import { ThirdPartyService } from "@/lib/services/third-party.service";

/** GET /api/third-parties */
export async function GET(req: Request) {
  const permCheck = await requirePermission(req, "third_parties", "read");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const { searchParams } = new URL(req.url);
    const pag = PaginationSchema.parse({
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });
    const type = searchParams.get("type") as "client" | "supplier" | null;
    const search = searchParams.get("search") ?? undefined;

    const { items, total } = await ThirdPartyService.list({
      companyId: user.company_id,
      page: pag.page,
      limit: pag.limit,
      type: type || undefined,
      search,
      includeBalances: true,
    });

    return paginatedResponse(items, total, pag.page, pag.limit);
  } catch (err) {
    return handleServiceError(err);
  }
}

/** POST /api/third-parties */
export async function POST(req: Request) {
  const permCheck = await requirePermission(req, "third_parties", "write");
  if (!permCheck.ok) return permCheck.response;
  const { user } = permCheck;

  try {
    const body = await req.json();
    const parsed = CreateThirdPartySchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const { thirdParty } = await ThirdPartyService.createOrUpsert(
      {
        companyId: user.company_id,
        actorType: "user",
        userId: user.id,
      },
      parsed.data
    );

    return successJson(thirdParty, "Tiers créé", 201);
  } catch (err) {
    return handleServiceError(err);
  }
}
