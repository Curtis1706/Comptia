import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { captureError } from "./capture-error";

export type RouteHandler = (
  req: any,
  context?: any
) => Promise<NextResponse | Response> | NextResponse | Response;

/**
 * Normalise l'URL pour obtenir un gabarit de route (ex: /api/invoices/[id])
 * afin de ne pas stocker d'identifiants bruts ni faire exploser la cardinalité des métriques.
 */
export function normalizeRoutePattern(pathname: string): string {
  if (!pathname) return "/";

  let pattern = pathname;

  // Remplace les UUIDs par [id]
  pattern = pattern.replace(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, "[id]");

  // Remplace les cuids par [id]
  pattern = pattern.replace(/\bc[a-z0-9]{24}\b/g, "[id]");

  // Remplace les IDs numériques isolés
  pattern = pattern.replace(/\/(\d+)(\/|$)/g, "/[id]$2");

  return pattern;
}

/**
 * Taux d'échantillonnage des métriques de requête (0.0 à 1.0, défaut 1.0 = 100%).
 */
function shouldSample(): boolean {
  const rateStr = process.env.OBSERVABILITY_SAMPLE_RATE;
  if (!rateStr) return true;
  const rate = parseFloat(rateStr);
  if (isNaN(rate) || rate >= 1.0) return true;
  if (rate <= 0) return false;
  return Math.random() < rate;
}

/**
 * Wrapper de route Next.js Route Handler pour mesurer la latence et enregistrer RequestMetric.
 * Non-bloquant, asynchrone, protégé contre toute défaillance.
 */
export function withObservability(
  handler: RouteHandler,
  routeTemplate?: string
): RouteHandler {
  return async (req: NextRequest, context?: any) => {
    const startTime = performance.now();
    const method = req.method;
    const pathname = req.nextUrl?.pathname || new URL(req.url).pathname;
    const route = routeTemplate || normalizeRoutePattern(pathname);

    let status = 200;
    try {
      const response = await handler(req, context);
      status = response.status || 200;
      return response;
    } catch (err: unknown) {
      status = 500;
      // Capture de l'erreur sans bloquer
      void captureError(err, {
        route,
        http_status: 500,
        source: "withObservability",
      });

      return NextResponse.json(
        {
          success: false,
          data: null,
          error: "Une erreur interne inattendue est survenue.",
        },
        { status: 500 }
      );
    } finally {
      const durationMs = Math.round(performance.now() - startTime);

      // Enregistrement asynchrone de la métrique si échantillonné
      if (shouldSample()) {
        void (async () => {
          try {
            await prisma.requestMetric.create({
              data: {
                route,
                method,
                status,
                duration_ms: durationMs,
              },
            });
          } catch {
            // Ignorer silencieusement tout échec de métrique
          }
        })();
      }
    }
  };
}
