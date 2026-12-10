import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { generatePrefixedToken, hashApiKey } from "../src/lib/crypto";
import { API_V1_PRESETS } from "../src/lib/validators/api-v1";

function parseArgs(argv: string[]) {
  const out: Record<string, string> = {};
  const positionals: string[] = [];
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
    } else {
      positionals.push(arg);
    }
  }
  return { command: positionals[0] || "help", args: out };
}

async function main() {
  const { command, args } = parseArgs(process.argv.slice(2));

  if (command === "create-partner") {
    const name = args.name;
    const slug = args.slug;
    const ownerEmail = args["owner-email"] || args.email;
    const redirectUri = args["redirect-uri"];

    if (!name || !slug || !ownerEmail || !redirectUri) {
      console.error(
        "Usage: npx tsx scripts/manage-partner-app.ts create-partner --name \"Mon ERP\" --slug mon-erp --owner-email tech@erp.bj --redirect-uri https://erp.bj/callback [--verified true]"
      );
      process.exit(1);
    }

    const clientId = generatePrefixedToken("clw_app_", 12);
    const rawSecret = generatePrefixedToken("clw_psec_", 24);
    const secretHash = hashApiKey(rawSecret);

    const app = await prisma.partnerApp.create({
      data: {
        name,
        slug,
        owner_email: ownerEmail,
        client_id: clientId,
        client_secret_hash: secretHash,
        redirect_uris: redirectUri.split(",").map((u) => u.trim()),
        default_scopes: [...API_V1_PRESETS.pos],
        is_active: true,
        is_verified: args.verified === "true",
      },
    });

    console.log("\n=== PARTNER APP CREEE ===");
    console.log(`ID         : ${app.id}`);
    console.log(`Nom / Slug : ${app.name} (${app.slug})`);
    console.log(`Verified   : ${app.is_verified}`);
    console.log(`client_id  : ${app.client_id}`);
    console.log(`client_secret (affichage unique) : ${rawSecret}`);
    console.log("=========================\n");
    return;
  }

  if (command === "verify-partner") {
    const slug = args.slug;
    const verified = args.verified !== "false";
    if (!slug) {
      console.error("Usage: npx tsx scripts/manage-partner-app.ts verify-partner --slug mon-erp [--verified true|false]");
      process.exit(1);
    }
    const updated = await prisma.partnerApp.update({
      where: { slug },
      data: { is_verified: verified },
    });
    console.log(`PartnerApp ${updated.slug} -> is_verified=${updated.is_verified}`);
    return;
  }

  if (command === "toggle-partner") {
    const slug = args.slug;
    const active = args.active !== "false";
    if (!slug) {
      console.error("Usage: npx tsx scripts/manage-partner-app.ts toggle-partner --slug mon-erp [--active true|false]");
      process.exit(1);
    }
    const updated = await prisma.partnerApp.update({
      where: { slug },
      data: { is_active: active },
    });
    console.log(`PartnerApp ${updated.slug} -> is_active=${updated.is_active}`);
    return;
  }

  if (command === "suspend-company") {
    const companyId = args["company-id"];
    const suspended = args.suspended !== "false";
    const reason = args.reason || (suspended ? "Suspension administrative API" : null);
    if (!companyId) {
      console.error("Usage: npx tsx scripts/manage-partner-app.ts suspend-company --company-id <id> [--suspended true|false] [--reason \"...\"]");
      process.exit(1);
    }
    const updated = await prisma.company.update({
      where: { id: companyId },
      data: {
        is_suspended: suspended,
        suspended_at: suspended ? new Date() : null,
        suspended_reason: reason,
      },
      select: { id: true, name: true, is_suspended: true, suspended_reason: true },
    });
    console.log("Statut entreprise mis a jour :", updated);
    return;
  }

  console.log(
    "Commandes : create-partner | verify-partner | toggle-partner | suspend-company"
  );
}

main()
  .catch((err) => {
    console.error("Erreur CLI manage-partner-app:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
