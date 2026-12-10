import { z } from "zod";
import { requireSettingsOwnerOrAdmin } from "@/lib/require-settings-admin";
import { successJson, zodErrorResponse, handleServiceError } from "@/lib/api-response";
import { V1WebhookCreateSchema } from "@/lib/validators/api-v1";
import { WebhookOutboxService } from "@/lib/services/webhook-outbox.service";
import { getOrCreateSandboxCompany } from "@/lib/services/sandbox-provisioner.service";
import { logAction } from "@/lib/audit";

const SettingsWebhookBodySchema = V1WebhookCreateSchema.extend({
  environment: z.enum(["test", "live"]).default("live"),
});

export async function GET(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const { searchParams } = new URL(req.url);
    const environment = (searchParams.get("environment") || "live") as "test" | "live";

    const targetCompanyId =
      environment === "test"
        ? (await getOrCreateSandboxCompany(user.company_id)).id
        : user.company_id;

    const endpoints = await WebhookOutboxService.listEndpoints(targetCompanyId, environment);
    return successJson(endpoints);
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function POST(req: Request) {
  const check = await requireSettingsOwnerOrAdmin(req);
  if (!check.ok) return check.response;
  const { user } = check;

  try {
    const body = await req.json();
    const parsed = SettingsWebhookBodySchema.safeParse(body);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    const targetCompanyId =
      parsed.data.environment === "test"
        ? (await getOrCreateSandboxCompany(user.company_id)).id
        : user.company_id;

    const created = await WebhookOutboxService.createEndpoint({
      companyId: targetCompanyId,
      environment: parsed.data.environment,
      url: parsed.data.url,
      events: parsed.data.events,
      description: parsed.data.description,
    });

    await logAction({
      company_id: user.company_id,
      user_id: user.id,
      action: "CREATE",
      resource: "WebhookEndpoint",
      resource_id: created.endpoint.id,
      new_data: {
        environment: parsed.data.environment,
        url: created.endpoint.url,
        events: created.endpoint.events,
      },
    });

    return successJson(
      {
        endpoint: created.endpoint,
        signing_secret: created.secret,
      },
      "Endpoint webhook cree. Copiez le secret HMAC maintenant : il ne sera plus affiche.",
      201
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
