import prisma, { als } from "../../config/database.js";
import {
  cancelPendingMessages,
  findActiveWhatsAppToken,
  getMonthlyWhatsAppSpend,
  getWhatsAppSendingBlockReason,
} from "../../config/whatsappPolicy.js";

export const getSettings = async (req, res) => {
  try {
    const token = await findActiveWhatsAppToken(prisma);
    if (!token) return res.status(404).json({ status: false, message: "Not setup" });

    const {
      monthSpend,
      monthlyBudget,
      utilityRate,
      monthSentCount,
      budgetReached,
    } = await getMonthlyWhatsAppSpend(token, prisma);

    return res.status(200).json({
      status: true,
      data: {
        safeMode: Boolean(token.safeMode),
        switchOffMode: Boolean(token.switchOffMode),
        defaultLanguage: token.defaultLanguage || "en",
        monthlyBudget,
        utilityRate,
        currentMonthSpend: Number(monthSpend.toFixed(2)),
        monthSentCount,
        budgetReached,
      }
    });
  } catch (error) {
    console.error("[updateSettings] Error updating WhatsApp settings:", error?.message || error);
    return res.status(500).json({ status: false, message: error?.message || "Server error" });
  }
};

export const updateSettings = async (req, res) => {
  try {
    const { safeMode, defaultLanguage, switchOffMode, monthlyBudget, utilityRate } = req.body || {};
    const token = await findActiveWhatsAppToken(prisma);
    if (!token) return res.status(404).json({ status: false, message: "Not setup" });
    
    const updateData = {};
    if (safeMode !== undefined) updateData.safeMode = Boolean(safeMode);
    if (switchOffMode !== undefined) updateData.switchOffMode = Boolean(switchOffMode);
    if (defaultLanguage !== undefined) updateData.defaultLanguage = String(defaultLanguage);
    if (monthlyBudget !== undefined) updateData.monthlyBudget = Math.max(0, Number(monthlyBudget));
    if (utilityRate !== undefined) updateData.utilityRate = Math.max(0.01, Number(utilityRate));

    const updated = await als.run('__BYPASS_TENANT__', () =>
      prisma.whatsAppToken.update({
        where: { id: token.id },
        data: updateData
      })
    );

    let cancelledPendingCount = 0;
    const blockStatus = await getWhatsAppSendingBlockReason(prisma, updated);
    if (blockStatus.blocked) {
      cancelledPendingCount = await cancelPendingMessages(blockStatus.reason, prisma);
      if (cancelledPendingCount > 0) {
        console.log(`🛑 [updateSettings] ${blockStatus.reason} Cancelled ${cancelledPendingCount} pending message(s).`);
      }
    }
    
    return res.status(200).json({
      status: true,
      message: "Settings updated",
      data: {
        safeMode: updated.safeMode,
        switchOffMode: Boolean(updated.switchOffMode),
        defaultLanguage: updated.defaultLanguage,
        monthlyBudget: Number(updated.monthlyBudget) || 150.0,
        utilityRate: Number(updated.utilityRate) || 0.15,
        cancelledPendingCount
      }
    });
  } catch (error) {
    console.error("[updateSettings] Error updating WhatsApp settings:", error?.message || error);
    return res.status(500).json({ status: false, message: error?.message || "Server error" });
  }
};
