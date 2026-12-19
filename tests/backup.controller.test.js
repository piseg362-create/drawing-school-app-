import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { setupTempDatabase } from "./helpers/tempDb.js";
import { createMockReq, createMockRes } from "./helpers/httpMock.js";

const tempDb = setupTempDatabase("backup-test-");
const backupTempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "school-desk-backup-dir-"));
const defaultBackupDir = path.join(backupTempRoot, "backups");
const customBackupDir = path.join(backupTempRoot, "custom-safe");
const settingsFilePath = path.join(backupTempRoot, "backup-settings.json");

process.env.BACKUP_DIR = defaultBackupDir;
process.env.BACKUP_SETTINGS_PATH = settingsFilePath;

const { default: prisma, als, autoMigrateDatabase } = await import(
  "../main/server/config/database.js"
);
const {
  evaluateBackupReminder,
  readBackupSettings,
  runBackup,
  validateSqliteBackupFile,
} = await import("../main/server/services/backupService.js");
const {
  dismissBackupReminder,
  getBackupStatus,
  restoreBackup,
  restoreLocalBackup,
  saveBackupSettings,
  triggerManualBackup,
} = await import("../main/server/controllers/backup.controller/backup.controller.js");
const { isAutoBackupDue, runBackupCheck } = await import("../main/worker/backupWorker.js");

const TENANT = "backup-test-tenant";

describe("backup service, controller, and reminder worker", () => {
  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
    fs.rmSync(backupTempRoot, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 50,
    });
  });

  it("reports reminderNeeded initially when no safe backup exists", async () => {
    const res = createMockRes();
    await getBackupStatus(createMockReq(), res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.reminderNeeded, true);
    assert.equal(res.body.data.reason, "never_backed_up");
    assert.equal(res.body.data.defaultBackupDir, path.resolve(defaultBackupDir));
  });

  it("saves custom backup folder preferences and creates safe snapshots in both folders", async () => {
    const prefsRes = createMockRes();
    await saveBackupSettings(
      createMockReq({
        body: {
          autoBackupEnabled: true,
          maxBackups: 3,
          customBackupDir,
          reminderEnabled: true,
          reminderIntervalDays: 7,
        },
      }),
      prefsRes
    );
    assert.equal(prefsRes.statusCode, 200);
    assert.equal(prefsRes.body.data.customBackupDir, path.resolve(customBackupDir));
    assert.equal(prefsRes.body.data.activeBackupDir, path.resolve(customBackupDir));
    assert.equal(prefsRes.body.data.isRedirected, true);
    assert.equal(prefsRes.body.data.customBackupDirAvailable, true);

    await als.run(TENANT, async () =>
      await prisma.schoolSetUp.create({
        data: {
          school_name: "Safe Backup Driving Academy",
          contact_Number: "9876543210",
          address: "Main Street",
          support_Email: "safe@academy.test",
          systemID: TENANT,
        },
      })
    );

    const runRes = createMockRes();
    await triggerManualBackup(createMockReq(), runRes);

    assert.equal(runRes.statusCode, 200);
    assert.equal(runRes.body.success, true);
    assert.ok(fs.existsSync(runRes.body.backup.path));
    assert.ok(runRes.body.backup.path.includes(`${path.sep}manual${path.sep}`));
    assert.ok(fs.existsSync(runRes.body.backup.customCopyPath));
    assert.ok(runRes.body.backup.customCopyPath.includes(`${path.sep}manual${path.sep}`));
    assert.equal(validateSqliteBackupFile(runRes.body.backup.path), true);
    assert.equal(runRes.body.data.reminderNeeded, false);
  });

  it("prunes old rolling backups beyond maxBackups limit", async () => {
    await runBackup({ reason: "auto", copyToCustomDir: true });
    await runBackup({ reason: "auto", copyToCustomDir: true });
    await runBackup({ reason: "auto", copyToCustomDir: true });

    const autoFiles = fs
      .readdirSync(path.join(defaultBackupDir, "auto"))
      .filter((f) => f.endsWith(".db"));
    const manualFiles = fs
      .readdirSync(path.join(defaultBackupDir, "manual"))
      .filter((f) => f.endsWith(".db"));
    assert.equal(autoFiles.length + manualFiles.length, 3);
    assert.equal(autoFiles.length, 3);
  });

  it("evaluates reminder intervals, snooze, and disabled state accurately", () => {
    const now = new Date("2026-12-17T12:00:00.000Z");

    const overdue = evaluateBackupReminder(
      {
        reminderEnabled: true,
        reminderIntervalDays: 7,
        customBackupDir: "",
        lastManualBackupAt: "2026-12-09T12:00:00.000Z",
      },
      now
    );
    assert.equal(overdue.reminderNeeded, true);
    assert.equal(overdue.reason, "overdue");
    assert.equal(overdue.daysSinceLastSafeBackup, 8);

    const snoozed = evaluateBackupReminder(
      {
        reminderEnabled: true,
        reminderIntervalDays: 7,
        customBackupDir: "",
        lastManualBackupAt: "2026-12-01T12:00:00.000Z",
        snoozedUntil: "2026-12-18T12:00:00.000Z",
      },
      now
    );
    assert.equal(snoozed.reminderNeeded, false);
    assert.equal(snoozed.reason, "snoozed");

    const disabled = evaluateBackupReminder(
      {
        reminderEnabled: false,
        reminderIntervalDays: 7,
      },
      now
    );
    assert.equal(disabled.reminderNeeded, false);
    assert.equal(disabled.reason, "disabled");
  });

  it("rejects invalid non-SQLite uploads with 400 and leaves live DB intact", async () => {
    const badFilePath = path.join(backupTempRoot, "not-a-db.db");
    fs.writeFileSync(badFilePath, "corrupted plain text payload that is definitely not sqlite".repeat(5));

    const badRes = createMockRes();
    await restoreBackup(
      {
        ...createMockReq(),
        file: { path: badFilePath, originalname: "not-a-db.db" },
      },
      badRes
    );

    assert.equal(badRes.statusCode, 400);
    assert.equal(badRes.body.success, false);
    assert.match(badRes.body.message, /not a valid SQLite/i);

    const school = await als.run(TENANT, async () => await prisma.schoolSetUp.findFirst());
    assert.equal(school?.school_name, "Safe Backup Driving Academy");
  });

  it("creates a pre-restore safety backup and restores saved snapshots cleanly", async () => {
    const initialBackup = await runBackup({ reason: "manual", copyToCustomDir: false });

    await als.run(TENANT, async () =>
      await prisma.schoolSetUp.updateMany({
        where: { systemID: TENANT },
        data: { school_name: "Modified Temporary Name" },
      })
    );

    const restoreRes = createMockRes();
    await restoreLocalBackup(
      createMockReq({ body: { filename: initialBackup.filename } }),
      restoreRes
    );

    assert.equal(restoreRes.statusCode, 200);
    assert.equal(restoreRes.body.success, true);
    assert.ok(restoreRes.body.safetyBackupFilename);
    assert.ok(
      fs.existsSync(
        path.join(defaultBackupDir, "pre-restore", restoreRes.body.safetyBackupFilename)
      )
    );

    const checkDb = new Database(tempDb.dbPath, { readonly: true });
    try {
      const row = checkDb
        .prepare("SELECT school_name FROM SchoolSetUp WHERE systemID = ?")
        .get(TENANT);
      assert.equal(row.school_name, "Safe Backup Driving Academy");
    } finally {
      checkDb.close();
    }
  });

  it("runs auto-backup worker when due and skips when already backed up recently", async () => {
    const now = new Date();
    const settings = readBackupSettings();
    assert.equal(isAutoBackupDue({ ...settings, lastAutoBackupAt: null }, now), true);
    assert.equal(
      isAutoBackupDue({ ...settings, lastAutoBackupAt: now.toISOString() }, now),
      false
    );

    const checkResult = await runBackupCheck(now);
    assert.ok(checkResult);

    const dismissRes = createMockRes();
    await dismissBackupReminder(createMockReq({ body: { hours: 24 } }), dismissRes);
    assert.equal(dismissRes.statusCode, 200);
    assert.equal(dismissRes.body.data.reminderNeeded, false);
  });

  it("resolves default database and backup folders outside the project directory", async () => {
    const {
      getExternalDataRoot,
      resolveDatabasePath,
      resolveDefaultBackupDir,
      resolveBackupSettingsPath,
    } = await import("../main/server/config/storagePaths.js");

    const prevDb = process.env.DATABASE_PATH;
    const prevBackup = process.env.BACKUP_DIR;
    const prevSettings = process.env.BACKUP_SETTINGS_PATH;
    delete process.env.DATABASE_PATH;
    delete process.env.BACKUP_DIR;
    delete process.env.BACKUP_SETTINGS_PATH;

    try {
      const root = getExternalDataRoot();
      const resolvedDb = resolveDatabasePath();
      const resolvedBackup = resolveDefaultBackupDir();
      const resolvedSettings = resolveBackupSettingsPath();

      assert.equal(resolvedDb.startsWith(process.cwd()), false);
      assert.equal(resolvedBackup.startsWith(process.cwd()), false);
      assert.equal(resolvedSettings.startsWith(process.cwd()), false);
      assert.ok(resolvedDb.startsWith(root));
      assert.ok(resolvedBackup.startsWith(root));
      assert.ok(resolvedDb.endsWith(path.join("database", "dev.db")));
      assert.ok(resolvedBackup.endsWith("backups"));
    } finally {
      process.env.DATABASE_PATH = prevDb;
      process.env.BACKUP_DIR = prevBackup;
      process.env.BACKUP_SETTINGS_PATH = prevSettings;
    }
  });

  it("auto-heals legacy SchoolSetUp databases missing workingStartTime and newer columns", () => {
    const legacyDbPath = path.join(backupTempRoot, "legacy-school.db");
    const legacyDb = new Database(legacyDbPath);
    legacyDb.exec(`
      CREATE TABLE "SchoolSetUp" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "school_name" TEXT NOT NULL,
        "support_Email" TEXT NOT NULL,
        "address" TEXT NOT NULL,
        "contact_Number" TEXT NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL
      );
    `);
    legacyDb.close();

    autoMigrateDatabase(legacyDbPath);

    const upgradedDb = new Database(legacyDbPath, { readonly: true });
    try {
      const cols = upgradedDb
        .prepare("PRAGMA table_info('SchoolSetUp')")
        .all()
        .map((c) => c.name);
      assert.ok(cols.includes("workingStartTime"));
      assert.ok(cols.includes("workingEndTime"));
      assert.ok(cols.includes("enableAttendanceReminder"));
      assert.ok(cols.includes("reminderBeforeMinutes"));
      assert.ok(cols.includes("lastAttendanceReminderDate"));
      assert.ok(cols.includes("whatsappLockHash"));

      const saCols = upgradedDb
        .prepare("PRAGMA table_info('StudentAttendance')")
        .all()
        .map((c) => c.name);
      assert.ok(saCols.includes("note"));
      assert.ok(saCols.includes("systemID"));
    } finally {
      upgradedDb.close();
    }
  });
});
