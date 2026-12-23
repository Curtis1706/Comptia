import React, { Suspense } from "react";
import { buildOpenApiSpec } from "@/lib/openapi";
import type { OpenApiPathItem } from "@/components/features/developers/DeveloperGuideInteractive";
import { DeveloperDocsShell } from "@/components/features/developers/DeveloperDocsShell";
import { Skeleton } from "@/components/ui/skeleton";

export default function DevelopersPage() {
  const spec = buildOpenApiSpec("https://ceilow.com");

  const pathItems: OpenApiPathItem[] = Object.entries(spec.paths).map(
    ([routePath, methods]) => ({
      path: routePath,
      operations: Object.entries(methods as Record<string, any>).map(([method, op]) => {
        const params: Array<{ $ref?: string; name?: string }> = op.parameters || [];
        const hasIdempotency = params.some(
          (p) => p.$ref?.includes("IdempotencyKey") || p.name === "Idempotency-Key"
        );
        return {
          method,
          summary: op.summary || "",
          tags: op.tags || ["API v1"],
          hasIdempotency,
        };
      }),
    })
  );

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background p-6 space-y-4 max-w-6xl mx-auto">
          <Skeleton className="h-12 w-full" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Skeleton className="h-96 lg:col-span-3" />
            <Skeleton className="h-96 lg:col-span-9" />
          </div>
        </div>
      }
    >
      <DeveloperDocsShell openApiVersion={spec.openapi} pathItems={pathItems} />
    </Suspense>
  );
}
