import express from "express";
import { verifyAndSaveWhatsAppToken, saveWhatsAppToken, autoRegisterNumber } from "../../controllers/whatsapp.controller/whatsapp.controller.js";
import { getTemplates, createTemplate } from "../../controllers/whatsapp.controller/template.controller.js";
import { getSettings, updateSettings } from "../../controllers/whatsapp.controller/settings.controller.js";
import {
  getWhatsAppLockStatus,
  unlockWhatsAppSetup,
  lockWhatsAppSetup,
  setWhatsAppLockPassword,
  resetWhatsAppLockPassword,
} from "../../controllers/whatsapp.controller/lock.controller.js";
import { requireWhatsAppUnlocked } from "../../config/whatsappLock.js";

const router = express.Router();

router.get("/whatsapp/lock-status", getWhatsAppLockStatus);
router.post("/whatsapp/lock/unlock", unlockWhatsAppSetup);
router.post("/whatsapp/lock/lock", lockWhatsAppSetup);
router.post("/whatsapp/lock/set", setWhatsAppLockPassword);
router.post("/whatsapp/lock/reset", (req, res) => resetWhatsAppLockPassword(req, res));

router.post("/whatsapp/verify-setup", requireWhatsAppUnlocked, verifyAndSaveWhatsAppToken);
router.post("/whatsapp/save-token", requireWhatsAppUnlocked, saveWhatsAppToken);
router.get("/whatsapp/register-number", requireWhatsAppUnlocked, autoRegisterNumber);
router.get("/whatsapp/templates", getTemplates);
router.post("/whatsapp/templates", requireWhatsAppUnlocked, createTemplate);
router.get("/whatsapp/settings", getSettings);
router.post("/whatsapp/settings", requireWhatsAppUnlocked, updateSettings);

export default router;
