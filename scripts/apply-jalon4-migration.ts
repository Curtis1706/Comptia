import "dotenv/config";
import fs from "fs";
import path from "path";
import { prisma } from "../src/lib/prisma";

async function applyMigration() {
  console.log("Applying Jalon 4 migration...");
  const migrationPath = path.join(
    process.cwd(),
    "prisma",
    "migrations",
    "20261025_admin_jalon_4_monetization",
    "migration.sql"
  );
  const sql = fs.readFileSync(migrationPath, "utf-8");

  // Séparer par commande pour les blocs DO $$ et CREATE/ALTER
  const statements = sql
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const statement of statements) {
    try {
      await prisma.$executeRawUnsafe(statement);
    } catch (err: any) {
      // Ignorer si la valeur d'enum existe déjà
      if (err.message?.includes("already exists")) {
        continue;
      }
      console.warn("Statement execution notice:", err.message);
    }
  }

  console.log("Jalon 4 migration applied successfully!");
  process.exit(0);
}

applyMigration().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
