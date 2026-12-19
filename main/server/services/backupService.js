import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import {
  resolveBackupSettingsPath,
  resolveDatabasePath,
  resolveDefaultBackupDir,
} from "../config/storagePaths.js";

const SQLITE_MAGIC_HEADER = Buffer.from("SQLite format 3\0", "utf8");
const BACKUP_SUBFOLDERS = {
  auto: "auto",
  manual: "manual",
  "pre-restore": "pre-restore",
};
const CORE_EXPECTED_TABLES = new Set([
  "SchoolSetUp",
  "Student",
  "Instructor",
  "Car",
  "Package",
  "DemoStatus",
  "SetupChecklist",
  "_prisma_migrations",
]);

export const DEFAULT_BACKUP_SETTINGS = {
  autoBackupEnabled: true,
  autoBackupIntervalHours: 24,
  maxBackups: 10,
  customBackupDir: "",
  reminderEnabled: true,
  reminderIntervalDays: 7,
  lastBackupAt: null,
  lastAutoBackupAt: null,
  lastManualBackupAt: null,
  lastCustomBackupError: null,
  lastReminderNotifiedDate: null,
  snoozedUntil: null,
};

function clampInt(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function formatTimestampForFilename(date = new Date()) {
  const pad = (n, len = 2) => String(n).padStart(len, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-") +
    "_" +
    [
      pad(date.getHours()),
      pad(date.getMinutes()),
      pad(date.getSeconds()),
    ].join("-") +
    `-${pad(date.getMilliseconds(), 3)}`;
}

export function getDbPath() {
  return resolveDatabasePath();
}

export function getDefaultBackupDir() {
  return resolveDefaultBackupDir();
}

export function getActiveBackupDir(settings = readBackupSettings()) {
  if (settings.customBackupDir) {
    return path.resolve(settings.customBackupDir);
  }
  return getDefaultBackupDir();
}

export function getBackupSubfolderPath(rootDir, reason = "manual") {
  const folder = BACKUP_SUBFOLDERS[reason] || BACKUP_SUBFOLDERS.manual;
  return path.join(path.resolve(rootDir), folder);
}

export function ensureBackupStructure(rootDir) {
  ensureDirExists(rootDir);
  for (const sub of Object.values(BACKUP_SUBFOLDERS)) {
    ensureDirExists(path.join(rootDir, sub));
  }
}

export function resolveLocalBackupPath(filename) {
  const safeFilename = path.basename(String(filename || "").trim());
  if (!safeFilename || safeFilename !== String(filename || "").trim() || !safeFilename.endsWith(".db")) {
    return null;
  }
  const activeDir = getActiveBackupDir();
  const defaultDir = getDefaultBackupDir();
  const roots = activeDir === defaultDir ? [defaultDir] : [activeDir, defaultDir];
  const candidates = [];
  for (const root of roots) {
    for (const sub of Object.values(BACKUP_SUBFOLDERS)) {
      candidates.push(path.join(root, sub, safeFilename));
    }
    candidates.push(path.join(root, safeFilename));
  }
  return candidates.find((p) => fs.existsSync(p)) || null;
}

export function getSettingsPath() {
  return resolveBackupSettingsPath();
}

export function ensureDirExists(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function readBackupSettings() {
  const settingsPath = getSettingsPath();
  try {
    if (!fs.existsSync(settingsPath)) {
      return { ...DEFAULT_BACKUP_SETTINGS };
    }
    const raw = fs.readFileSync(settingsPath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return { ...DEFAULT_BACKUP_SETTINGS };
    }
    return {
      ...DEFAULT_BACKUP_SETTINGS,
      ...parsed,
      autoBackupEnabled:
        parsed.autoBackupEnabled !== undefined
          ? Boolean(parsed.autoBackupEnabled)
          : DEFAULT_BACKUP_SETTINGS.autoBackupEnabled,
      reminderEnabled:
        parsed.reminderEnabled !== undefined
          ? Boolean(parsed.reminderEnabled)
          : DEFAULT_BACKUP_SETTINGS.reminderEnabled,
      autoBackupIntervalHours: clampInt(
        parsed.autoBackupIntervalHours,
        DEFAULT_BACKUP_SETTINGS.autoBackupIntervalHours,
        1,
        168
      ),
      maxBackups: clampInt(
        parsed.maxBackups,
        DEFAULT_BACKUP_SETTINGS.maxBackups,
        3,
        50
      ),
      reminderIntervalDays: clampInt(
        parsed.reminderIntervalDays,
        DEFAULT_BACKUP_SETTINGS.reminderIntervalDays,
        1,
        90
      ),
      customBackupDir:
        typeof parsed.customBackupDir === "string"
          ? parsed.customBackupDir.trim()
          : "",
    };
  } catch (err) {
    console.warn("[backupService] Failed to read backup settings:", err.message);
    return { ...DEFAULT_BACKUP_SETTINGS };
  }
}

export function writeBackupSettings(nextSettings) {
  const settingsPath = getSettingsPath();
  ensureDirExists(path.dirname(settingsPath));
  const tmpPath = `${settingsPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(nextSettings, null, 2), "utf8");
  fs.renameSync(tmpPath, settingsPath);
  return nextSettings;
}

export function updateBackupSettings(patch = {}) {
  const current = readBackupSettings();
  const next = { ...current };

  if (patch.autoBackupEnabled !== undefined) {
    next.autoBackupEnabled = Boolean(patch.autoBackupEnabled);
  }
  if (patch.autoBackupIntervalHours !== undefined) {
    next.autoBackupIntervalHours = clampInt(
      patch.autoBackupIntervalHours,
      current.autoBackupIntervalHours,
      1,
      168
    );
  }
  if (patch.maxBackups !== undefined) {
    next.maxBackups = clampInt(patch.maxBackups, current.maxBackups, 3, 50);
  }
  if (patch.reminderEnabled !== undefined) {
    next.reminderEnabled = Boolean(patch.reminderEnabled);
  }
  if (patch.reminderIntervalDays !== undefined) {
    next.reminderIntervalDays = clampInt(
      patch.reminderIntervalDays,
      current.reminderIntervalDays,
      1,
      90
    );
  }
  if (patch.customBackupDir !== undefined) {
    const trimmed = String(patch.customBackupDir || "").trim();
    if (trimmed) {
      const resolved = path.resolve(trimmed);
      ensureDirExists(resolved);
      next.customBackupDir = resolved;
      next.lastCustomBackupError = null;
    } else {
      next.customBackupDir = "";
      next.lastCustomBackupError = null;
    }
  }
  if (patch.lastBackupAt !== undefined) next.lastBackupAt = patch.lastBackupAt;
  if (patch.lastAutoBackupAt !== undefined) next.lastAutoBackupAt = patch.lastAutoBackupAt;
  if (patch.lastManualBackupAt !== undefined) next.lastManualBackupAt = patch.lastManualBackupAt;
  if (patch.lastCustomBackupError !== undefined) {
    next.lastCustomBackupError = patch.lastCustomBackupError;
  }
  if (patch.lastReminderNotifiedDate !== undefined) {
    next.lastReminderNotifiedDate = patch.lastReminderNotifiedDate;
  }
  if (patch.snoozedUntil !== undefined) next.snoozedUntil = patch.snoozedUntil;

  return writeBackupSettings(next);
}

/**
 * Uses SQLite's native online backup API to create an atomic, consistent snapshot
 * of the live database without risking partial writes or WAL drift.
 */
export async function createDatabaseSnapshot(destFilePath, sourceDbPath = getDbPath()) {
  if (!fs.existsSync(sourceDbPath)) {
    throw new Error(`Database file not found at ${sourceDbPath}`);
  }

  ensureDirExists(path.dirname(destFilePath));
  const tmpDestPath = `${destFilePath}.tmp`;
  if (fs.existsSync(tmpDestPath)) {
    fs.unlinkSync(tmpDestPath);
  }

  const db = new Database(sourceDbPath, { readonly: true, fileMustExist: true });
  try {
    await db.backup(tmpDestPath);
  } finally {
    db.close();
  }

  fs.renameSync(tmpDestPath, destFilePath);
  const stat = fs.statSync(destFilePath);
  return {
    path: destFilePath,
    filename: path.basename(destFilePath),
    sizeBytes: stat.size,
    createdAt: stat.mtime.toISOString(),
  };
}

function classifyBackupFilename(filename) {
  if (filename.startsWith("school-desk-pre-restore-")) return "pre-restore";
  if (filename.startsWith("school-desk-auto-")) return "auto";
  if (filename.startsWith("school-desk-manual-")) return "manual";
  return "other";
}

function collectBackupFilesInRoot(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return [];

  const scanTargets = [
    ...Object.values(BACKUP_SUBFOLDERS).map((sub) => ({
      dir: path.join(dirPath, sub),
      subfolder: sub,
    })),
    { dir: dirPath, subfolder: null },
  ];

  const found = [];
  for (const { dir, subfolder } of scanTargets) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".db")) continue;
      const fullPath = path.join(dir, entry.name);
      const stat = fs.statSync(fullPath);
      found.push({
        name: entry.name,
        fullPath,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
        mtimeMs: stat.mtimeMs,
        type: classifyBackupFilename(entry.name),
        subfolder: subfolder || BACKUP_SUBFOLDERS[classifyBackupFilename(entry.name)] || "manual",
      });
    }
  }
  return found;
}

export function pruneOldBackups(dirPath, maxBackups = 10, maxPreRestore = 5) {
  if (!dirPath || !fs.existsSync(dirPath)) return [];

  const entries = collectBackupFilesInRoot(dirPath).sort(
    (a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name)
  );

  const regular = entries.filter((e) => e.type === "auto" || e.type === "manual");
  const preRestore = entries.filter((e) => e.type === "pre-restore");
  const removed = [];

  for (const stale of regular.slice(Math.max(1, maxBackups))) {
    try {
      fs.unlinkSync(stale.fullPath);
      removed.push(stale.name);
    } catch (err) {
      console.warn(`[backupService] Failed to prune ${stale.name}:`, err.message);
    }
  }

  for (const stalePre of preRestore.slice(Math.max(1, maxPreRestore))) {
    try {
      fs.unlinkSync(stalePre.fullPath);
      removed.push(stalePre.name);
    } catch (err) {
      console.warn(`[backupService] Failed to prune ${stalePre.name}:`, err.message);
    }
  }

  return removed;
}

export async function runBackup({ reason = "manual", copyToCustomDir = true } = {}) {
  const settings = readBackupSettings();
  const defaultDir = getDefaultBackupDir();
  ensureBackupStructure(defaultDir);

  const timestamp = formatTimestampForFilename(new Date());
  const prefix =
    reason === "auto"
      ? "school-desk-auto-"
      : reason === "pre-restore"
      ? "school-desk-pre-restore-"
      : "school-desk-manual-";
  const filename = `${prefix}${timestamp}.db`;
  const primaryPath = path.join(getBackupSubfolderPath(defaultDir, reason), filename);

  const primaryMeta = await createDatabaseSnapshot(primaryPath);
  pruneOldBackups(defaultDir, settings.maxBackups);

  let customCopyPath = null;
  let customDirError = null;

  if (copyToCustomDir && settings.customBackupDir && reason !== "pre-restore") {
    try {
      const resolvedCustomDir = path.resolve(settings.customBackupDir);
      ensureBackupStructure(resolvedCustomDir);
      const targetCustomPath = path.join(getBackupSubfolderPath(resolvedCustomDir, reason), filename);
      const tmpCustomPath = `${targetCustomPath}.tmp`;
      fs.copyFileSync(primaryPath, tmpCustomPath);
      fs.renameSync(tmpCustomPath, targetCustomPath);
      customCopyPath = targetCustomPath;
      pruneOldBackups(resolvedCustomDir, settings.maxBackups);
    } catch (err) {
      customDirError = err.message;
      console.warn(
        `[backupService] Failed to copy backup to custom folder (${settings.customBackupDir}):`,
        err.message
      );
    }
  }

  const nowIso = new Date().toISOString();
  if (reason !== "pre-restore") {
    const patch = {
      lastBackupAt: nowIso,
      lastCustomBackupError: customDirError,
    };
    if (reason === "auto") {
      patch.lastAutoBackupAt = nowIso;
    } else {
      patch.lastManualBackupAt = nowIso;
      patch.snoozedUntil = null;
    }
    updateBackupSettings(patch);
  }

  return {
    ...primaryMeta,
    reason,
    customCopyPath,
    customDirError,
  };
}

export function listSavedBackups(dirPath = getDefaultBackupDir(), limit = 25) {
  const settings = readBackupSettings();
  const dirsToScan = [];
  if (settings.customBackupDir && fs.existsSync(settings.customBackupDir)) {
    dirsToScan.push({ dir: path.resolve(settings.customBackupDir), location: "redirected" });
  }
  if (dirPath && fs.existsSync(dirPath)) {
    const resolvedDefault = path.resolve(dirPath);
    if (!dirsToScan.some((d) => d.dir === resolvedDefault)) {
      dirsToScan.push({ dir: resolvedDefault, location: "default" });
    }
  }

  const seen = new Map();
  for (const { dir, location } of dirsToScan) {
    for (const fileInfo of collectBackupFilesInRoot(dir)) {
      if (seen.has(fileInfo.name)) continue;
      seen.set(fileInfo.name, {
        filename: fileInfo.name,
        sizeBytes: fileInfo.sizeBytes,
        createdAt: fileInfo.createdAt,
        mtimeMs: fileInfo.mtimeMs,
        type: fileInfo.type,
        subfolder: fileInfo.subfolder,
        location,
      });
    }
  }

  return Array.from(seen.values())
    .sort((a, b) => b.mtimeMs - a.mtimeMs || b.filename.localeCompare(a.filename))
    .slice(0, limit)
    .map(({ mtimeMs, ...rest }) => rest);
}

/**
 * Validates that a candidate restore file is a real, non-corrupt SQLite database
 * containing School Desk tables before overwriting live data.
 */
export function validateSqliteBackupFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error("Backup file does not exist.");
  }

  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size < 100) {
    throw new Error("Backup file is empty or invalid.");
  }

  const fd = fs.openSync(filePath, "r");
  const header = Buffer.alloc(16);
  try {
    const bytesRead = fs.readSync(fd, header, 0, 16, 0);
    if (bytesRead < 16 || !header.equals(SQLITE_MAGIC_HEADER)) {
      throw new Error("Uploaded file is not a valid SQLite (.db) database.");
    }
  } finally {
    fs.closeSync(fd);
  }

  const db = new Database(filePath, { readonly: true, fileMustExist: true });
  try {
    const integrity = db.pragma("integrity_check", { simple: true });
    if (integrity !== "ok") {
      throw new Error(`Backup database failed integrity check (${integrity}).`);
    }

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((row) => row.name);

    const hasRecognizedTable = tables.some((name) => CORE_EXPECTED_TABLES.has(name));
    if (!hasRecognizedTable) {
      throw new Error(
        "This SQLite file does not appear to be a School Desk database backup."
      );
    }
  } finally {
    db.close();
  }

  return true;
}

function removeSqliteSidecarFiles(dbPath) {
  for (const suffix of ["-wal", "-shm", "-journal"]) {
    const sidecar = `${dbPath}${suffix}`;
    if (fs.existsSync(sidecar)) {
      try {
        fs.unlinkSync(sidecar);
      } catch (err) {
        console.warn(`[backupService] Could not remove ${sidecar}:`, err.message);
      }
    }
  }
}

export async function restoreDatabaseFromFile(sourcePath, { disconnectFn } = {}) {
  validateSqliteBackupFile(sourcePath);

  const dbPath = getDbPath();
  let safetyBackup = null;

  if (fs.existsSync(dbPath) && fs.statSync(dbPath).size > 0) {
    safetyBackup = await runBackup({
      reason: "pre-restore",
      copyToCustomDir: false,
    });
  }

  if (typeof disconnectFn === "function") {
    await disconnectFn();
  }

  ensureDirExists(path.dirname(dbPath));
  removeSqliteSidecarFiles(dbPath);

  const tmpRestorePath = `${dbPath}.restore-tmp`;
  fs.copyFileSync(sourcePath, tmpRestorePath);
  fs.renameSync(tmpRestorePath, dbPath);

  return {
    restoredPath: dbPath,
    safetyBackupFilename: safetyBackup?.filename || null,
    safetyBackupPath: safetyBackup?.path || null,
  };
}

export function evaluateBackupReminder(settings = readBackupSettings(), now = new Date()) {
  if (!settings.reminderEnabled) {
    return {
      reminderNeeded: false,
      reason: "disabled",
      daysSinceLastSafeBackup: null,
      message: null,
    };
  }

  if (settings.snoozedUntil) {
    const snoozeDate = new Date(settings.snoozedUntil);
    if (!Number.isNaN(snoozeDate.getTime()) && now.getTime() < snoozeDate.getTime()) {
      return {
        reminderNeeded: false,
        reason: "snoozed",
        daysSinceLastSafeBackup: null,
        message: null,
      };
    }
  }

  const intervalDays = clampInt(settings.reminderIntervalDays, 7, 1, 90);
  const hasWorkingCustomFolder =
    Boolean(settings.customBackupDir) &&
    fs.existsSync(settings.customBackupDir) &&
    !settings.lastCustomBackupError;

  const safeTimestamp = hasWorkingCustomFolder
    ? settings.lastBackupAt || settings.lastManualBackupAt
    : settings.lastManualBackupAt;

  if (!safeTimestamp) {
    return {
      reminderNeeded: true,
      reason: "never_backed_up",
      daysSinceLastSafeBackup: null,
      message:
        "Protect your student & payment data: save a backup of your database to a safe folder or USB Pendrive.",
    };
  }

  const lastDate = new Date(safeTimestamp);
  if (Number.isNaN(lastDate.getTime())) {
    return {
      reminderNeeded: true,
      reason: "invalid_timestamp",
      daysSinceLastSafeBackup: null,
      message:
        "Protect your student & payment data: save a fresh backup of your database to a safe folder or USB Pendrive.",
    };
  }

  const diffMs = Math.max(0, now.getTime() - lastDate.getTime());
  const daysSince = Math.floor(diffMs / (24 * 60 * 60 * 1000));

  if (daysSince >= intervalDays) {
    return {
      reminderNeeded: true,
      reason: "overdue",
      daysSinceLastSafeBackup: daysSince,
      message: `Your last safe database backup was ${daysSince} day(s) ago. Save a backup to your safe folder or USB Pendrive to protect your data.`,
    };
  }

  return {
    reminderNeeded: false,
    reason: "up_to_date",
    daysSinceLastSafeBackup: daysSince,
    message: null,
  };
}

export function getBackupStatusSnapshot() {
  const dbPath = getDbPath();
  const defaultBackupDir = getDefaultBackupDir();
  const settings = readBackupSettings();
  const reminder = evaluateBackupReminder(settings);
  const dbExists = fs.existsSync(dbPath);
  const dbSizeBytes = dbExists ? fs.statSync(dbPath).size : 0;
  const customBackupDirAvailable = Boolean(
    settings.customBackupDir && fs.existsSync(settings.customBackupDir)
  );
  const isRedirected = Boolean(settings.customBackupDir);
  const activeBackupDir = isRedirected
    ? path.resolve(settings.customBackupDir)
    : defaultBackupDir;

  return {
    dbPath,
    dbExists,
    dbSizeBytes,
    defaultBackupDir,
    activeBackupDir,
    isRedirected,
    subfolders: {
      auto: getBackupSubfolderPath(activeBackupDir, "auto"),
      manual: getBackupSubfolderPath(activeBackupDir, "manual"),
      preRestore: getBackupSubfolderPath(defaultBackupDir, "pre-restore"),
    },
    customBackupDir: settings.customBackupDir || "",
    customBackupDirAvailable,
    settings: {
      autoBackupEnabled: settings.autoBackupEnabled,
      autoBackupIntervalHours: settings.autoBackupIntervalHours,
      maxBackups: settings.maxBackups,
      customBackupDir: settings.customBackupDir || "",
      reminderEnabled: settings.reminderEnabled,
      reminderIntervalDays: settings.reminderIntervalDays,
    },
    lastBackupAt: settings.lastBackupAt,
    lastAutoBackupAt: settings.lastAutoBackupAt,
    lastManualBackupAt: settings.lastManualBackupAt,
    lastCustomBackupError: settings.lastCustomBackupError,
    snoozedUntil: settings.snoozedUntil,
    ...reminder,
    backups: listSavedBackups(defaultBackupDir),
  };
}
