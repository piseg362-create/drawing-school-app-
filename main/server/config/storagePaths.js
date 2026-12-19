import fs from "fs";
import os from "os";
import path from "path";
import { createRequire } from "module";

function getElectronApp() {
  if (!process.versions?.electron) {
    return null;
  }
  try {
    const electron = createRequire(import.meta.url)("electron");
    return typeof electron === "object" && electron !== null
      ? electron.app || electron.default?.app || null
      : null;
  } catch {
    return null;
  }
}

export function isProductionRuntime() {
  const electronApp = getElectronApp();
  return (
    process.env.NODE_ENV === "production" ||
    Boolean(electronApp && electronApp.isPackaged)
  );
}

/**
 * Returns a user-visible external storage root outside the project repository
 * (e.g. ~/SchoolDeskData).
 */
export function getExternalDataRoot() {
  if (process.env.SCHOOL_DESK_DATA_DIR) {
    return path.resolve(process.env.SCHOOL_DESK_DATA_DIR);
  }

  return path.join(os.homedir(), "SchoolDeskData");
}

export function getUserDataRoot() {
  if (process.env.USER_DATA_DIR) {
    return path.resolve(process.env.USER_DATA_DIR);
  }
  const electronApp = getElectronApp();
  if (electronApp && typeof electronApp.getPath === "function") {
    try {
      return electronApp.getPath("userData");
    } catch {
      // Fall through
    }
  }
  return getExternalDataRoot();
}

/**
 * Resolves the live SQLite database path outside the project folder:
 * - Development: ~/Documents/SchoolDeskData/database/dev.db
 * - Production:  <userData>/database/dev.db
 */
export function resolveDatabasePath() {
  if (process.env.DATABASE_PATH) {
    return path.resolve(process.env.DATABASE_PATH);
  }

  const baseRoot = isProductionRuntime()
    ? getUserDataRoot()
    : getExternalDataRoot();

  return path.join(baseRoot, "database", "dev.db");
}

/**
 * Resolves the default structured backups root outside the project folder:
 * ~/Documents/SchoolDeskData/backups
 */
export function resolveDefaultBackupDir() {
  if (process.env.BACKUP_DIR) {
    return path.resolve(process.env.BACKUP_DIR);
  }
  if (process.env.DEFAULT_BACKUP_DIR) {
    return path.resolve(process.env.DEFAULT_BACKUP_DIR);
  }
  return path.join(getExternalDataRoot(), "backups");
}

/**
 * Resolves the backup settings JSON path outside the project folder:
 * - Development: ~/Documents/SchoolDeskData/config/backup-settings.json
 * - Production:  <userData>/config/backup-settings.json
 */
export function resolveBackupSettingsPath() {
  if (process.env.BACKUP_SETTINGS_PATH) {
    return path.resolve(process.env.BACKUP_SETTINGS_PATH);
  }
  const baseRoot = isProductionRuntime()
    ? getUserDataRoot()
    : getExternalDataRoot();
  return path.join(baseRoot, "config", "backup-settings.json");
}

/**
 * Ensures the external database folder exists and seeds the database once from
 * an existing legacy/project database or clean template if not already present.
 */
export function ensureDatabaseFileReady(destPath = resolveDatabasePath(), extraCandidatePaths = []) {
  const dbDir = path.dirname(destPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  if (fs.existsSync(destPath)) {
    return destPath;
  }

  const electronApp = getElectronApp();
  const userDataDir =
    electronApp && typeof electronApp.getPath === "function"
      ? electronApp.getPath("userData")
      : null;

  const candidatePaths = isProductionRuntime()
    ? [
        userDataDir ? path.join(userDataDir, "dev.db") : null,
        ...extraCandidatePaths,
        process.resourcesPath ? path.join(process.resourcesPath, "dev.db") : null,
        process.resourcesPath ? path.join(process.resourcesPath, "prod-empty.db") : null,
        process.resourcesPath
          ? path.join(process.resourcesPath, "app.asar.unpacked", "dev.db")
          : null,
        path.join(process.cwd(), "dev.db"),
        path.join(process.cwd(), "resources", "prod-empty.db"),
      ].filter(Boolean)
    : [
        path.join(process.cwd(), "dev.db"),
        ...extraCandidatePaths,
        path.join(process.cwd(), "resources", "prod-empty.db"),
        userDataDir ? path.join(userDataDir, "dev.db") : null,
      ].filter(Boolean);

  const srcPath = candidatePaths.find(
    (candidate) =>
      path.resolve(candidate) !== path.resolve(destPath) &&
      fs.existsSync(candidate) &&
      fs.statSync(candidate).size > 0
  );

  if (srcPath) {
    fs.copyFileSync(srcPath, destPath);
    console.log(`[storage] Initialized external database from ${srcPath} -> ${destPath}`);
  }

  return destPath;
}
