import readline from "readline";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import "dotenv/config";

const connectionString =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!connectionString) {
  console.error("❌ ERREUR : DATABASE_URL ou DATABASE_URL_UNPOOLED manquante dans .env");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

function askQuestion(query: string, hide = false): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    if (hide) {
      // Basic masking
      process.stdout.write(query);
      const stdin = process.stdin;
      const oldRawMode = stdin.isRaw;
      if (stdin.setRawMode) stdin.setRawMode(true);
      stdin.resume();

      let input = "";
      const onData = (char: Buffer) => {
        const c = char.toString("utf8");
        if (c === "\n" || c === "\r" || c === "\u0004") {
          stdin.removeListener("data", onData);
          if (stdin.setRawMode) stdin.setRawMode(oldRawMode || false);
          stdin.pause();
          console.log("");
          rl.close();
          resolve(input.trim());
        } else if (c === "\u0003") {
          process.exit(0);
        } else if (c === "\b" || c === "\x7f") {
          if (input.length > 0) {
            input = input.slice(0, -1);
            process.stdout.write("\b \b");
          }
        } else {
          input += c;
          process.stdout.write("*");
        }
      };
      stdin.on("data", onData);
    } else {
      rl.question(query, (answer) => {
        rl.close();
        resolve(answer.trim());
      });
    }
  });
}

async function main() {
  console.log("\n========================================================");
  console.log("🛡️  CEILOW — CRÉATION DU PREMIER SUPER-ADMINISTRATEUR");
  console.log("========================================================\n");

  const existingSuperAdmins = await prisma.adminUser.count({
    where: { role: "super_admin" },
  });

  if (existingSuperAdmins > 0) {
    console.warn(`⚠️  Attention : ${existingSuperAdmins} compte(s) super_admin existe(nt) déjà en base.`);
    const confirm = await askQuestion("Souhaitez-vous vraiment créer un compte super_admin supplémentaire ? (oui/non) : ");
    if (confirm.toLowerCase() !== "oui" && confirm.toLowerCase() !== "o") {
      console.log("Annulation de l'opération.");
      process.exit(0);
    }
  }

  const name = await askQuestion("Nom et prénom de l'administrateur : ");
  if (!name || name.length < 2) {
    console.error("❌ Le nom doit comporter au moins 2 caractères.");
    process.exit(1);
  }

  const email = (await askQuestion("Adresse email officielle : ")).toLowerCase();
  if (!email.includes("@") || !email.includes(".")) {
    console.error("❌ Adresse email invalide.");
    process.exit(1);
  }

  const existing = await prisma.adminUser.findUnique({
    where: { email },
  });

  if (existing) {
    console.error(`❌ Un compte administrateur avec l'email '${email}' existe déjà.`);
    process.exit(1);
  }

  console.log("\nPolitique de mot de passe : minimum 14 caractères, majuscules, minuscules, chiffres.");
  const password = await askQuestion("Mot de passe sécurisé : ", true);

  if (password.length < 14) {
    console.error("❌ Le mot de passe doit comporter au moins 14 caractères.");
    process.exit(1);
  }

  const passwordConfirm = await askQuestion("Confirmez le mot de passe : ", true);

  if (password !== passwordConfirm) {
    console.error("❌ Les mots de passe ne correspondent pas.");
    process.exit(1);
  }

  console.log("\nHachage du mot de passe avec bcrypt (coût 12)...");
  const hashedPassword = await bcrypt.hash(password, 12);

  const admin = await prisma.adminUser.create({
    data: {
      name,
      email,
      password: hashedPassword,
      role: "super_admin",
      is_active: true,
      two_factor_enabled: false,
    },
  });

  console.log("\n========================================================");
  console.log("✅ COMPTE SUPER-ADMIN CRÉÉ AVEC SUCCÈS !");
  console.log("========================================================");
  console.log(`- ID : ${admin.id}`);
  console.log(`- Nom : ${admin.name}`);
  console.log(`- Email : ${admin.email}`);
  console.log(`- Rôle : ${admin.role}`);
  console.log(`- Statut 2FA : En attente d'enrôlement initial`);
  console.log("\n👉 Prochaine étape : connectez-vous sur http://localhost:3000/admin/login");
  console.log("   pour scanner le code QR et activer la double authentification (2FA).\n");

  await pool.end();
}

main().catch((err) => {
  console.error("❌ Erreur imprévue :", err);
  process.exit(1);
});
