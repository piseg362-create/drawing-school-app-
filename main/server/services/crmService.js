import crypto from "crypto";
import Database from "better-sqlite3";
import { resolveDatabasePath } from "../config/storagePaths.js";
import { ensureCrmTables } from "./crmSchemaHelper.js";

export const ENQUIRY_STATUSES = [
  "NEW",
  "FOLLOW_UP",
  "TRIAL_BOOKED",
  "CONVERTED",
  "DROPPED",
];

export const ENQUIRY_SOURCES = [
  "Walk-In",
  "Phone Call",
  "WhatsApp",
  "Referral",
  "Social / Web",
];

export const DISCOUNT_TYPES = ["NONE", "FLAT", "PERCENT"];

function openCrmDb() {
  const dbPath = resolveDatabasePath();
  const db = new Database(dbPath);
  ensureCrmTables(db);
  return db;
}

function todayKey(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function listEnquiries(systemId = null, { status = "ALL", search = "" } = {}, now = new Date()) {
  const db = openCrmDb();
  try {
    const allRows = systemId
      ? db
          .prepare(
            "SELECT * FROM StudentEnquiry WHERE systemID = ? OR systemID IS NULL ORDER BY createdAt DESC"
          )
          .all(systemId)
      : db.prepare("SELECT * FROM StudentEnquiry ORDER BY createdAt DESC").all();

    const today = todayKey(now);
    const counts = {
      total: allRows.length,
      newCount: 0,
      followUpCount: 0,
      followUpToday: 0,
      overdueFollowUps: 0,
      trialBooked: 0,
      converted: 0,
      dropped: 0,
    };

    for (const row of allRows) {
      if (row.status === "NEW") counts.newCount++;
      if (row.status === "FOLLOW_UP") counts.followUpCount++;
      if (row.status === "TRIAL_BOOKED") counts.trialBooked++;
      if (row.status === "CONVERTED") counts.converted++;
      if (row.status === "DROPPED") counts.dropped++;

      if (
        row.followUpDate &&
        row.status !== "CONVERTED" &&
        row.status !== "DROPPED"
      ) {
        if (row.followUpDate === today) counts.followUpToday++;
        else if (row.followUpDate < today) counts.overdueFollowUps++;
      }
    }

    const cleanSearch = String(search || "").trim().toLowerCase();
    const filtered = allRows.filter((row) => {
      if (status && status !== "ALL") {
        if (status === "DUE_TODAY") {
          const isOpen = row.status !== "CONVERTED" && row.status !== "DROPPED";
          if (!isOpen || !row.followUpDate || row.followUpDate > today) return false;
        } else if (row.status !== status) {
          return false;
        }
      }

      if (cleanSearch) {
        const hay = [
          row.name,
          row.mobile,
          row.interestedPackageName,
          row.source,
          row.referredByName,
          row.notes,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(cleanSearch)) return false;
      }

      return true;
    });

    return { enquiries: filtered, counts };
  } finally {
    db.close();
  }
}

export function createEnquiry(
  {
    name,
    mobile,
    source = "Walk-In",
    interestedPackageId = null,
    interestedPackageName = null,
    preferredBatchTime = null,
    status = "NEW",
    followUpDate = null,
    notes = "",
    referredByStudentId = null,
    referredByName = null,
  },
  systemId = null
) {
  const cleanName = String(name || "").trim();
  const cleanMobile = String(mobile || "").trim();
  if (!cleanName || !cleanMobile) {
    throw new Error("Enquiry name and mobile number are required.");
  }

  const normalizedStatus = ENQUIRY_STATUSES.includes(status) ? status : "NEW";
  const id = crypto.randomUUID();

  const db = openCrmDb();
  try {
    db.prepare(
      `INSERT INTO StudentEnquiry (
        id, name, mobile, source, interestedPackageId, interestedPackageName,
        preferredBatchTime, status, followUpDate, notes, referredByStudentId,
        referredByName, convertedStudentId, systemID, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
    ).run(
      id,
      cleanName,
      cleanMobile,
      source || "Walk-In",
      interestedPackageId || null,
      interestedPackageName || null,
      preferredBatchTime || null,
      normalizedStatus,
      followUpDate || null,
      String(notes || "").trim() || null,
      referredByStudentId || null,
      String(referredByName || "").trim() || null,
      systemId
    );
    return db.prepare("SELECT * FROM StudentEnquiry WHERE id = ?").get(id);
  } finally {
    db.close();
  }
}

export function updateEnquiry(id, patch = {}, systemId = null) {
  if (!id) throw new Error("Enquiry ID is required.");
  const db = openCrmDb();
  try {
    const existing = systemId
      ? db
          .prepare("SELECT * FROM StudentEnquiry WHERE id = ? AND (systemID = ? OR systemID IS NULL)")
          .get(id, systemId)
      : db.prepare("SELECT * FROM StudentEnquiry WHERE id = ?").get(id);

    if (!existing) return null;

    const nextStatus =
      patch.status && ENQUIRY_STATUSES.includes(patch.status)
        ? patch.status
        : existing.status;

    db.prepare(
      `UPDATE StudentEnquiry SET
        name = ?,
        mobile = ?,
        source = ?,
        interestedPackageId = ?,
        interestedPackageName = ?,
        preferredBatchTime = ?,
        status = ?,
        followUpDate = ?,
        notes = ?,
        referredByStudentId = ?,
        referredByName = ?,
        convertedStudentId = ?,
        updatedAt = CURRENT_TIMESTAMP
      WHERE id = ?`
    ).run(
      patch.name !== undefined ? String(patch.name).trim() || existing.name : existing.name,
      patch.mobile !== undefined ? String(patch.mobile).trim() || existing.mobile : existing.mobile,
      patch.source !== undefined ? patch.source : existing.source,
      patch.interestedPackageId !== undefined
        ? patch.interestedPackageId || null
        : existing.interestedPackageId,
      patch.interestedPackageName !== undefined
        ? patch.interestedPackageName || null
        : existing.interestedPackageName,
      patch.preferredBatchTime !== undefined
        ? patch.preferredBatchTime || null
        : existing.preferredBatchTime,
      nextStatus,
      patch.followUpDate !== undefined ? patch.followUpDate || null : existing.followUpDate,
      patch.notes !== undefined ? String(patch.notes || "").trim() || null : existing.notes,
      patch.referredByStudentId !== undefined
        ? patch.referredByStudentId || null
        : existing.referredByStudentId,
      patch.referredByName !== undefined
        ? String(patch.referredByName || "").trim() || null
        : existing.referredByName,
      patch.convertedStudentId !== undefined
        ? patch.convertedStudentId || null
        : existing.convertedStudentId,
      id
    );

    return db.prepare("SELECT * FROM StudentEnquiry WHERE id = ?").get(id);
  } finally {
    db.close();
  }
}

export function deleteEnquiry(id, systemId = null) {
  if (!id) return false;
  const db = openCrmDb();
  try {
    const info = systemId
      ? db
          .prepare("DELETE FROM StudentEnquiry WHERE id = ? AND (systemID = ? OR systemID IS NULL)")
          .run(id, systemId)
      : db.prepare("DELETE FROM StudentEnquiry WHERE id = ?").run(id);
    return info.changes > 0;
  } finally {
    db.close();
  }
}

export function markEnquiryConverted(enquiryId, studentId, systemId = null) {
  if (!enquiryId || !studentId) return null;
  return updateEnquiry(
    enquiryId,
    { status: "CONVERTED", convertedStudentId: studentId },
    systemId
  );
}

/**
 * Pure optional discount calculator:
 * - "NONE" or 0 value => discountAmount = 0, finalAmount = packagePrice
 * - "FLAT" => subtracts fixed ₹ amount
 * - "PERCENT" => subtracts percentage of packagePrice
 */
export function computeDiscountSummary({
  packagePrice,
  discountType = "NONE",
  discountValue = 0,
}) {
  const base = Math.max(0, Number(packagePrice || 0));
  const rawType = String(discountType || "NONE").toUpperCase();
  const numericVal = Number(discountValue || 0);

  if (rawType === "NONE" || !Number.isFinite(numericVal) || numericVal <= 0) {
    return {
      discountType: "NONE",
      discountValue: 0,
      discountAmount: 0,
      originalAmount: base,
      finalAmount: base,
    };
  }

  let discountAmount = 0;
  if (rawType === "PERCENT") {
    if (numericVal > 100) {
      throw new Error("Discount percentage cannot exceed 100%.");
    }
    discountAmount = Math.round(((base * numericVal) / 100) * 100) / 100;
  } else if (rawType === "FLAT") {
    discountAmount = Math.round(numericVal * 100) / 100;
  } else {
    throw new Error("Invalid discount type.");
  }

  if (discountAmount < 0 || discountAmount > base) {
    throw new Error(`Discount amount (₹${discountAmount}) cannot exceed package price (₹${base}).`);
  }

  const finalAmount = Math.max(0, Math.round((base - discountAmount) * 100) / 100);
  return {
    discountType: rawType,
    discountValue: numericVal,
    discountAmount,
    originalAmount: base,
    finalAmount,
  };
}

export function saveStudentReferralRecord(
  {
    studentId,
    studentName,
    referredByStudentId = null,
    referredByName = null,
    couponCode = null,
    discountType = "NONE",
    discountValue = 0,
    discountAmount = 0,
    originalAmount = 0,
    finalAmount = 0,
    note = "",
  },
  systemId = null
) {
  if (!studentId) return null;
  const id = crypto.randomUUID();

  const db = openCrmDb();
  try {
    db.prepare(
      `INSERT INTO StudentReferralRecord (
        id, studentId, studentName, referredByStudentId, referredByName, couponCode,
        discountType, discountValue, discountAmount, originalAmount, finalAmount, note, systemID
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(studentId) DO UPDATE SET
        studentName = excluded.studentName,
        referredByStudentId = excluded.referredByStudentId,
        referredByName = excluded.referredByName,
        couponCode = excluded.couponCode,
        discountType = excluded.discountType,
        discountValue = excluded.discountValue,
        discountAmount = excluded.discountAmount,
        originalAmount = excluded.originalAmount,
        finalAmount = excluded.finalAmount,
        note = excluded.note,
        systemID = COALESCE(excluded.systemID, StudentReferralRecord.systemID)`
    ).run(
      id,
      studentId,
      String(studentName || "Student").trim(),
      referredByStudentId || null,
      String(referredByName || "").trim() || null,
      String(couponCode || "").trim().toUpperCase() || null,
      discountType || "NONE",
      Number(discountValue || 0),
      Number(discountAmount || 0),
      Number(originalAmount || 0),
      Number(finalAmount || 0),
      String(note || "").trim() || null,
      systemId
    );
    return db
      .prepare("SELECT * FROM StudentReferralRecord WHERE studentId = ?")
      .get(studentId);
  } finally {
    db.close();
  }
}

export function getStudentReferralRecord(studentId, systemId = null) {
  if (!studentId) return null;
  const db = openCrmDb();
  try {
    return systemId
      ? db
          .prepare(
            "SELECT * FROM StudentReferralRecord WHERE studentId = ? AND (systemID = ? OR systemID IS NULL)"
          )
          .get(studentId, systemId)
      : db
          .prepare("SELECT * FROM StudentReferralRecord WHERE studentId = ?")
          .get(studentId);
  } finally {
    db.close();
  }
}

export function getReferralAndDiscountSummary(systemId = null) {
  const db = openCrmDb();
  try {
    const rows = systemId
      ? db
          .prepare(
            "SELECT * FROM StudentReferralRecord WHERE systemID = ? OR systemID IS NULL ORDER BY createdAt DESC"
          )
          .all(systemId)
      : db.prepare("SELECT * FROM StudentReferralRecord ORDER BY createdAt DESC").all();

    let totalReferrals = 0;
    let totalDiscountsGiven = 0;
    let discountedEnrollments = 0;
    const referrerMap = new Map();

    for (const r of rows) {
      const hasReferrer = Boolean(r.referredByStudentId || r.referredByName);
      if (hasReferrer) {
        totalReferrals++;
        const key = r.referredByStudentId || `ext:${String(r.referredByName).toLowerCase()}`;
        const prev = referrerMap.get(key) || {
          key,
          referrerStudentId: r.referredByStudentId || null,
          referrerName: r.referredByName || "Student Referrer",
          referralsCount: 0,
          revenueGenerated: 0,
          discountsGranted: 0,
        };
        prev.referralsCount += 1;
        prev.revenueGenerated = Math.round((prev.revenueGenerated + Number(r.finalAmount || 0)) * 100) / 100;
        prev.discountsGranted = Math.round((prev.discountsGranted + Number(r.discountAmount || 0)) * 100) / 100;
        referrerMap.set(key, prev);
      }

      const disc = Number(r.discountAmount || 0);
      if (disc > 0) {
        discountedEnrollments++;
        totalDiscountsGiven = Math.round((totalDiscountsGiven + disc) * 100) / 100;
      }
    }

    const topReferrers = Array.from(referrerMap.values()).sort(
      (a, b) => b.referralsCount - a.referralsCount || b.revenueGenerated - a.revenueGenerated
    );

    return {
      summary: {
        totalReferrals,
        discountedEnrollments,
        totalDiscountsGiven,
        activeReferrersCount: topReferrers.length,
      },
      topReferrers,
      records: rows,
    };
  } finally {
    db.close();
  }
}
