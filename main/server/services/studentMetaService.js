import Database from "better-sqlite3";
import { resolveDatabasePath } from "../config/storagePaths.js";
import { ensureColumnsExist } from "./studentMetaSchemaHelper.js";

export const DEFAULT_DOCUMENT_CHECKLIST = {
  llVerified: false,
  llNumber: "",
  llExpiryDate: "",
  idProofVerified: false,
  photosSubmitted: false,
  form1aSubmitted: false,
  docNotes: "",
};

export const TRAINING_MILESTONES = [
  { key: "controls", label: "Vehicle Controls & Mirrors" },
  { key: "clutchGear", label: "Clutch Control & Gear Shifting" },
  { key: "steering", label: "Steering & Lane Discipline" },
  { key: "cityTraffic", label: "City Traffic & Signals" },
  { key: "reverseParking", label: "Reverse Driving & Parking" },
  { key: "parallelParking", label: "Parallel & Slope Parking" },
  { key: "highway", label: "Highway & Overtaking" },
  { key: "mockTest", label: "RTO Track Mock Test" },
];

export const DEFAULT_TRAINING_SKILLS = TRAINING_MILESTONES.reduce((acc, m) => {
  acc[m.key] = false;
  return acc;
}, {});

function openMetaDb() {
  const dbPath = resolveDatabasePath();
  const db = new Database(dbPath);
  ensureColumnsExist(db);
  return db;
}

function safeParseJson(raw, fallback) {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function normalizeDocuments(rawDocs = {}) {
  return {
    ...DEFAULT_DOCUMENT_CHECKLIST,
    llVerified: Boolean(rawDocs.llVerified),
    llNumber: typeof rawDocs.llNumber === "string" ? rawDocs.llNumber.trim() : "",
    llExpiryDate: typeof rawDocs.llExpiryDate === "string" ? rawDocs.llExpiryDate.trim() : "",
    idProofVerified: Boolean(rawDocs.idProofVerified),
    photosSubmitted: Boolean(rawDocs.photosSubmitted),
    form1aSubmitted: Boolean(rawDocs.form1aSubmitted),
    docNotes: typeof rawDocs.docNotes === "string" ? rawDocs.docNotes.trim() : "",
  };
}

export function normalizeSkills(rawSkills = {}) {
  const normalized = {};
  for (const milestone of TRAINING_MILESTONES) {
    normalized[milestone.key] = Boolean(rawSkills[milestone.key]);
  }
  return normalized;
}

export function computeDocumentStats(documents) {
  const checks = [
    documents.llVerified,
    documents.idProofVerified,
    documents.photosSubmitted,
    documents.form1aSubmitted,
  ];
  const completed = checks.filter(Boolean).length;
  return {
    completedCount: completed,
    totalCount: checks.length,
    isComplete: completed === checks.length,
  };
}

export function computeSkillStats(skills) {
  const total = TRAINING_MILESTONES.length;
  const completed = TRAINING_MILESTONES.filter((m) => Boolean(skills[m.key])).length;
  return {
    completedCount: completed,
    totalCount: total,
    percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
  };
}

export function getStudentMeta(studentId, systemId = null) {
  const db = openMetaDb();
  try {
    const row = systemId
      ? db
          .prepare(
            "SELECT * FROM StudentProfileMeta WHERE studentId = ? AND (systemID = ? OR systemID IS NULL)"
          )
          .get(studentId, systemId)
      : db.prepare("SELECT * FROM StudentProfileMeta WHERE studentId = ?").get(studentId);

    const documents = normalizeDocuments(safeParseJson(row?.documentsJson, {}));
    const skills = normalizeSkills(safeParseJson(row?.skillsJson, {}));

    return {
      studentId,
      documents,
      documentStats: computeDocumentStats(documents),
      skills,
      skillStats: computeSkillStats(skills),
      trainerRemarks: row?.trainerRemarks || "",
      certificateIssuedAt: row?.certificateIssuedAt || null,
      photoDataUrl: row?.photoDataUrl || null,
    };
  } finally {
    db.close();
  }
}

export function getBulkStudentMeta(studentIds = [], systemId = null) {
  const map = new Map();
  if (!studentIds.length) return map;

  const db = openMetaDb();
  try {
    const placeholders = studentIds.map(() => "?").join(",");
    const query = systemId
      ? `SELECT * FROM StudentProfileMeta WHERE studentId IN (${placeholders}) AND (systemID = ? OR systemID IS NULL)`
      : `SELECT * FROM StudentProfileMeta WHERE studentId IN (${placeholders})`;
    const params = systemId ? [...studentIds, systemId] : studentIds;
    const rows = db.prepare(query).all(...params);

    for (const row of rows) {
      const documents = normalizeDocuments(safeParseJson(row.documentsJson, {}));
      const skills = normalizeSkills(safeParseJson(row.skillsJson, {}));
      map.set(row.studentId, {
        studentId: row.studentId,
        documents,
        documentStats: computeDocumentStats(documents),
        skills,
        skillStats: computeSkillStats(skills),
        trainerRemarks: row.trainerRemarks || "",
        certificateIssuedAt: row.certificateIssuedAt || null,
        photoDataUrl: row.photoDataUrl || null,
      });
    }
    return map;
  } finally {
    db.close();
  }
}

export function saveStudentDocuments(studentId, documentsPatch = {}, systemId = null) {
  const existing = getStudentMeta(studentId, systemId);
  const nextDocs = normalizeDocuments({ ...existing.documents, ...documentsPatch });

  const db = openMetaDb();
  try {
    db.prepare(
      `INSERT INTO StudentProfileMeta (studentId, systemID, documentsJson, skillsJson, trainerRemarks, certificateIssuedAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(studentId) DO UPDATE SET
         systemID = COALESCE(excluded.systemID, StudentProfileMeta.systemID),
         documentsJson = excluded.documentsJson,
         updatedAt = CURRENT_TIMESTAMP`
    ).run(
      studentId,
      systemId,
      JSON.stringify(nextDocs),
      JSON.stringify(existing.skills),
      existing.trainerRemarks,
      existing.certificateIssuedAt
    );
  } finally {
    db.close();
  }

  return getStudentMeta(studentId, systemId);
}

export function saveStudentProgress(
  studentId,
  { skills, trainerRemarks, certificateIssuedAt } = {},
  systemId = null
) {
  const existing = getStudentMeta(studentId, systemId);
  const nextSkills =
    skills !== undefined ? normalizeSkills({ ...existing.skills, ...skills }) : existing.skills;
  const nextRemarks =
    trainerRemarks !== undefined ? String(trainerRemarks || "").trim() : existing.trainerRemarks;
  const nextCertAt =
    certificateIssuedAt !== undefined ? certificateIssuedAt : existing.certificateIssuedAt;

  const db = openMetaDb();
  try {
    db.prepare(
      `INSERT INTO StudentProfileMeta (studentId, systemID, documentsJson, skillsJson, trainerRemarks, certificateIssuedAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(studentId) DO UPDATE SET
         systemID = COALESCE(excluded.systemID, StudentProfileMeta.systemID),
         skillsJson = excluded.skillsJson,
         trainerRemarks = excluded.trainerRemarks,
         certificateIssuedAt = excluded.certificateIssuedAt,
         updatedAt = CURRENT_TIMESTAMP`
    ).run(
      studentId,
      systemId,
      JSON.stringify(existing.documents),
      JSON.stringify(nextSkills),
      nextRemarks,
      nextCertAt
    );
  } finally {
    db.close();
  }

  return getStudentMeta(studentId, systemId);
}

export function normalizeStudentPhotoDataUrl(rawPhoto) {
  if (rawPhoto === null || rawPhoto === undefined || rawPhoto === "") {
    return null;
  }
  const str = String(rawPhoto).trim();
  if (!str) return null;
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(str)) {
    throw new Error("Photo must be a valid PNG, JPG, or WEBP image.");
  }
  if (str.length > 4 * 1024 * 1024) {
    throw new Error("Photo image is too large (max 4MB). Please choose a lower resolution.");
  }
  return str;
}

export function saveStudentPhoto(studentId, rawPhotoDataUrl, systemId = null) {
  const existing = getStudentMeta(studentId, systemId);
  const nextPhoto = normalizeStudentPhotoDataUrl(rawPhotoDataUrl);

  const db = openMetaDb();
  try {
    db.prepare(
      `INSERT INTO StudentProfileMeta (studentId, systemID, documentsJson, skillsJson, trainerRemarks, certificateIssuedAt, photoDataUrl, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(studentId) DO UPDATE SET
         systemID = COALESCE(excluded.systemID, StudentProfileMeta.systemID),
         photoDataUrl = excluded.photoDataUrl,
         updatedAt = CURRENT_TIMESTAMP`
    ).run(
      studentId,
      systemId,
      JSON.stringify(existing.documents),
      JSON.stringify(existing.skills),
      existing.trainerRemarks,
      existing.certificateIssuedAt,
      nextPhoto
    );
  } finally {
    db.close();
  }

  return getStudentMeta(studentId, systemId);
}
