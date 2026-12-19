export function ensureColumnsExist(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS "StudentProfileMeta" (
      "studentId" TEXT NOT NULL PRIMARY KEY,
      "systemID" TEXT,
      "documentsJson" TEXT NOT NULL DEFAULT '{}',
      "skillsJson" TEXT NOT NULL DEFAULT '{}',
      "trainerRemarks" TEXT,
      "certificateIssuedAt" TEXT,
      "photoDataUrl" TEXT,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "StudentProfileMeta_systemID_idx" ON "StudentProfileMeta"("systemID");
  `);

  const cols = db.prepare(`PRAGMA table_info("StudentProfileMeta")`).all().map((c) => c.name);
  if (!cols.includes("photoDataUrl")) {
    db.exec(`ALTER TABLE "StudentProfileMeta" ADD COLUMN "photoDataUrl" TEXT;`);
  }
}
