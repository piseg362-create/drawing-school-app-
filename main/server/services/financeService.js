import crypto from "crypto";
import Database from "better-sqlite3";
import prisma from "../config/database.js";
import { resolveDatabasePath } from "../config/storagePaths.js";
import { ensureFinanceTables } from "./financeSchemaHelper.js";

export const EXPENSE_CATEGORIES = [
  "Fuel",
  "Maintenance",
  "Repairs",
  "Insurance",
  "Rent & Utilities",
  "Fines",
  "Cleaning",
  "Marketing",
  "Other",
];

export const PAYMENT_METHODS = ["Cash", "UPI", "Card", "Bank Transfer"];

const DEFAULT_INVOICE_SETTINGS = {
  schoolDisplayName: "",
  tagline: "Govt. Authorized Motor Driving School",
  gstin: "",
  panOrRegNo: "",
  address: "",
  phone: "",
  email: "",
  invoicePrefix: "INV",
  gstEnabled: false,
  gstRate: 18,
  taxMode: "INCLUSIVE",
  sacCode: "999293",
  logoDataUrl: "",
  signatureDataUrl: "",
  termsNote: "Fees once paid are non-refundable. This is a computer-generated receipt.",
};

/**
 * Computes Taxable Base, CGST, SGST, and Total Invoice amount for a payment amount.
 */
export function computeGstBreakup(amount, settings = {}) {
  const numericAmount = Math.round(Number(amount || 0) * 100) / 100;
  const gstEnabled = Boolean(settings.gstEnabled);
  const gstRate = Number.isFinite(Number(settings.gstRate)) ? Math.max(0, Number(settings.gstRate)) : 18;
  const taxMode = settings.taxMode === "EXCLUSIVE" ? "EXCLUSIVE" : "INCLUSIVE";

  if (!gstEnabled || gstRate <= 0 || numericAmount <= 0) {
    return {
      taxableAmount: numericAmount,
      cgstRate: 0,
      sgstRate: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      totalTax: 0,
      grossAmount: numericAmount,
      gstEnabled: false,
      gstRate: 0,
      taxMode,
    };
  }

  let taxableAmount;
  let totalTax;
  let grossAmount;

  if (taxMode === "EXCLUSIVE") {
    taxableAmount = numericAmount;
    totalTax = Math.round((taxableAmount * gstRate) / 100 * 100) / 100;
    grossAmount = Math.round((taxableAmount + totalTax) * 100) / 100;
  } else {
    taxableAmount = Math.round((numericAmount / (1 + gstRate / 100)) * 100) / 100;
    totalTax = Math.round((numericAmount - taxableAmount) * 100) / 100;
    grossAmount = numericAmount;
  }

  const cgstAmount = Math.round((totalTax / 2) * 100) / 100;
  const sgstAmount = Math.round((totalTax - cgstAmount) * 100) / 100;

  return {
    taxableAmount,
    cgstRate: gstRate / 2,
    sgstRate: gstRate / 2,
    cgstAmount,
    sgstAmount,
    totalTax,
    grossAmount,
    gstEnabled: true,
    gstRate,
    taxMode,
  };
}

function normalizeInvoiceSettingsRow(row, schoolSetup = null) {
  const prefixRaw = String(row?.invoicePrefix || DEFAULT_INVOICE_SETTINGS.invoicePrefix)
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 10);

  return {
    id: row?.id || null,
    schoolDisplayName:
      row?.schoolDisplayName || schoolSetup?.schoolName || "Driving School",
    tagline: row?.tagline ?? DEFAULT_INVOICE_SETTINGS.tagline,
    gstin: row?.gstin || "",
    panOrRegNo: row?.panOrRegNo || "",
    address: row?.address || schoolSetup?.address || "",
    phone: row?.phone || schoolSetup?.contactPhone || "",
    email: row?.email || schoolSetup?.supportEmail || "",
    invoicePrefix: prefixRaw || "INV",
    gstEnabled: Boolean(row?.gstEnabled),
    gstRate: row?.gstRate != null ? Number(row.gstRate) : DEFAULT_INVOICE_SETTINGS.gstRate,
    taxMode: row?.taxMode === "EXCLUSIVE" ? "EXCLUSIVE" : "INCLUSIVE",
    sacCode: row?.sacCode || DEFAULT_INVOICE_SETTINGS.sacCode,
    logoDataUrl: row?.logoDataUrl || "",
    signatureDataUrl: row?.signatureDataUrl || "",
    termsNote: row?.termsNote || DEFAULT_INVOICE_SETTINGS.termsNote,
    updatedAt: row?.updatedAt || null,
  };
}

export async function getInvoiceSettings(systemId = null) {
  const schoolSetup = await prisma.schoolSetUp.findFirst().catch(() => null);
  const db = openFinanceDb();
  try {
    let row = null;
    if (systemId && systemId !== "__BYPASS_TENANT__") {
      row = db
        .prepare("SELECT * FROM SchoolInvoiceSettings WHERE systemID = ? LIMIT 1")
        .get(systemId);
    } else {
      row = db.prepare("SELECT * FROM SchoolInvoiceSettings LIMIT 1").get();
    }
    return normalizeInvoiceSettingsRow(row, schoolSetup);
  } finally {
    db.close();
  }
}

export async function saveInvoiceSettings(payload = {}, systemId = null) {
  const schoolSetup = await prisma.schoolSetUp.findFirst().catch(() => null);
  const db = openFinanceDb();
  try {
    let existing = null;
    if (systemId && systemId !== "__BYPASS_TENANT__") {
      existing = db
        .prepare("SELECT * FROM SchoolInvoiceSettings WHERE systemID = ? LIMIT 1")
        .get(systemId);
    } else {
      existing = db.prepare("SELECT * FROM SchoolInvoiceSettings LIMIT 1").get();
    }

    const prefix = String(payload.invoicePrefix || existing?.invoicePrefix || "INV")
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "")
      .slice(0, 10) || "INV";
    const gstRate = Number(payload.gstRate ?? existing?.gstRate ?? 18);
    const validGstRate = Number.isFinite(gstRate) && gstRate >= 0 && gstRate <= 40 ? gstRate : 18;
    const taxMode = payload.taxMode === "EXCLUSIVE" ? "EXCLUSIVE" : "INCLUSIVE";

    const fields = {
      schoolDisplayName: String(payload.schoolDisplayName ?? existing?.schoolDisplayName ?? schoolSetup?.schoolName ?? "").trim(),
      tagline: String(payload.tagline ?? existing?.tagline ?? DEFAULT_INVOICE_SETTINGS.tagline).trim(),
      gstin: String(payload.gstin ?? existing?.gstin ?? "").toUpperCase().trim(),
      panOrRegNo: String(payload.panOrRegNo ?? existing?.panOrRegNo ?? "").toUpperCase().trim(),
      address: String(payload.address ?? existing?.address ?? "").trim(),
      phone: String(payload.phone ?? existing?.phone ?? "").trim(),
      email: String(payload.email ?? existing?.email ?? "").trim(),
      invoicePrefix: prefix,
      gstEnabled: payload.gstEnabled ? 1 : 0,
      gstRate: validGstRate,
      taxMode,
      sacCode: String(payload.sacCode ?? existing?.sacCode ?? DEFAULT_INVOICE_SETTINGS.sacCode).trim(),
      logoDataUrl: payload.logoDataUrl !== undefined ? String(payload.logoDataUrl || "") : existing?.logoDataUrl || "",
      signatureDataUrl:
        payload.signatureDataUrl !== undefined
          ? String(payload.signatureDataUrl || "")
          : existing?.signatureDataUrl || "",
      termsNote: String(payload.termsNote ?? existing?.termsNote ?? DEFAULT_INVOICE_SETTINGS.termsNote).trim(),
    };

    if (existing) {
      db.prepare(
        `UPDATE SchoolInvoiceSettings SET
          schoolDisplayName = ?, tagline = ?, gstin = ?, panOrRegNo = ?,
          address = ?, phone = ?, email = ?, invoicePrefix = ?,
          gstEnabled = ?, gstRate = ?, taxMode = ?, sacCode = ?,
          logoDataUrl = ?, signatureDataUrl = ?, termsNote = ?,
          updatedAt = CURRENT_TIMESTAMP
        WHERE id = ?`
      ).run(
        fields.schoolDisplayName,
        fields.tagline,
        fields.gstin,
        fields.panOrRegNo,
        fields.address,
        fields.phone,
        fields.email,
        fields.invoicePrefix,
        fields.gstEnabled,
        fields.gstRate,
        fields.taxMode,
        fields.sacCode,
        fields.logoDataUrl,
        fields.signatureDataUrl,
        fields.termsNote,
        existing.id
      );
      const updated = db.prepare("SELECT * FROM SchoolInvoiceSettings WHERE id = ?").get(existing.id);
      return normalizeInvoiceSettingsRow(updated, schoolSetup);
    }

    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO SchoolInvoiceSettings (
        id, schoolDisplayName, tagline, gstin, panOrRegNo, address, phone, email,
        invoicePrefix, gstEnabled, gstRate, taxMode, sacCode, logoDataUrl,
        signatureDataUrl, termsNote, systemID
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      fields.schoolDisplayName,
      fields.tagline,
      fields.gstin,
      fields.panOrRegNo,
      fields.address,
      fields.phone,
      fields.email,
      fields.invoicePrefix,
      fields.gstEnabled,
      fields.gstRate,
      fields.taxMode,
      fields.sacCode,
      fields.logoDataUrl,
      fields.signatureDataUrl,
      fields.termsNote,
      systemId && systemId !== "__BYPASS_TENANT__" ? systemId : null
    );
    const created = db.prepare("SELECT * FROM SchoolInvoiceSettings WHERE id = ?").get(id);
    return normalizeInvoiceSettingsRow(created, schoolSetup);
  } finally {
    db.close();
  }
}

function openFinanceDb() {
  const dbPath = resolveDatabasePath();
  const db = new Database(dbPath);
  ensureFinanceTables(db);
  return db;
}

function getTenantWhereClause(systemId) {
  if (!systemId || systemId === "__BYPASS_TENANT__") {
    return { sql: "", params: [] };
  }
  return { sql: " WHERE systemID = ? ", params: [systemId] };
}

export function startOfLocalDay(date = new Date()) {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

export function startOfLocalWeek(date = new Date()) {
  const dayStart = startOfLocalDay(date);
  const dow = dayStart.getDay();
  const diffToMonday = dow === 0 ? 6 : dow - 1;
  dayStart.setDate(dayStart.getDate() - diffToMonday);
  return dayStart;
}

export function startOfLocalMonth(date = new Date()) {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
}

export function recordStudentPayment({
  studentId,
  studentName,
  studentMobile = "",
  packageName = "",
  amount,
  paymentMethod = "Cash",
  note = "",
  collectedAt = new Date().toISOString(),
  systemID = null,
}) {
  const numericAmount = Number(amount);
  if (!studentId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
    return null;
  }

  const db = openFinanceDb();
  try {
    const id = crypto.randomUUID();
    const normalizedDate = new Date(collectedAt);
    const isoDate = Number.isNaN(normalizedDate.getTime())
      ? new Date().toISOString()
      : normalizedDate.toISOString();

    db.prepare(
      `INSERT INTO StudentFeePayment (
        id, studentId, studentName, studentMobile, packageName,
        amount, paymentMethod, note, collectedAt, systemID
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      studentId,
      String(studentName || "Student"),
      studentMobile ? String(studentMobile) : null,
      packageName ? String(packageName) : null,
      Math.round(numericAmount * 100) / 100,
      PAYMENT_METHODS.includes(paymentMethod) ? paymentMethod : String(paymentMethod || "Cash"),
      note ? String(note).trim() : "",
      isoDate,
      systemID || null
    );

    return db.prepare("SELECT * FROM StudentFeePayment WHERE id = ?").get(id);
  } finally {
    db.close();
  }
}

export function listStudentPayments(systemId = null) {
  const db = openFinanceDb();
  try {
    const tenant = getTenantWhereClause(systemId);
    return db
      .prepare(
        `SELECT * FROM StudentFeePayment ${tenant.sql} ORDER BY datetime(collectedAt) DESC, datetime(createdAt) DESC`
      )
      .all(...tenant.params);
  } finally {
    db.close();
  }
}

export function createSchoolExpense({
  date,
  category = "Other",
  vehicleId = null,
  vehicleName = null,
  description,
  amount,
  status = "Paid",
  recordedBy = "Admin",
  systemID = null,
}) {
  const numericAmount = Number(amount);
  if (!description || !Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("Description and a positive amount are required.");
  }

  const dateStr =
    typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
      ? date.trim()
      : new Date().toISOString().slice(0, 10);

  const db = openFinanceDb();
  try {
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO SchoolExpense (
        id, date, category, vehicleId, vehicleName,
        description, amount, status, recordedBy, systemID
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      dateStr,
      String(category || "Other"),
      vehicleId || null,
      vehicleName || null,
      String(description).trim(),
      Math.round(numericAmount * 100) / 100,
      status === "Pending" ? "Pending" : "Paid",
      recordedBy ? String(recordedBy).trim() : "Admin",
      systemID || null
    );

    return db.prepare("SELECT * FROM SchoolExpense WHERE id = ?").get(id);
  } finally {
    db.close();
  }
}

export function listSchoolExpenses(systemId = null) {
  const db = openFinanceDb();
  try {
    const tenant = getTenantWhereClause(systemId);
    return db
      .prepare(
        `SELECT * FROM SchoolExpense ${tenant.sql} ORDER BY date DESC, datetime(createdAt) DESC`
      )
      .all(...tenant.params);
  } finally {
    db.close();
  }
}

export function updateSchoolExpenseStatus(id, status, systemId = null) {
  const db = openFinanceDb();
  try {
    const nextStatus = status === "Pending" ? "Pending" : "Paid";
    if (systemId && systemId !== "__BYPASS_TENANT__") {
      db.prepare("UPDATE SchoolExpense SET status = ? WHERE id = ? AND systemID = ?").run(
        nextStatus,
        id,
        systemId
      );
    } else {
      db.prepare("UPDATE SchoolExpense SET status = ? WHERE id = ?").run(nextStatus, id);
    }
    return db.prepare("SELECT * FROM SchoolExpense WHERE id = ?").get(id);
  } finally {
    db.close();
  }
}

export function deleteSchoolExpense(id, systemId = null) {
  const db = openFinanceDb();
  try {
    if (systemId && systemId !== "__BYPASS_TENANT__") {
      const info = db
        .prepare("DELETE FROM SchoolExpense WHERE id = ? AND systemID = ?")
        .run(id, systemId);
      return info.changes > 0;
    }
    const info = db.prepare("DELETE FROM SchoolExpense WHERE id = ?").run(id);
    return info.changes > 0;
  } finally {
    db.close();
  }
}

function parseExpenseDate(dateStr) {
  if (!dateStr) return null;
  const parsed = new Date(`${String(dateStr).slice(0, 10)}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDayKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function formatMonthKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Builds the complete Financial Management snapshot:
 * - Daily, Weekly, and Monthly Revenue, Expenses, and Net Profit
 * - Overall Revenue, Expenses breakdown (Operational + Payroll + WhatsApp), Net Profit & Margin
 * - Outstanding Student Fees list & totals
 * - Payment Collection History ledger (including legacy student payments backfill)
 * - Daily (14d), Weekly (8w), and Monthly (6m) Revenue vs Expense trends
 */
export async function getFinancialOverview(systemId = null, now = new Date()) {
  const [students, paymentCycles, paymentsTaken, sentMessages, token] = await Promise.all([
    prisma.student.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        instructor: { select: { id: true, name: true } },
        car: { select: { id: true, name: true } },
      },
    }),
    prisma.paymentCycle.findMany({
      include: { instructor: { select: { id: true, name: true } } },
    }),
    prisma.paymentTaken.findMany({
      include: {
        paymentCycle: {
          include: { instructor: { select: { id: true, name: true } } },
        },
      },
    }),
    prisma.messageQueue.findMany({
      where: { status: "SENT" },
      select: {
        sentAt: true,
        template: { select: { category: true } },
      },
    }),
    prisma.whatsAppToken.findFirst({
      select: { utilityRate: true },
    }),
  ]);

  const [invoiceSettings, recordedPayments, schoolExpenses] = [
    await getInvoiceSettings(systemId),
    listStudentPayments(systemId),
    listSchoolExpenses(systemId),
  ];

  // Merge recorded ledger rows with legacy student payments that predate StudentFeePayment
  const recordedByStudent = new Map();
  for (const row of recordedPayments) {
    recordedByStudent.set(row.studentId, (recordedByStudent.get(row.studentId) || 0) + Number(row.amount || 0));
  }

  const paymentLedger = recordedPayments.map((row) => ({
    id: row.id,
    studentId: row.studentId,
    studentName: row.studentName,
    studentMobile: row.studentMobile || "",
    packageName: row.packageName || "",
    amount: Number(row.amount || 0),
    paymentMethod: row.paymentMethod || "Cash",
    note: row.note || "",
    collectedAt: row.collectedAt,
    isLegacyBackfill: false,
  }));

  for (const student of students) {
    const paidOnStudent = Number(student.Amount_paid || 0);
    const ledgerSum = recordedByStudent.get(student.id) || 0;
    const unrecordedDelta = Math.round((paidOnStudent - ledgerSum) * 100) / 100;
    if (unrecordedDelta > 0) {
      paymentLedger.push({
        id: `legacy-${student.id}`,
        studentId: student.id,
        studentName: student.name,
        studentMobile: student.mobile || "",
        packageName: student.package_name || "",
        amount: unrecordedDelta,
        paymentMethod: "Cash",
        note: "Initial enrollment payment",
        collectedAt: (student.Course_Start_date || student.createdAt || now).toISOString(),
        isLegacyBackfill: true,
      });
    }
  }

  paymentLedger.sort((a, b) => new Date(b.collectedAt).getTime() - new Date(a.collectedAt).getTime());

  // Assign deterministic sequential invoice numbers chronologically (oldest = #0001)
  const chronological = [...paymentLedger].sort(
    (a, b) => new Date(a.collectedAt).getTime() - new Date(b.collectedAt).getTime()
  );
  const studentById = new Map(students.map((st) => [st.id, st]));
  const invoicePrefix = invoiceSettings.invoicePrefix || "INV";
  chronological.forEach((entry, idx) => {
    const dt = new Date(entry.collectedAt);
    const yr = Number.isNaN(dt.getTime()) ? now.getFullYear() : dt.getFullYear();
    entry.invoiceNumber = `${invoicePrefix}-${yr}-${String(idx + 1).padStart(4, "0")}`;
    entry.gstBreakup = computeGstBreakup(entry.amount, invoiceSettings);
    const st = studentById.get(entry.studentId);
    entry.studentTotalFee = st ? Number(st.Total_amount || 0) : entry.amount;
    entry.studentPaidTotal = st ? Number(st.Amount_paid || 0) : entry.amount;
    entry.studentRemainingDue = st ? Number(st.remaining_amount || 0) : 0;
  });

  // Build unified expense entries (Operational SchoolExpenses + Instructor Payroll + WhatsApp Spend)
  const unifiedExpenses = [];

  for (const exp of schoolExpenses) {
    unifiedExpenses.push({
      id: exp.id,
      date: exp.date,
      dateObj: parseExpenseDate(exp.date) || now,
      category: exp.category || "Other",
      description: exp.description,
      amount: Number(exp.amount || 0),
      status: exp.status || "Paid",
      source: "operational",
    });
  }

  for (const pt of paymentsTaken) {
    const amt = Number(pt.amount || 0);
    if (amt <= 0) continue;
    const dt = pt.takenAt ? new Date(pt.takenAt) : now;
    unifiedExpenses.push({
      id: `advance-${pt.id}`,
      date: formatDayKey(dt),
      dateObj: dt,
      category: "Instructor Payroll",
      description: `Salary advance — ${pt.paymentCycle?.instructor?.name || "Instructor"}`,
      amount: amt,
      status: "Paid",
      source: "payroll",
    });
  }

  for (const cycle of paymentCycles) {
    if (cycle.status !== "PAID") continue;
    const amt = Number(cycle.netAmount || 0);
    if (amt <= 0) continue;
    const dt = cycle.paidAt ? new Date(cycle.paidAt) : now;
    unifiedExpenses.push({
      id: `payroll-${cycle.id}`,
      date: formatDayKey(dt),
      dateObj: dt,
      category: "Instructor Payroll",
      description: `Monthly payroll — ${cycle.instructor?.name || "Instructor"}`,
      amount: amt,
      status: "Paid",
      source: "payroll",
    });
  }

  const utilityRate = token?.utilityRate != null ? Number(token.utilityRate) : 0.15;
  const marketingRate = 0.8;
  for (const msg of sentMessages) {
    if (!msg.sentAt) continue;
    const dt = new Date(msg.sentAt);
    const cost = msg.template?.category === "MARKETING" ? marketingRate : utilityRate;
    unifiedExpenses.push({
      id: `wa-${dt.getTime()}-${Math.random()}`,
      date: formatDayKey(dt),
      dateObj: dt,
      category: "WhatsApp API",
      description: "Automated WhatsApp notification",
      amount: cost,
      status: "Paid",
      source: "whatsapp",
    });
  }

  const todayStart = startOfLocalDay(now);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);

  const weekStart = startOfLocalWeek(now);
  const prevWeekStart = new Date(weekStart);
  prevWeekStart.setDate(prevWeekStart.getDate() - 7);

  const monthStart = startOfLocalMonth(now);
  const prevMonthStart = new Date(monthStart.getFullYear(), monthStart.getMonth() - 1, 1);

  const sumInRange = (items, dateAccessor, amountAccessor, start, end = null) => {
    let total = 0;
    let count = 0;
    for (const item of items) {
      const dt = dateAccessor(item);
      if (!dt || Number.isNaN(dt.getTime())) continue;
      if (start && dt < start) continue;
      if (end && dt >= end) continue;
      total += Number(amountAccessor(item) || 0);
      count++;
    }
    return { total: Math.round(total * 100) / 100, count };
  };

  // Period calculations
  const revDaily = sumInRange(
    paymentLedger,
    (p) => new Date(p.collectedAt),
    (p) => p.amount,
    todayStart,
    tomorrowStart
  );
  const revWeekly = sumInRange(
    paymentLedger,
    (p) => new Date(p.collectedAt),
    (p) => p.amount,
    weekStart,
    tomorrowStart
  );
  const revPrevWeek = sumInRange(
    paymentLedger,
    (p) => new Date(p.collectedAt),
    (p) => p.amount,
    prevWeekStart,
    weekStart
  );
  const revMonthly = sumInRange(
    paymentLedger,
    (p) => new Date(p.collectedAt),
    (p) => p.amount,
    monthStart,
    tomorrowStart
  );
  const revPrevMonth = sumInRange(
    paymentLedger,
    (p) => new Date(p.collectedAt),
    (p) => p.amount,
    prevMonthStart,
    monthStart
  );
  const revTotal = sumInRange(
    paymentLedger,
    (p) => new Date(p.collectedAt),
    (p) => p.amount,
    null,
    null
  );

  const paidExpenses = unifiedExpenses.filter((e) => e.status === "Paid");
  const expDaily = sumInRange(paidExpenses, (e) => e.dateObj, (e) => e.amount, todayStart, tomorrowStart);
  const expWeekly = sumInRange(paidExpenses, (e) => e.dateObj, (e) => e.amount, weekStart, tomorrowStart);
  const expMonthly = sumInRange(paidExpenses, (e) => e.dateObj, (e) => e.amount, monthStart, tomorrowStart);
  const expTotal = sumInRange(paidExpenses, (e) => e.dateObj, (e) => e.amount, null, null);

  const pendingExpensesTotal = unifiedExpenses
    .filter((e) => e.status === "Pending")
    .reduce((acc, e) => acc + Number(e.amount || 0), 0);

  // Outstanding Student Fees
  const outstandingStudents = students
    .filter((s) => Number(s.remaining_amount || 0) > 0)
    .map((s) => {
      const isOverdue = Boolean(s.reminderDate && new Date(s.reminderDate) <= now);
      return {
        id: s.id,
        name: s.name,
        mobile: s.mobile,
        packageName: s.package_name || "Course",
        instructorName: s.instructor?.name || "Unassigned",
        totalAmount: Number(s.Total_amount || 0),
        amountPaid: Number(s.Amount_paid || 0),
        remainingAmount: Number(s.remaining_amount || 0),
        remainingPercentage: Number(s.Remaining_percentage || 0),
        reminderDate: s.reminderDate ? new Date(s.reminderDate).toISOString() : null,
        isOverdue,
      };
    })
    .sort((a, b) => Number(b.isOverdue) - Number(a.isOverdue) || b.remainingAmount - a.remainingAmount);

  const outstandingTotal = outstandingStudents.reduce((s, st) => s + st.remainingAmount, 0);
  const overdueStudentsCount = outstandingStudents.filter((s) => s.isOverdue).length;
  const totalBilled = students.reduce((s, st) => s + Number(st.Total_amount || 0), 0);
  const collectionRate = totalBilled > 0 ? Math.round((revTotal.total / totalBilled) * 100) : 0;

  // Expense category breakdown
  const categoryMap = new Map();
  for (const exp of paidExpenses) {
    categoryMap.set(exp.category, (categoryMap.get(exp.category) || 0) + exp.amount);
  }
  const expenseBreakdown = Array.from(categoryMap.entries())
    .map(([category, amount]) => ({
      category,
      amount: Math.round(amount * 100) / 100,
      percentage: expTotal.total > 0 ? Math.round((amount / expTotal.total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Payment method breakdown
  const methodMap = new Map();
  for (const pay of paymentLedger) {
    const m = pay.paymentMethod || "Cash";
    methodMap.set(m, (methodMap.get(m) || 0) + pay.amount);
  }
  const paymentMethodBreakdown = Array.from(methodMap.entries())
    .map(([method, amount]) => ({
      method,
      amount: Math.round(amount * 100) / 100,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Trends: Daily (Last 14 days), Weekly (Last 8 weeks), Monthly (Last 6 months)
  const dailyTrend = [];
  for (let i = 13; i >= 0; i--) {
    const dayStart = new Date(todayStart);
    dayStart.setDate(todayStart.getDate() - i);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayStart.getDate() + 1);
    const rev = sumInRange(paymentLedger, (p) => new Date(p.collectedAt), (p) => p.amount, dayStart, dayEnd).total;
    const exp = sumInRange(paidExpenses, (e) => e.dateObj, (e) => e.amount, dayStart, dayEnd).total;
    dailyTrend.push({
      key: formatDayKey(dayStart),
      label: dayStart.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
      revenue: rev,
      expenses: exp,
      netProfit: Math.round((rev - exp) * 100) / 100,
    });
  }

  const weeklyTrend = [];
  for (let i = 7; i >= 0; i--) {
    const wStart = new Date(weekStart);
    wStart.setDate(weekStart.getDate() - i * 7);
    const wEnd = new Date(wStart);
    wEnd.setDate(wStart.getDate() + 7);
    const rev = sumInRange(paymentLedger, (p) => new Date(p.collectedAt), (p) => p.amount, wStart, wEnd).total;
    const exp = sumInRange(paidExpenses, (e) => e.dateObj, (e) => e.amount, wStart, wEnd).total;
    weeklyTrend.push({
      key: formatDayKey(wStart),
      label: wStart.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
      revenue: rev,
      expenses: exp,
      netProfit: Math.round((rev - exp) * 100) / 100,
    });
  }

  const monthlyTrend = [];
  for (let i = 5; i >= 0; i--) {
    const mStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const rev = sumInRange(paymentLedger, (p) => new Date(p.collectedAt), (p) => p.amount, mStart, mEnd).total;
    const exp = sumInRange(paidExpenses, (e) => e.dateObj, (e) => e.amount, mStart, mEnd).total;
    monthlyTrend.push({
      key: formatMonthKey(mStart),
      label: mStart.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
      revenue: rev,
      expenses: exp,
      netProfit: Math.round((rev - exp) * 100) / 100,
    });
  }

  const netTotal = Math.round((revTotal.total - expTotal.total) * 100) / 100;
  const profitMargin = revTotal.total > 0 ? Math.round((netTotal / revTotal.total) * 100) : 0;

  return {
    summary: {
      daily: {
        revenue: revDaily.total,
        expenses: expDaily.total,
        netProfit: Math.round((revDaily.total - expDaily.total) * 100) / 100,
        paymentCount: revDaily.count,
      },
      weekly: {
        revenue: revWeekly.total,
        previousRevenue: revPrevWeek.total,
        expenses: expWeekly.total,
        netProfit: Math.round((revWeekly.total - expWeekly.total) * 100) / 100,
        paymentCount: revWeekly.count,
      },
      monthly: {
        revenue: revMonthly.total,
        previousRevenue: revPrevMonth.total,
        expenses: expMonthly.total,
        netProfit: Math.round((revMonthly.total - expMonthly.total) * 100) / 100,
        paymentCount: revMonthly.count,
      },
      overall: {
        totalRevenue: revTotal.total,
        totalExpenses: expTotal.total,
        pendingExpenses: Math.round(pendingExpensesTotal * 100) / 100,
        netProfit: netTotal,
        profitMargin,
        totalBilled,
        collectionRate,
        outstandingFees: Math.round(outstandingTotal * 100) / 100,
        outstandingCount: outstandingStudents.length,
        overdueCount: overdueStudentsCount,
      },
    },
    trends: {
      daily: dailyTrend,
      weekly: weeklyTrend,
      monthly: monthlyTrend,
    },
    expenseBreakdown,
    paymentMethodBreakdown,
    outstandingStudents,
    collectionHistory: paymentLedger,
    expenses: schoolExpenses,
    unifiedExpenses,
    invoiceSettings,
  };
}

/**
 * Generates an Accountant (CA) export bundle scoped cleanly to an optional date range.
 */
export async function getCaExportBundle(
  systemId = null,
  { startDate = null, endDate = null } = {}
) {
  const overview = await getFinancialOverview(systemId);
  const start = startDate ? new Date(`${String(startDate).slice(0, 10)}T00:00:00`) : null;
  const end = endDate ? new Date(`${String(endDate).slice(0, 10)}T23:59:59.999`) : null;

  const inPeriod = (dateValue) => {
    if (!start && !end) return true;
    const dt = new Date(dateValue);
    if (Number.isNaN(dt.getTime())) return false;
    if (start && dt < start) return false;
    if (end && dt > end) return false;
    return true;
  };

  const invoices = overview.collectionHistory.filter((item) => inPeriod(item.collectedAt));
  const expenses = overview.unifiedExpenses
    .filter((item) => inPeriod(item.dateObj || item.date))
    .map((item) => ({
      id: item.id,
      date: item.date,
      category: item.category,
      description: item.description,
      amount: Number(item.amount || 0),
      status: item.status,
      source: item.source,
    }));

  const paidExpenses = expenses.filter((e) => e.status === "Paid");
  const grossRevenue = Math.round(
    invoices.reduce((sum, inv) => sum + Number(inv.gstBreakup?.grossAmount ?? inv.amount ?? 0), 0) * 100
  ) / 100;
  const taxableRevenue = Math.round(
    invoices.reduce((sum, inv) => sum + Number(inv.gstBreakup?.taxableAmount ?? inv.amount ?? 0), 0) * 100
  ) / 100;
  const totalCgst = Math.round(
    invoices.reduce((sum, inv) => sum + Number(inv.gstBreakup?.cgstAmount || 0), 0) * 100
  ) / 100;
  const totalSgst = Math.round(
    invoices.reduce((sum, inv) => sum + Number(inv.gstBreakup?.sgstAmount || 0), 0) * 100
  ) / 100;
  const totalExpenses = Math.round(
    paidExpenses.reduce((sum, exp) => sum + Number(exp.amount || 0), 0) * 100
  ) / 100;
  const payrollExpenses = Math.round(
    paidExpenses
      .filter((e) => e.source === "payroll")
      .reduce((sum, exp) => sum + Number(exp.amount || 0), 0) * 100
  ) / 100;
  const operationalExpenses = Math.round((totalExpenses - payrollExpenses) * 100) / 100;

  return {
    period: {
      startDate: startDate || null,
      endDate: endDate || null,
      generatedAt: new Date().toISOString(),
    },
    invoiceSettings: overview.invoiceSettings,
    summary: {
      invoiceCount: invoices.length,
      grossRevenue,
      taxableRevenue,
      cgstCollected: totalCgst,
      sgstCollected: totalSgst,
      totalGstCollected: Math.round((totalCgst + totalSgst) * 100) / 100,
      totalExpenses,
      operationalExpenses,
      payrollExpenses,
      netProfit: Math.round((taxableRevenue - totalExpenses) * 100) / 100,
      outstandingDues: overview.summary.overall.outstandingFees,
      outstandingCount: overview.summary.overall.outstandingCount,
    },
    invoices,
    expenses,
    outstandingStudents: overview.outstandingStudents,
  };
}
