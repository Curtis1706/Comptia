import { withApiV1Handler } from "@/lib/api-v1-auth";
import { apiV1Error, apiV1Success, zodIssuesToV1Errors } from "@/lib/api-v1-response";
import { V1WebhookCreateSchema } from "@/lib/validators/api-v1";
import { WebhookOutboxService } from "@/lib/services/webhook-outbox.service";

export async function GET(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["webhooks:read"], routeName: "/api/v1/webhooks" },
    async (ctx) => {
      const endpoints = await WebhookOutboxService.listEndpoints(
        ctx.companyId,
        ctx.environment
      );
      return apiV1Success(endpoints, { requestId: ctx.requestId });
    }
  );
}

export async function POST(req: Request) {
  return withApiV1Handler(
    req,
    { requiredScopes: ["webhooks:write"], routeName: "/api/v1/webhooks" },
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

      const parsed = V1WebhookCreateSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error({
          error: "Configuration webhook invalide",
          error_code: "VALIDATION_ERROR",
          status: 422,
          request_id: ctx.requestId,
          errors: zodIssuesToV1Errors(parsed.error),
        });
      }

      const created = await WebhookOutboxService.createEndpoint({
        companyId: ctx.companyId,
        environment: ctx.environment,
        url: parsed.data.url,
        events: parsed.data.events,
        description: parsed.data.description,
      });

      return apiV1Success(
        {
          ...created.endpoint,
          signing_secret: created.secret,
        },
        { status: 201, requestId: ctx.requestId }
      );
    }
  );
}
