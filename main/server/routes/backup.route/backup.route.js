import express from "express";
import multer from "multer";
import os from "os";
import path from "path";
import fs from "fs";
import {
  dismissBackupReminder,
  downloadBackup,
  getBackupStatus,
  openBackupFolder,
  restoreBackup,
  restoreLocalBackup,
  saveBackupSettings,
  triggerManualBackup,
} from "../../controllers/backup.controller/backup.controller.js";

const app = express.Router();

const uploadDir = path.join(os.tmpdir(), "drawing-pro-uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({ dest: uploadDir });

app.get("/download", downloadBackup);
app.post("/restore", upload.single("dbfile"), restoreBackup);
app.post("/restore-local", restoreLocalBackup);
app.get("/status", getBackupStatus);
app.put("/settings", saveBackupSettings);
app.post("/run", triggerManualBackup);
app.post("/dismiss-reminder", dismissBackupReminder);
app.post("/open-folder", openBackupFolder);

export default app;
