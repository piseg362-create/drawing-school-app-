export function ensureCrmTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS "StudentEnquiry" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "mobile" TEXT NOT NULL,
      "source" TEXT NOT NULL DEFAULT 'Walk-In',
      "interestedPackageId" TEXT,
      "interestedPackageName" TEXT,
      "preferredBatchTime" TEXT,
      "status" TEXT NOT NULL DEFAULT 'NEW',
      "followUpDate" TEXT,
      "notes" TEXT,
      "referredByStudentId" TEXT,
      "referredByName" TEXT,
      "convertedStudentId" TEXT,
      "systemID" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "StudentEnquiry_systemID_idx" ON "StudentEnquiry"("systemID");
    CREATE INDEX IF NOT EXISTS "StudentEnquiry_status_idx" ON "StudentEnquiry"("status");

    CREATE TABLE IF NOT EXISTS "StudentReferralRecord" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "studentId" TEXT NOT NULL UNIQUE,
      "studentName" TEXT NOT NULL,
      "referredByStudentId" TEXT,
      "referredByName" TEXT,
      "couponCode" TEXT,
      "discountType" TEXT NOT NULL DEFAULT 'NONE',
      "discountValue" REAL NOT NULL DEFAULT 0,
      "discountAmount" REAL NOT NULL DEFAULT 0,
      "originalAmount" REAL NOT NULL DEFAULT 0,
      "finalAmount" REAL NOT NULL DEFAULT 0,
      "note" TEXT,
      "systemID" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "StudentReferralRecord_systemID_idx" ON "StudentReferralRecord"("systemID");
    CREATE INDEX IF NOT EXISTS "StudentReferralRecord_referrer_idx" ON "StudentReferralRecord"("referredByStudentId");
  `);
}
