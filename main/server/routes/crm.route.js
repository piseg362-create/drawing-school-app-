import express from "express";
import {
  createEnquiryController,
  deleteEnquiryController,
  getEnquiriesController,
  getReferralsController,
  updateEnquiryController,
} from "../controllers/crm.controller.js";

const router = express.Router();

router.get("/enquiries", getEnquiriesController);
router.post("/enquiries", createEnquiryController);
router.put("/enquiries/:id", updateEnquiryController);
router.delete("/enquiries/:id", deleteEnquiryController);
router.get("/referrals", getReferralsController);

export default router;
