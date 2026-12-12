import { PrismaClient } from "@prisma/client";

const DEFAULT_THRESHOLD_MS = 200;

/**
 * Récupère le seuil de détection des requêtes lentes en ms.
 */
export function getSlowQueryThresholdMs(): number {
  const envVal = process.env.SLOW_QUERY_THRESHOLD_MS;
  if (!envVal) return DEFAULT_THRESHOLD_MS;
  const parsed = parseInt(envVal, 10);
  return isNaN(parsed) || parsed <= 0 ? DEFAULT_THRESHOLD_MS : parsed;
}

/**
 * Crée l'extension Prisma pour intercepter et consigner les requêtes lentes (> 200 ms)
 * dans la table SlowQuery, sans stocker les paramètres sensibles et sans boucle infinie.
 */
export function createSlowQueryExtension(basePrisma: PrismaClient) {
  const thresholdMs = getSlowQueryThresholdMs();

  return basePrisma.$extends({
    name: "slowQueryObservability",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          // Éviter la boucle infinie d'instrumentation sur la table SlowQuery elle-même
          if (model === "SlowQuery" || model === "AppLog") {
            return query(args);
          }

          const start = performance.now();
          try {
            return await query(args);
          } finally {
            const durationMs = Math.round(performance.now() - start);

            if (durationMs >= thresholdMs) {
              // Enregistrement asynchrone sans bloquer la requête appelante
              void (async () => {
                try {
                  // Règle d'or Ceilow : SlowQuery ne stocke JAMAIS les valeurs des paramètres
                  // seulement model, operation, duration_ms
                  await basePrisma.slowQuery.create({
                    data: {
                      model: model || "unknown",
                      operation: operation || "unknown",
                      duration_ms: durationMs,
                    },
                  });
                } catch {
                  // Ignorer tout échec d'écriture de la métrique
                }
              })();
            }
          }
        },
      },
    },
  });
}
