import prisma from "../../config/database.js";
import os from "os";
import path from "path";
import fs from "fs";
import { spawn } from "child_process";
import {
  createDatabaseSnapshot,
  ensureDirExists,
  getActiveBackupDir,
  getBackupStatusSnapshot,
  getDbPath,
  resolveLocalBackupPath,
  restoreDatabaseFromFile,
  runBackup,
  updateBackupSettings,
} from "../../services/backupService.js";

function cleanupTempFile(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.warn("[backup.controller] Temp cleanup warning:", err.message);
  }
}

export async function downloadBackup(req, res) {
  const tempSnapshotPath = path.join(
    os.tmpdir(),
    `school-desk-download-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.db`
  );

  try {
    const dbPath = getDbPath();

    if (!fs.existsSync(dbPath)) {
      return res.status(404).json({ success: false, message: "Database file not found." });
    }

    await createDatabaseSnapshot(tempSnapshotPath, dbPath);
    const stat = fs.statSync(tempSnapshotPath);

    const nowIso = new Date().toISOString();
    updateBackupSettings({
      lastBackupAt: nowIso,
      lastManualBackupAt: nowIso,
      snoozedUntil: null,
    });

    res.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Content-Length": stat.size,
      "Content-Disposition": "attachment; filename=dev.db",
    });

    const readStream = fs.createReadStream(tempSnapshotPath);
    readStream.on("close", () => cleanupTempFile(tempSnapshotPath));
    readStream.on("error", (streamErr) => {
      console.error("Backup stream error:", streamErr);
      cleanupTempFile(tempSnapshotPath);
    });
    readStream.pipe(res);
  } catch (error) {
    cleanupTempFile(tempSnapshotPath);
    console.error("Backup error:", error);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: "Failed to download backup." });
    }
  }
}

export async function restoreBackup(req, res) {
  const uploadedPath = req.file?.path;
  try {
    if (!req.file || !uploadedPath) {
      return res.status(400).json({ success: false, message: "No backup file uploaded." });
    }

    const result = await restoreDatabaseFromFile(uploadedPath, {
      disconnectFn: () => prisma.$disconnect(),
    });

    return res.status(200).json({
      success: true,
      message: "Database restored successfully! Please restart the application.",
      safetyBackupFilename: result.safetyBackupFilename,
    });
  } catch (error) {
    console.error("Restore error:", error);
    const isValidationError =
      /not a valid SQLite|empty or invalid|integrity check|School Desk database|does not exist/i.test(
        error.message || ""
      );
    return res.status(isValidationError ? 400 : 500).json({
      success: false,
      message: isValidationError ? error.message : "Failed to restore backup.",
    });
  } finally {
    cleanupTempFile(uploadedPath);
  }
}

export async function restoreLocalBackup(req, res) {
  try {
    const rawFilename = req.body?.filename;
    if (!rawFilename || typeof rawFilename !== "string") {
      return res.status(400).json({ success: false, message: "Backup filename is required." });
    }

    const backupFilePath = resolveLocalBackupPath(rawFilename);
    if (!backupFilePath) {
      return res.status(404).json({ success: false, message: "Selected local backup file was not found." });
    }

    const result = await restoreDatabaseFromFile(backupFilePath, {
      disconnectFn: () => prisma.$disconnect(),
    });

    return res.status(200).json({
      success: true,
      message: "Database restored successfully! Please restart the application.",
      safetyBackupFilename: result.safetyBackupFilename,
    });
  } catch (error) {
    console.error("Local restore error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to restore local backup.",
    });
  }
}

export async function getBackupStatus(req, res) {
  try {
    return res.status(200).json({
      success: true,
      data: getBackupStatusSnapshot(),
    });
  } catch (error) {
    console.error("Get backup status error:", error);
    return res.status(500).json({ success: false, message: "Failed to load backup status." });
  }
}

export async function saveBackupSettings(req, res) {
  try {
    updateBackupSettings(req.body || {});
    return res.status(200).json({
      success: true,
      message: "Backup preferences saved!",
      data: getBackupStatusSnapshot(),
    });
  } catch (error) {
    console.error("Save backup settings error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to save backup preferences.",
    });
  }
}

export async function triggerManualBackup(req, res) {
  try {
    const backup = await runBackup({ reason: "manual", copyToCustomDir: true });
    return res.status(200).json({
      success: true,
      message: backup.customCopyPath
        ? "Safe backup saved locally and copied to your custom backup folder!"
        : "Safe backup saved to your local backups folder!",
      backup,
      data: getBackupStatusSnapshot(),
    });
  } catch (error) {
    console.error("Manual backup error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to create local backup.",
    });
  }
}

export async function dismissBackupReminder(req, res) {
  try {
    const hours = Math.min(168, Math.max(1, Number.parseInt(req.body?.hours, 10) || 24));
    const snoozedUntil = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
    updateBackupSettings({ snoozedUntil });
    return res.status(200).json({
      success: true,
      data: getBackupStatusSnapshot(),
    });
  } catch (error) {
    console.error("Dismiss backup reminder error:", error);
    return res.status(500).json({ success: false, message: "Failed to dismiss backup reminder." });
  }
}

export async function openBackupFolder(req, res) {
  try {
    const requestedPath =
      typeof req.body?.folderPath === "string" && req.body.folderPath.trim()
        ? path.resolve(req.body.folderPath.trim())
        : getActiveBackupDir();

    ensureDirExists(requestedPath);

    const command =
      process.platform === "darwin"
        ? "open"
        : process.platform === "win32"
        ? "explorer"
        : "xdg-open";

    const child = spawn(command, [requestedPath], {
      detached: true,
      stdio: "ignore",
    });
    child.unref();

    return res.status(200).json({
      success: true,
      path: requestedPath,
    });
  } catch (error) {
    console.error("Open backup folder error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to open backup folder.",
    });
  }
}
