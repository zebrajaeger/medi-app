import { config as loadEnv } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app.js";

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFilePath);
const repoRoot = path.resolve(currentDirectory, "..", "..", "..");

// Reihenfolge: Root-.env laden, danach optional apps/api/.env fuer lokale Overrides.
loadEnv({ path: path.join(repoRoot, ".env") });
loadEnv({ path: path.resolve(currentDirectory, "..", ".env") });

const port = Number(process.env.PORT ?? "3001");
const host = process.env.HOST ?? "0.0.0.0";

const app = buildApp();

async function start(): Promise<void> {
  try {
    await app.listen({ port, host });
    app.log.info(`API listening on http://${host}:${port}`);
  } catch (error) {
    app.log.error(error, "API failed to start");
    process.exit(1);
  }
}

void start();
