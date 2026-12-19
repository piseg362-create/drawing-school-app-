import fs from "fs";
import {
  evaluateBackupReminder,
  getDbPath,
  readBackupSettings,
  runBackup,
  updateBackupSettings,
} from "../server/services/backupService.js";

let backupTimer = null;

async function getNotificationClass() {
  try {
    const electron = await import("electron");
    return electron.Notification || electron.default?.Notification;
  } catch {
    return null;
  }
}

export function isAutoBackupDue(settings, now = new Date()) {
  if (!settings.autoBackupEnabled) return false;
  if (!settings.lastAutoBackupAt) return true;

  const lastDate = new Date(settings.lastAutoBackupAt);
  if (Number.isNaN(lastDate.getTime())) return true;

  const intervalMs = (Number(settings.autoBackupIntervalHours) || 24) * 60 * 60 * 1000;
  return now.getTime() - lastDate.getTime() >= intervalMs;
}

export async function runBackupCheck(now = new Date()) {
  try {
    const dbPath = getDbPath();
    if (!fs.existsSync(dbPath)) return null;

    let settings = readBackupSettings();

    if (isAutoBackupDue(settings, now)) {
      const result = await runBackup({ reason: "auto", copyToCustomDir: true });
      console.log(
        `💾 [AUTO BACKUP] Saved ${result.filename} (${result.sizeBytes} bytes)${
          result.customCopyPath ? ` + copied to ${result.customCopyPath}` : ""
        }`
      );
      settings = readBackupSettings();
    }

    const reminder = evaluateBackupReminder(settings, now);
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;

    if (reminder.reminderNeeded && settings.lastReminderNotifiedDate !== todayStr) {
      try {
        const NotificationClass = await getNotificationClass();
        if (NotificationClass && NotificationClass.isSupported()) {
          new NotificationClass({
            title: "💾 Backup Reminder — Protect Your Data",
            body: reminder.message,
          }).show();
        }
      } catch (err) {
        console.warn("[backupWorker] Could not show desktop notification:", err.message);
      }

      updateBackupSettings({ lastReminderNotifiedDate: todayStr });
    }

    return { settings, reminder };
  } catch (err) {
    console.error("❌ Error in Backup Worker:", err);
    return null;
  }
}

export function initBackupWorker() {
  console.log("💾 Database Backup & Reminder Worker Initialized.");

  setTimeout(() => {
    runBackupCheck();
  }, 15 * 1000);

  if (backupTimer) clearInterval(backupTimer);
  backupTimer = setInterval(() => {
    runBackupCheck();
  }, 60 * 60 * 1000);
}
