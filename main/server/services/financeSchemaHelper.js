export function ensureFinanceTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS "StudentFeePayment" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "studentId" TEXT NOT NULL,
      "studentName" TEXT NOT NULL,
      "studentMobile" TEXT,
      "packageName" TEXT,
      "amount" REAL NOT NULL,
      "paymentMethod" TEXT NOT NULL DEFAULT 'Cash',
      "note" TEXT,
      "collectedAt" TEXT NOT NULL,
      "systemID" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "StudentFeePayment_systemID_idx" ON "StudentFeePayment"("systemID");
    CREATE INDEX IF NOT EXISTS "StudentFeePayment_collectedAt_idx" ON "StudentFeePayment"("collectedAt");

    CREATE TABLE IF NOT EXISTS "SchoolExpense" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "date" TEXT NOT NULL,
      "category" TEXT NOT NULL,
      "vehicleId" TEXT,
      "vehicleName" TEXT,
      "description" TEXT NOT NULL,
      "amount" REAL NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'Paid',
      "recordedBy" TEXT,
      "systemID" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "SchoolExpense_systemID_idx" ON "SchoolExpense"("systemID");
    CREATE INDEX IF NOT EXISTS "SchoolExpense_date_idx" ON "SchoolExpense"("date");

    CREATE TABLE IF NOT EXISTS "SchoolInvoiceSettings" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "schoolDisplayName" TEXT DEFAULT '',
      "tagline" TEXT DEFAULT 'Govt. Authorized Motor Driving School',
      "gstin" TEXT DEFAULT '',
      "panOrRegNo" TEXT DEFAULT '',
      "address" TEXT DEFAULT '',
      "phone" TEXT DEFAULT '',
      "email" TEXT DEFAULT '',
      "invoicePrefix" TEXT NOT NULL DEFAULT 'INV',
      "gstEnabled" INTEGER NOT NULL DEFAULT 0,
      "gstRate" REAL NOT NULL DEFAULT 18,
      "taxMode" TEXT NOT NULL DEFAULT 'INCLUSIVE',
      "sacCode" TEXT NOT NULL DEFAULT '999293',
      "logoDataUrl" TEXT DEFAULT '',
      "signatureDataUrl" TEXT DEFAULT '',
      "termsNote" TEXT DEFAULT 'Fees once paid are non-refundable. This is a computer-generated receipt.',
      "systemID" TEXT,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "SchoolInvoiceSettings_systemID_idx" ON "SchoolInvoiceSettings"("systemID");
  `);
}
