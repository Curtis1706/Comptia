import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { generatePrefixedToken, hashApiKey } from "../src/lib/crypto";
import { API_V1_PRESETS, type ApiPreset } from "../src/lib/validators/api-v1";
import { getOrCreateSandboxCompany } from "../src/lib/services/sandbox-provisioner.service";
import { logAction } from "../src/lib/audit";

function parseArgs(argv: string[]) {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const [k, v] = arg.slice(2).split("=");
      if (v !== undefined) {
        out[k] = v;
      } else if (argv[i + 1] && !argv[i + 1].startsWith("--")) {
        out[k] = argv[++i];
      } else {
        out[k] = "true";
      }
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const companyId = args["company-id"] || args.companyId;
  const environment = (args.env || args.environment || "test") as "test" | "live";
  const name = args.name || `Cle pilote (${environment})`;
  const preset = (args.preset || "pos") as Exclude<ApiPreset, "custom">;
  const expiresDays = args["expires-days"] ? Number(args["expires-days"]) : undefined;

  if (!companyId) {
    console.error(
      "Usage: npx tsx scripts/create-api-key.ts --company-id <id> --env test|live --name \"POS Kilimandjaro\" --preset pos|erp_full|invoicing_only|read_only [--expires-days 365]"
    );
    process.exit(1);
  }

  if (environment !== "test" && environment !== "live") {
    console.error("Erreur: --env doit etre 'test' ou 'live'");
    process.exit(1);
  }

  const scopes = API_V1_PRESETS[preset];
  if (!scopes) {
    console.error(`Erreur: preset inconnu '${preset}'. Valeurs: pos, erp_full, invoicing_only, read_only`);
    process.exit(1);
  }

  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company || company.is_sandbox_tenant) {
    console.error(`Erreur: entreprise reelle introuvable pour id='${companyId}'`);
    process.exit(1);
  }

  if (environment === "live") {
    if (!/^\d{13}$/.test(company.ifu)) {
      console.error("Erreur: un IFU valide (13 chiffres) est requis pour emettre une cle Live.");
      process.exit(1);
    }
    if (!company.mecef_verified_at && args["force-unverified"] !== "true") {
      console.error(
        "Erreur: e-MECeF non verifie pour cette entreprise (mecef_verified_at null). Testez la connexion DGI dans Parametres > e-MECeF d'abord."
      );
      process.exit(1);
    }
  }

  const targetCompany =
    environment === "test" ? await getOrCreateSandboxCompany(company.id) : company;

  const rawKey = generatePrefixedToken(environment === "live" ? "clw_live_" : "clw_test_", 24);
  const prefix = rawKey.slice(0, 17);
  const keyHash = hashApiKey(rawKey);
  const expiresAt =
    expiresDays && Number.isFinite(expiresDays) && expiresDays > 0
      ? new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000)
      : null;

  const created = await prisma.apiKey.create({
    data: {
      company_id: company.id,
      target_company_id: targetCompany.id,
      name,
      prefix,
      key_hash: keyHash,
      environment,
      preset,
      scopes: [...scopes],
      rate_limit_rpm: environment === "live" ? 240 : 120,
      expires_at: expiresAt,
    },
  });

  await logAction({
    company_id: company.id,
    actor_type: "system",
    api_key_id: created.id,
    action: "CREATE",
    resource: "ApiKey",
    resource_id: created.id,
    new_data: {
      name: created.name,
      environment: created.environment,
      preset: created.preset,
      target_company_id: created.target_company_id,
    },
  });

  console.log("\n=== CLE API CEILOW CREEE ===");
  console.log(`Entreprise      : ${company.name} (${company.id})`);
  console.log(`Cible effective : ${targetCompany.id} (${environment})`);
  console.log(`ID Cle          : ${created.id}`);
  console.log(`Preset / Scopes : ${preset} (${scopes.join(", ")})`);
  console.log(`Expiration      : ${expiresAt ? expiresAt.toISOString() : "Aucune (illimitee par defaut)"}`);
  console.log(`CLE SECRETE (affichage unique - conservez-la en lieu sur) :`);
  console.log(rawKey);
  console.log("============================\n");
}

main()
  .catch((err) => {
    console.error("Erreur fatale creation cle API:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
