import express from "express";
import {
  addExpenseController,
  collectStudentFeeController,
  deleteExpenseController,
  getCaExportBundleController,
  getExpensesController,
  getFinanceOverviewController,
  getInvoiceSettingsController,
  saveInvoiceSettingsController,
  updateExpenseController,
} from "../controllers/finance.controller.js";

const financeRoute = express.Router();

financeRoute.get("/overview", getFinanceOverviewController);
financeRoute.post("/collect-payment", collectStudentFeeController);
financeRoute.get("/expenses", getExpensesController);
financeRoute.post("/expenses", addExpenseController);
financeRoute.patch("/expenses/:id", updateExpenseController);
financeRoute.delete("/expenses/:id", deleteExpenseController);
financeRoute.get("/invoice-settings", getInvoiceSettingsController);
financeRoute.put("/invoice-settings", saveInvoiceSettingsController);
financeRoute.get("/ca-export", getCaExportBundleController);

export default financeRoute;
