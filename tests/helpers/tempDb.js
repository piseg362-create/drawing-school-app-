import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DB_PATH = path.resolve(__dirname, "../../resources/prod-empty.db");

/**
 * Copies the clean production schema DB to a unique temp path and points
 * DATABASE_PATH at it before database.js is imported.
 */
export function setupTempDatabase(prefix = "school-desk-test-") {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dbPath = path.join(tempDir, "test.db");
  fs.copyFileSync(TEMPLATE_DB_PATH, dbPath);
  process.env.DATABASE_PATH = dbPath;

  return {
    dbPath,
    cleanup() {
      fs.rmSync(tempDir, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 50,
      });
    },
  };
}
