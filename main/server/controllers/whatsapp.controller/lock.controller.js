import prisma from "../../config/database.js";
import {
  findSchoolLockRecord,
  getActiveTenantKey,
  hashLockPassword,
  isUnlockTokenValid,
  issueUnlockToken,
  revokeTenantUnlockTokens,
  revokeUnlockToken,
  verifyLockPassword,
} from "../../config/whatsappLock.js";

const AUTH_API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "https://backend-for-drawing-school.vercel.app"
).replace(/\/+$/, "");

function buildIdentifierPayload(rawValue) {
  const value = String(rawValue || "").trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return { email: value };
  }
  if (/^\+?\d+$/.test(value)) {
    return { mobileNumber: value };
  }
  return { businessName: value };
}

export async function getWhatsAppLockStatus(req, res) {
  try {
    const school = await findSchoolLockRecord(prisma);
    const hasLock = Boolean(school?.whatsappLockHash);
    const token = req.headers?.["x-whatsapp-unlock-token"];
    const tenantKey = getActiveTenantKey(req);
    const unlocked = !hasLock || isUnlockTokenValid(token, tenantKey);

    return res.status(200).json({
      status: true,
      data: {
        hasLock,
        unlocked,
        schoolConfigured: Boolean(school),
      },
    });
  } catch (error) {
    console.error("[whatsappLock] Failed to get lock status:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to check WhatsApp Setup lock status.",
    });
  }
}

export async function unlockWhatsAppSetup(req, res) {
  try {
    const { password } = req.body || {};
    const school = await findSchoolLockRecord(prisma);

    if (!school?.whatsappLockHash) {
      return res.status(200).json({
        status: true,
        message: "No lock password is set.",
        data: {
          hasLock: false,
          unlocked: true,
          unlockToken: null,
        },
      });
    }

    if (typeof password !== "string" || !password) {
      return res.status(400).json({
        status: false,
        unlocked: false,
        message: "Password is required to unlock WhatsApp Setup.",
      });
    }

    if (!verifyLockPassword(password, school.whatsappLockHash)) {
      return res.status(401).json({
        status: false,
        unlocked: false,
        message: "Incorrect password. Access denied.",
      });
    }

    const tenantKey = getActiveTenantKey(req);
    const unlockToken = issueUnlockToken(tenantKey);

    return res.status(200).json({
      status: true,
      message: "WhatsApp Setup unlocked.",
      data: {
        hasLock: true,
        unlocked: true,
        unlockToken,
      },
    });
  } catch (error) {
    console.error("[whatsappLock] Unlock error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to unlock WhatsApp Setup.",
    });
  }
}

export async function lockWhatsAppSetup(req, res) {
  try {
    const token = req.headers?.["x-whatsapp-unlock-token"];
    revokeUnlockToken(token);
    return res.status(200).json({
      status: true,
      message: "WhatsApp Setup locked.",
      data: {
        unlocked: false,
      },
    });
  } catch (error) {
    console.error("[whatsappLock] Lock error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to lock WhatsApp Setup.",
    });
  }
}

export async function setWhatsAppLockPassword(req, res) {
  try {
    const { currentPassword, newPassword, removeLock = false } = req.body || {};
    let school = await findSchoolLockRecord(prisma);

    if (school?.whatsappLockHash) {
      if (typeof currentPassword !== "string" || !currentPassword) {
        return res.status(401).json({
          status: false,
          message: "Current password is required.",
        });
      }
      if (!verifyLockPassword(currentPassword, school.whatsappLockHash)) {
        return res.status(401).json({
          status: false,
          message: "Current password is incorrect.",
        });
      }
    }

    const tenantKey = getActiveTenantKey(req);

    if (removeLock) {
      if (school) {
        await prisma.schoolSetUp.update({
          where: { id: school.id },
          data: { whatsappLockHash: null },
        });
      }
      revokeTenantUnlockTokens(tenantKey);

      return res.status(200).json({
        status: true,
        message: "WhatsApp Setup password lock removed.",
        data: {
          hasLock: false,
          unlocked: true,
          unlockToken: null,
        },
      });
    }

    let nextHash;
    try {
      nextHash = hashLockPassword(newPassword);
    } catch (err) {
      return res.status(400).json({
        status: false,
        message: err.message,
      });
    }

    if (school) {
      await prisma.schoolSetUp.update({
        where: { id: school.id },
        data: { whatsappLockHash: nextHash },
      });
    } else {
      school = await prisma.schoolSetUp.create({
        data: {
          school_name: "Driving School",
          contact_Number: "",
          support_Email: "",
          address: "",
          whatsappLockHash: nextHash,
        },
      });
    }

    revokeTenantUnlockTokens(tenantKey);
    const unlockToken = issueUnlockToken(tenantKey);

    return res.status(200).json({
      status: true,
      message: currentPassword
        ? "WhatsApp Setup password updated."
        : "WhatsApp Setup password lock enabled.",
      data: {
        hasLock: true,
        unlocked: true,
        unlockToken,
      },
    });
  } catch (error) {
    console.error("[whatsappLock] Set password error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to save WhatsApp Setup lock password.",
    });
  }
}

export async function resetWhatsAppLockPassword(req, res, { fetchFn = fetch } = {}) {
  try {
    const { identifier, accountPassword, newPassword } = req.body || {};

    let nextHash;
    try {
      nextHash = hashLockPassword(newPassword);
    } catch (err) {
      return res.status(400).json({
        status: false,
        message: err.message,
      });
    }

    const tenantKey = getActiveTenantKey(req);
    const isDemoTenant = tenantKey === "demo-school-tenant";

    if (!isDemoTenant) {
      const trimmedIdentifier = String(identifier || "").trim();
      if (!trimmedIdentifier || typeof accountPassword !== "string" || !accountPassword) {
        return res.status(400).json({
          status: false,
          message: "Account identifier and account password are required to reset the lock.",
        });
      }

      let authRes;
      try {
        authRes = await fetchFn(`${AUTH_API_BASE}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...buildIdentifierPayload(trimmedIdentifier),
            password: accountPassword,
          }),
        });
      } catch {
        return res.status(503).json({
          status: false,
          message: "Internet connection is required to verify your account password and reset the lock.",
        });
      }

      const authJson = await authRes.json().catch(() => ({}));
      const authData = authJson?.data || (authJson?.accessToken ? authJson : null);

      if (!authRes.ok || authJson?.success === false || !authData) {
        return res.status(401).json({
          status: false,
          message: authJson?.message || "Account password is incorrect. Could not verify owner identity.",
        });
      }

      const verifiedId =
        authData.systemUserId ||
        authData.systemId ||
        authData.userId ||
        authData._id ||
        authData.id;

      if (tenantKey !== "__DEFAULT__" && (!verifiedId || String(verifiedId) !== tenantKey)) {
        return res.status(403).json({
          status: false,
          message: "Verified account does not match the signed-in school.",
        });
      }
    }

    const school = await findSchoolLockRecord(prisma);
    if (school) {
      await prisma.schoolSetUp.update({
        where: { id: school.id },
        data: { whatsappLockHash: nextHash },
      });
    } else {
      await prisma.schoolSetUp.create({
        data: {
          school_name: "Driving School",
          contact_Number: "",
          support_Email: "",
          address: "",
          whatsappLockHash: nextHash,
        },
      });
    }

    revokeTenantUnlockTokens(tenantKey);
    const unlockToken = issueUnlockToken(tenantKey);

    return res.status(200).json({
      status: true,
      message: "WhatsApp Setup password reset successfully.",
      data: {
        hasLock: true,
        unlocked: true,
        unlockToken,
      },
    });
  } catch (error) {
    console.error("[whatsappLock] Reset password error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to reset WhatsApp Setup lock password.",
    });
  }
}
