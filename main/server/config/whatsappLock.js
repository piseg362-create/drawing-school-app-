import crypto from "node:crypto";
import prisma, { als } from "./database.js";

const UNLOCK_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MIN_PASSWORD_LENGTH = 4;

const unlockTokens = new Map();

export function getActiveTenantKey(req) {
  const storeId = als.getStore();
  if (storeId && storeId !== "__BYPASS_TENANT__") {
    return String(storeId);
  }
  const headerId = req?.headers?.["x-system-id"] || req?.headers?.["systemid"];
  if (typeof headerId === "string" && headerId.trim()) {
    return headerId.trim();
  }
  return "__DEFAULT__";
}

export function hashLockPassword(password) {
  if (typeof password !== "string" || password.trim().length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyLockPassword(password, storedHash) {
  if (typeof password !== "string" || typeof storedHash !== "string") {
    return false;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const expectedBuf = Buffer.from(expectedHex, "hex");
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

function pruneExpiredTokens(now = Date.now()) {
  for (const [token, entry] of unlockTokens.entries()) {
    if (entry.expiresAt <= now) {
      unlockTokens.delete(token);
    }
  }
}

export function issueUnlockToken(tenantKey, ttlMs = UNLOCK_TTL_MS) {
  const now = Date.now();
  pruneExpiredTokens(now);
  const token = crypto.randomBytes(32).toString("hex");
  unlockTokens.set(token, {
    tenantKey: String(tenantKey || "__DEFAULT__"),
    expiresAt: now + ttlMs,
  });
  return token;
}

export function isUnlockTokenValid(token, tenantKey) {
  if (typeof token !== "string" || !token.trim()) return false;
  const now = Date.now();
  const entry = unlockTokens.get(token.trim());
  if (!entry) return false;
  if (entry.expiresAt <= now) {
    unlockTokens.delete(token.trim());
    return false;
  }
  return entry.tenantKey === String(tenantKey || "__DEFAULT__");
}

export function revokeUnlockToken(token) {
  if (typeof token === "string" && token.trim()) {
    unlockTokens.delete(token.trim());
  }
}

export function revokeTenantUnlockTokens(tenantKey) {
  const key = String(tenantKey || "__DEFAULT__");
  for (const [token, entry] of unlockTokens.entries()) {
    if (entry.tenantKey === key) {
      unlockTokens.delete(token);
    }
  }
}

export async function findSchoolLockRecord(dbClient = prisma) {
  return dbClient.schoolSetUp.findFirst({
    select: {
      id: true,
      whatsappLockHash: true,
    },
  });
}

/**
 * Express middleware that blocks WhatsApp Setup mutations when a lock password
 * is configured and no valid x-whatsapp-unlock-token header is provided.
 */
export async function requireWhatsAppUnlocked(req, res, next) {
  try {
    const school = await findSchoolLockRecord(prisma);
    if (!school?.whatsappLockHash) {
      return next();
    }

    const token = req.headers?.["x-whatsapp-unlock-token"];
    const tenantKey = getActiveTenantKey(req);

    if (!isUnlockTokenValid(token, tenantKey)) {
      return res.status(403).json({
        status: false,
        locked: true,
        message: "WhatsApp Setup is locked. Enter the password to make changes.",
      });
    }

    return next();
  } catch (error) {
    console.error("[whatsappLock] Middleware error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to verify WhatsApp Setup lock status.",
    });
  }
}
