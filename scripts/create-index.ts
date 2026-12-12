import "dotenv/config";
import { prisma } from "../src/lib/prisma";

async function main() {
  await prisma.$executeRawUnsafe(
    'CREATE UNIQUE INDEX IF NOT EXISTS "SubscriptionPayment_external_ref_key" ON "SubscriptionPayment"("external_ref")'
  );
  console.log("Index SubscriptionPayment_external_ref_key created successfully!");
  process.exit(0);
}

main().catch((err) => {
  console.error("Index creation error:", err);
  process.exit(1);
});
