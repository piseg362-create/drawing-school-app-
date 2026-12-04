import prisma, { als } from "./database.js";

const MARKETING_RATE = 0.80;

/**
 * Resolve the active WhatsAppToken record, falling back to bypassing tenant scope
 * when no tenant-scoped token is found.
 */
export async function findActiveWhatsAppToken(dbClient = prisma) {
  let token = await dbClient.whatsAppToken.findFirst();
  if (!token && dbClient === prisma) {
    token = await als.run("__BYPASS_TENANT__", () => prisma.whatsAppToken.findFirst());
  }
  return token;
}

/**
 * Calculate the current calendar month's estimated Meta API spend and sent count.
 */
export async function getMonthlyWhatsAppSpend(token, dbClient = prisma) {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const monthMessages = await dbClient.messageQueue.findMany({
    where: {
      status: "SENT",
      sentAt: { gte: startOfMonth },
    },
    select: {
      template: {
        select: { category: true },
      },
    },
  });

  const utilityRate = token?.utilityRate != null ? Number(token.utilityRate) : 0.15;
  let monthSpend = 0;
  for (const msg of monthMessages) {
    if (msg.template?.category === "MARKETING") {
      monthSpend += MARKETING_RATE;
    } else {
      monthSpend += utilityRate;
    }
  }

  const monthlyBudget = Number(token?.monthlyBudget) || 150.0;

  return {
    monthSpend,
    monthlyBudget,
    utilityRate,
    monthSentCount: monthMessages.length,
    budgetReached: Boolean(token?.safeMode) && monthSpend >= monthlyBudget,
  };
}

/**
 * Determine whether automated WhatsApp message queuing/sending is currently blocked
 * by Switch Off Mode or Safe Mode (monthly budget cap reached).
 */
export async function getWhatsAppSendingBlockReason(dbClient = prisma, existingToken = null) {
  const token = existingToken || (await findActiveWhatsAppToken(dbClient));
  if (!token) {
    return { blocked: false, reason: null, code: null, token: null };
  }

  if (token.switchOffMode) {
    return {
      blocked: true,
      code: "SWITCH_OFF_MODE",
      reason: "Switch Off Mode is active. Automated WhatsApp messaging is disabled.",
      token,
    };
  }

  if (token.safeMode) {
    const spendInfo = await getMonthlyWhatsAppSpend(token, dbClient);
    if (spendInfo.budgetReached) {
      return {
        blocked: true,
        code: "SAFE_MODE_BUDGET_REACHED",
        reason: `Safe Mode monthly budget of ₹${spendInfo.monthlyBudget} reached (Current Spend: ₹${spendInfo.monthSpend.toFixed(2)}).`,
        ...spendInfo,
        token,
      };
    }
    return {
      blocked: false,
      reason: null,
      code: null,
      ...spendInfo,
      token,
    };
  }

  return { blocked: false, reason: null, code: null, token };
}

/**
 * Cancel all PENDING messages in the queue so they will not be dispatched
 * later when Switch Off Mode or Safe Mode is turned off.
 */
export async function cancelPendingMessages(reason, dbClient = prisma) {
  const result = await dbClient.messageQueue.updateMany({
    where: {
      status: "PENDING",
    },
    data: {
      status: "FAILED",
      processingAt: null,
      lastError: reason,
    },
  });
  return result.count || 0;
}
