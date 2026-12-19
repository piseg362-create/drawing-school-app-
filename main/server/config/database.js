import { PrismaClient } from '../../generated/prisma/index.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import Database from 'better-sqlite3';
import { AsyncLocalStorage } from 'async_hooks';
import path from 'path';
import { ensureDatabaseFileReady, resolveDatabasePath } from './storagePaths.js';

const globalForAls = globalThis;
export const als = globalForAls.__ALS__ ?? (globalForAls.__ALS__ = new AsyncLocalStorage());

export const MULTI_TENANT_MODELS = new Set([
  'PaymentTaken',
  'Attendance',
  'CalendarEvent',
  'Car',
  'SetupChecklist',
  'Instructor',
  'MaintenanceSchedule',
  'MaintenanceItem',
  'Package',
  'PaymentCycle',
  'Schedule',
  'SchoolSetUp',
  'Student',
  'MessageQueue',
  'WhatsAppToken',
  'StudentAttendance',
]);

function getDatabasePath() {
  return resolveDatabasePath();
}

function ensureColumnsExist(db, tableName, columns) {
  const existing = db.prepare(`PRAGMA table_info('${tableName}');`).all().map(c => c.name);
  if (existing.length === 0) return;

  for (const [colName, colDef] of columns) {
    if (!existing.includes(colName)) {
      console.log(`[auto-migrate] Adding ${colName} column to ${tableName}`);
      db.exec(`ALTER TABLE "${tableName}" ADD COLUMN "${colName}" ${colDef};`);
    }
  }
}

export function autoMigrateDatabase(dbPath) {
  try {
    ensureDatabaseFileReady(dbPath);
    const db = new Database(dbPath);
    db.pragma('foreign_keys = OFF');

    // 1. Auto-heal WhatsAppToken columns
    ensureColumnsExist(db, 'WhatsAppToken', [
      ['safeMode', 'BOOLEAN DEFAULT 0'],
      ['switchOffMode', 'BOOLEAN DEFAULT 0'],
      ['monthlyBudget', 'REAL DEFAULT 150.0'],
      ['utilityRate', 'REAL DEFAULT 0.15'],
      ['defaultLanguage', "TEXT DEFAULT 'en'"],
      ['systemID', 'TEXT'],
    ]);

    // 1b. Auto-heal SchoolSetUp columns (supports upgrading older dev.db / restored backups)
    ensureColumnsExist(db, 'SchoolSetUp', [
      ['systemID', 'TEXT'],
      ['reminderDays', 'INTEGER DEFAULT 10'],
      ['enableOnboardingMsg', 'BOOLEAN DEFAULT 1'],
      ['enableReminderMsg', 'BOOLEAN DEFAULT 1'],
      ['enableCompletionMsg', 'BOOLEAN DEFAULT 1'],
      ['workingStartTime', "TEXT DEFAULT '09:00'"],
      ['workingEndTime', "TEXT DEFAULT '19:00'"],
      ['enableAttendanceReminder', 'BOOLEAN DEFAULT 1'],
      ['reminderBeforeMinutes', 'INTEGER DEFAULT 60'],
      ['lastAttendanceReminderDate', 'TEXT'],
      ['whatsappLockHash', 'TEXT'],
    ]);

    // 1c. Auto-heal Student columns
    ensureColumnsExist(db, 'Student', [
      ['systemID', 'TEXT'],
      ['reminderDate', 'DATETIME'],
      ['licenseTestDate', 'DATETIME'],
      ['licenseTestTime', 'TEXT'],
      ['licenseTestLocation', 'TEXT'],
      ['licenseTestStatus', "TEXT DEFAULT 'SCHEDULED'"],
    ]);

    // 1d. Auto-heal Instructor columns
    ensureColumnsExist(db, 'Instructor', [
      ['licenseNumber', 'TEXT'],
      ['jobType', "TEXT NOT NULL DEFAULT 'INSTRUCTOR'"],
      ['joiningDate', 'DATETIME'],
      ['isActive', 'BOOLEAN NOT NULL DEFAULT 1'],
      ['payment', 'REAL DEFAULT 0'],
      ['paymentDate', 'INTEGER'],
      ['assignedCarId', 'TEXT'],
      ['systemID', 'TEXT'],
      ['accessToken', 'TEXT'],
      ['globalMongoId', 'TEXT'],
    ]);

    // 2. Auto-heal StudentAttendance table & columns
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table';").all().map(t => t.name);
    if (!tables.includes('StudentAttendance')) {
      console.log('[auto-migrate] Creating StudentAttendance table');
      db.exec(`
        CREATE TABLE IF NOT EXISTS "StudentAttendance" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "studentId" TEXT NOT NULL,
          "date" DATETIME NOT NULL,
          "status" TEXT NOT NULL DEFAULT 'PRESENT',
          "note" TEXT,
          "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" DATETIME NOT NULL,
          "systemID" TEXT
        );
        CREATE UNIQUE INDEX IF NOT EXISTS "StudentAttendance_studentId_date_key" ON "StudentAttendance"("studentId", "date");
        CREATE INDEX IF NOT EXISTS "StudentAttendance_date_idx" ON "StudentAttendance"("date");
      `);
    } else {
      const saColsBefore = db.prepare("PRAGMA table_info('StudentAttendance');").all().map(c => c.name);
      ensureColumnsExist(db, 'StudentAttendance', [
        ['note', 'TEXT'],
        ['systemID', 'TEXT'],
      ]);
      if (!saColsBefore.includes('note') && saColsBefore.includes('notes')) {
        db.exec('UPDATE "StudentAttendance" SET "note" = "notes" WHERE "note" IS NULL AND "notes" IS NOT NULL;');
      }
      db.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS "StudentAttendance_studentId_date_key" ON "StudentAttendance"("studentId", "date");
        CREATE INDEX IF NOT EXISTS "StudentAttendance_date_idx" ON "StudentAttendance"("date");
      `);
    }

    // 3. Auto-heal StudentProfileMeta table (document checklist, training milestones & student photo)
    if (!tables.includes('StudentProfileMeta')) {
      console.log('[auto-migrate] Creating StudentProfileMeta table');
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
    } else {
      const metaCols = db.prepare(`PRAGMA table_info("StudentProfileMeta")`).all().map((c) => c.name);
      if (!metaCols.includes('photoDataUrl')) {
        console.log('[auto-migrate] Adding photoDataUrl column to StudentProfileMeta');
        db.exec(`ALTER TABLE "StudentProfileMeta" ADD COLUMN "photoDataUrl" TEXT;`);
      }
    }

    // 4. Auto-heal StudentFeePayment & SchoolExpense tables (Financial Management)
    if (!tables.includes('StudentFeePayment')) {
      console.log('[auto-migrate] Creating StudentFeePayment table');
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
      `);
    }

    if (!tables.includes('SchoolExpense')) {
      console.log('[auto-migrate] Creating SchoolExpense table');
      db.exec(`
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
      `);
    }

    // 5. Auto-heal StudentEnquiry & StudentReferralRecord tables (Enquiries CRM & Referral/Discount Tracker)
    if (!tables.includes('StudentEnquiry')) {
      console.log('[auto-migrate] Creating StudentEnquiry table');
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
      `);
    }

    if (!tables.includes('StudentReferralRecord')) {
      console.log('[auto-migrate] Creating StudentReferralRecord table');
      db.exec(`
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

    // 6. Auto-heal CarVehicleMeta table (odometer, status, insurance/PUC expiry & service tracking)
    if (!tables.includes('CarVehicleMeta')) {
      console.log('[auto-migrate] Creating CarVehicleMeta table');
      db.exec(`
        CREATE TABLE IF NOT EXISTS "CarVehicleMeta" (
          "carId" TEXT NOT NULL PRIMARY KEY,
          "odometerKm" INTEGER NOT NULL DEFAULT 0,
          "statusOverride" TEXT NOT NULL DEFAULT 'Available',
          "insuranceExpiry" TEXT,
          "pucExpiry" TEXT,
          "lastServicedAt" TEXT,
          "notes" TEXT,
          "systemID" TEXT,
          "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS "CarVehicleMeta_systemID_idx" ON "CarVehicleMeta"("systemID");
      `);
    }

    db.pragma('foreign_keys = ON');
    db.close();
  } catch (err) {
    console.error('[auto-migrate] Failed to auto-migrate database:', err);
  }
}

const prismaClientSingleton = () => {
  const dbPath = getDatabasePath();
  autoMigrateDatabase(dbPath);
  const adapter = new PrismaBetterSqlite3({
    url: `file:${dbPath}`
  });
  const baseClient = new PrismaClient({ adapter });

  return baseClient.$extends({
    query: {
      $allModels: {
        async findMany({ model, operation, args, query }) {
          if (MULTI_TENANT_MODELS.has(model)) {
            const systemId = als.getStore();
            if (systemId === '__BYPASS_TENANT__') {
              return query(args);
            }
            if (systemId) {
              if (model === 'WhatsAppToken') {
                args.where = {
                  ...args.where,
                  OR: [
                    { systemID: systemId },
                    { schoolId: systemId }
                  ]
                };
                const res = await query(args);
                if (res && res.length > 0) return res;
                return query({ ...args, where: {} });
              } else {
                args.where = { ...args.where, systemID: systemId };
              }
            } else {
              if (model === 'WhatsAppToken') {
                return query(args);
              }
              args.where = { ...args.where, systemID: '__UNAUTHENTICATED__' };
            }
          }
          return query(args);
        },
        async findFirst({ model, operation, args, query }) {
          if (MULTI_TENANT_MODELS.has(model)) {
            const systemId = als.getStore();
            if (systemId === '__BYPASS_TENANT__') {
              return query(args);
            }
            if (systemId) {
              if (model === 'WhatsAppToken') {
                args.where = {
                  ...args.where,
                  OR: [
                    { systemID: systemId },
                    { schoolId: systemId }
                  ]
                };
                const res = await query(args);
                if (res) return res;
                return query({ ...args, where: {} });
              } else {
                args.where = { ...args.where, systemID: systemId };
              }
            } else {
              if (model === 'WhatsAppToken') {
                return query(args);
              }
              args.where = { ...args.where, systemID: '__UNAUTHENTICATED__' };
            }
          }
          return query(args);
        },
        async findUnique({ model, operation, args, query }) {
          const item = await query(args);
          if (item && MULTI_TENANT_MODELS.has(model)) {
            const systemId = als.getStore();
            if (systemId === '__BYPASS_TENANT__') {
              return item;
            }
            if (model === 'WhatsAppToken') {
              if (!systemId || (item.systemID !== systemId && item.schoolId !== systemId)) {
                return null;
              }
            } else if (!systemId || item.systemID !== systemId) {
              return null;
            }
          }
          return item;
        },
        async count({ model, operation, args, query }) {
          if (MULTI_TENANT_MODELS.has(model)) {
            const systemId = als.getStore();
            if (systemId === '__BYPASS_TENANT__') {
              return query(args);
            }
            if (systemId) {
              if (model === 'WhatsAppToken') {
                args.where = {
                  ...args.where,
                  OR: [
                    { systemID: systemId },
                    { schoolId: systemId }
                  ]
                };
              } else {
                args.where = { ...args.where, systemID: systemId };
              }
            } else {
              return 0;
            }
          }
          return query(args);
        },
        async create({ model, operation, args, query }) {
          if (MULTI_TENANT_MODELS.has(model)) {
            const systemId = als.getStore();
            if (systemId && systemId !== '__BYPASS_TENANT__') {
              args.data = { ...args.data, systemID: args.data?.systemID || systemId };
            }
          }
          return query(args);
        },
        async createMany({ model, operation, args, query }) {
          if (MULTI_TENANT_MODELS.has(model)) {
            const systemId = als.getStore();
            if (systemId && systemId !== '__BYPASS_TENANT__') {
              if (Array.isArray(args.data)) {
                args.data = args.data.map(d => ({ ...d, systemID: d.systemID || systemId }));
              } else if (args.data) {
                args.data = { ...args.data, systemID: args.data.systemID || systemId };
              }
            }
          }
          return query(args);
        },
        async update({ model, operation, args, query }) {
          if (MULTI_TENANT_MODELS.has(model)) {
            const systemId = als.getStore();
            if (systemId === '__BYPASS_TENANT__') {
              // Bypass tenant check — allow unconditional update (used by settings controller)
              return query(args);
            }
            if (systemId) {
              const whereCondition = model === 'WhatsAppToken'
                ? { ...args.where, OR: [{ systemID: systemId }, { schoolId: systemId }] }
                : { ...args.where, systemID: systemId };
              const existing = await baseClient[model].findFirst({
                where: whereCondition
              });
              if (!existing) {
                if (model === 'WhatsAppToken') {
                  const tokenExists = await baseClient.whatsAppToken.findFirst({
                    where: args.where
                  });
                  if (tokenExists) {
                    if (args.data && args.data.systemID !== undefined) {
                      delete args.data.systemID;
                    }
                    return query(args);
                  }
                }
                throw new Error(`Record not found or access denied`);
              }
              if (args.data && args.data.systemID !== undefined) {
                delete args.data.systemID;
              }
            }
          }
          return query(args);
        },
        async updateMany({ model, operation, args, query }) {
          if (MULTI_TENANT_MODELS.has(model)) {
            const systemId = als.getStore();
            if (systemId === '__BYPASS_TENANT__') {
              return query(args);
            }
            if (systemId) {
              args.where = { ...args.where, systemID: systemId };
            } else {
              args.where = { ...args.where, systemID: '__UNAUTHENTICATED__' };
            }
          }
          return query(args);
        },
        async delete({ model, operation, args, query }) {
          if (MULTI_TENANT_MODELS.has(model)) {
            const systemId = als.getStore();
            if (systemId && systemId !== '__BYPASS_TENANT__') {
              const existing = await baseClient[model].findFirst({
                where: { ...args.where, systemID: systemId }
              });
              if (!existing) {
                if (model === 'WhatsAppToken') {
                  const tokenExists = await baseClient.whatsAppToken.findFirst({
                    where: args.where
                  });
                  if (tokenExists) {
                    if (args.data && args.data.systemID !== undefined) {
                      delete args.data.systemID;
                    }
                    return query(args);
                  }
                }
                throw new Error(`Record not found or access denied`);
              }
            }
          }
          return query(args);
        },
        async deleteMany({ model, operation, args, query }) {
          if (MULTI_TENANT_MODELS.has(model)) {
            const systemId = als.getStore();
            if (systemId === '__BYPASS_TENANT__') {
              return query(args);
            }
            if (systemId) {
              args.where = { ...args.where, systemID: systemId };
            } else {
              args.where = { ...args.where, systemID: '__UNAUTHENTICATED__' };
            }
          }
          return query(args);
        }
      }
    }
  });
}

const globalForPrisma = globalThis;
const prisma = globalForPrisma.prisma ?? prismaClientSingleton();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export default prisma;