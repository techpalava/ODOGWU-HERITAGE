import "dotenv/config";
import { pathToFileURL } from "node:url";
import type { Firestore } from "firebase-admin/firestore";
import { getProjectBoundAdminServices } from "../server/firebaseAdmin.js";
import {
  migrateLegacyPins,
  type LegacyPinMigrationSummary,
} from "../server/customerAuth.js";

/**
 * Audits or migrates any remaining customer documents that hold a legacy
 * plaintext `passcode` field into scrypt `passcodeHash` and deletes `passcode`.
 *
 * Dry run by default (reads only, prints counts only — never emails or PINs):
 *   npm run auth:migrate-legacy-pins -- --project=<projectId>
 * Apply (writes):
 *   npm run auth:migrate-legacy-pins -- --project=<projectId> --apply --confirm-project=<projectId>
 */
export async function runLegacyPinMigration(
  db: Firestore,
  options: { apply: boolean; log: (message: string) => void },
): Promise<LegacyPinMigrationSummary> {
  const summary = await migrateLegacyPins(db, { apply: options.apply });
  options.log(`Customers with plaintext passcode field scanned: ${summary.scanned}`);
  options.log(`Customers needing plaintext-to-scrypt hash migration: ${summary.migrated}`);
  options.log(`Customers with stale plaintext passcode alongside hash: ${summary.cleanedStale}`);
  if (!options.apply) {
    options.log("Dry run: nothing was written.");
  } else {
    options.log(
      `Migrated ${summary.migrated} and cleaned ${summary.cleanedStale} customer documents.`,
    );
  }
  return summary;
}

function readOption(argv: string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  return argv.find((argument) => argument.startsWith(prefix))?.slice(prefix.length);
}

async function main(argv: string[]) {
  const projectId = readOption(argv, "project");
  if (!projectId) {
    throw new Error(
      "Usage: npm run auth:migrate-legacy-pins -- --project=<projectId> [--apply --confirm-project=<projectId>]",
    );
  }
  const apply = argv.includes("--apply");
  if (apply && readOption(argv, "confirm-project") !== projectId) {
    throw new Error("--apply requires --confirm-project=<same projectId>.");
  }
  const { db } = getProjectBoundAdminServices(projectId);
  await runLegacyPinMigration(db, { apply, log: console.log });
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
