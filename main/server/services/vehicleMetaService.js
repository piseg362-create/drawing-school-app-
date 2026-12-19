import Database from "better-sqlite3";
import { resolveDatabasePath } from "../config/storagePaths.js";

function ensureVehicleMetaTable(db) {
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

function openVehicleMetaDb() {
  const dbPath = resolveDatabasePath();
  const db = new Database(dbPath);
  ensureVehicleMetaTable(db);
  return db;
}

export function getCarMeta(carId, systemId = null) {
  if (!carId) return null;
  const db = openVehicleMetaDb();
  try {
    const row = systemId
      ? db
          .prepare(
            "SELECT * FROM CarVehicleMeta WHERE carId = ? AND (systemID = ? OR systemID IS NULL)"
          )
          .get(carId, systemId)
      : db.prepare("SELECT * FROM CarVehicleMeta WHERE carId = ?").get(carId);
    return (
      row || {
        carId,
        odometerKm: 0,
        statusOverride: "Available",
        insuranceExpiry: null,
        pucExpiry: null,
        lastServicedAt: null,
        notes: "",
      }
    );
  } finally {
    db.close();
  }
}

export function getBulkCarMeta(carIds = [], systemId = null) {
  const map = new Map();
  if (!carIds.length) return map;
  const db = openVehicleMetaDb();
  try {
    const placeholders = carIds.map(() => "?").join(",");
    const sql = systemId
      ? `SELECT * FROM CarVehicleMeta WHERE carId IN (${placeholders}) AND (systemID = ? OR systemID IS NULL)`
      : `SELECT * FROM CarVehicleMeta WHERE carId IN (${placeholders})`;
    const params = systemId ? [...carIds, systemId] : carIds;
    const rows = db.prepare(sql).all(...params);
    for (const r of rows) {
      map.set(r.carId, r);
    }
    return map;
  } finally {
    db.close();
  }
}

export function saveCarMeta(carId, patch = {}, systemId = null) {
  if (!carId) throw new Error("carId is required");
  const existing = getCarMeta(carId, systemId);
  const allowedStatuses = ["Available", "On Lesson", "Maintenance"];

  const nextOdometer =
    patch.odometerKm !== undefined
      ? Math.max(0, Math.round(Number(patch.odometerKm) || 0))
      : Number(existing?.odometerKm || 0);
  const nextStatus =
    patch.statusOverride && allowedStatuses.includes(patch.statusOverride)
      ? patch.statusOverride
      : existing?.statusOverride || "Available";
  const nextIns =
    patch.insuranceExpiry !== undefined
      ? String(patch.insuranceExpiry || "").trim() || null
      : existing?.insuranceExpiry || null;
  const nextPuc =
    patch.pucExpiry !== undefined
      ? String(patch.pucExpiry || "").trim() || null
      : existing?.pucExpiry || null;
  const nextServiced =
    patch.lastServicedAt !== undefined
      ? String(patch.lastServicedAt || "").trim() || null
      : existing?.lastServicedAt || null;
  const nextNotes =
    patch.notes !== undefined
      ? String(patch.notes || "").trim()
      : existing?.notes || "";

  const db = openVehicleMetaDb();
  try {
    db.prepare(
      `INSERT INTO CarVehicleMeta (
        carId, odometerKm, statusOverride, insuranceExpiry, pucExpiry,
        lastServicedAt, notes, systemID, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(carId) DO UPDATE SET
        odometerKm = excluded.odometerKm,
        statusOverride = excluded.statusOverride,
        insuranceExpiry = excluded.insuranceExpiry,
        pucExpiry = excluded.pucExpiry,
        lastServicedAt = excluded.lastServicedAt,
        notes = excluded.notes,
        systemID = COALESCE(excluded.systemID, CarVehicleMeta.systemID),
        updatedAt = CURRENT_TIMESTAMP`
    ).run(carId, nextOdometer, nextStatus, nextIns, nextPuc, nextServiced, nextNotes, systemId);

    return getCarMeta(carId, systemId);
  } finally {
    db.close();
  }
}
