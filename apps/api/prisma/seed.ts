import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/services/passwordService.js";
import { seedRequiredData, seedSampleData } from "../src/services/seedService.js";

function isSampleEnabled(argv: string[]): boolean {
  if (argv.includes("--with-sample")) {
    return true;
  }

  return (process.env.ENABLE_SAMPLE_DATA ?? "false").toLowerCase() === "true";
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  const sampleEnabled = isSampleEnabled(process.argv.slice(2));
  const seedUsername = process.env.SEED_USERNAME ?? "owner";
  const seedPassword = process.env.SEED_PASSWORD;
  let seedPasswordHash = process.env.SEED_PASSWORD_HASH;

  if (seedPassword) {
    seedPasswordHash = await hashPassword(seedPassword);
  }

  if (!seedPasswordHash) {
    seedPasswordHash = await hashPassword("change-me");
    console.warn(
      "[seed] Hinweis: Kein Seed-Passwort gesetzt. Temporaerer Hash fuer Passwort 'change-me' wird verwendet.",
    );
  }

  try {
    const required = await seedRequiredData(prisma, {
      username: seedUsername,
      passwordHash: seedPasswordHash,
    });

    const sample = await seedSampleData(prisma, {
      userId: required.userId,
      enabled: sampleEnabled,
    });

    console.info(
      `[seed] User=${required.username} Kataloge=${required.requiredCatalogItems} Beispielwerte=${sample.sampleReadings} Beispielereignisse=${sample.sampleEvents}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main();
