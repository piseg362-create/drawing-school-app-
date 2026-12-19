import prisma, { als } from "../config/database.js";
import {
  createSchoolExpense,
  deleteSchoolExpense,
  getCaExportBundle,
  getFinancialOverview,
  getInvoiceSettings,
  listSchoolExpenses,
  recordStudentPayment,
  saveInvoiceSettings,
  updateSchoolExpenseStatus,
} from "../services/financeService.js";

function getSystemId(req) {
  return als.getStore() || req.headers["x-system-id"] || null;
}

export async function getFinanceOverviewController(req, res) {
  try {
    const systemId = getSystemId(req);
    const [overview, cars] = await Promise.all([
      getFinancialOverview(systemId),
      prisma.car.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, car_Number: true },
      }),
    ]);

    return res.status(200).json({
      status: true,
      data: {
        ...overview,
        cars,
      },
    });
  } catch (error) {
    console.error("Error loading financial overview:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to load financial overview",
    });
  }
}

export async function collectStudentFeeController(req, res) {
  try {
    const systemId = getSystemId(req);
    const {
      studentId,
      amount,
      paymentMethod = "Cash",
      note = "",
      collectedAt,
    } = req.body || {};

    const numericAmount = Number(amount);
    if (!studentId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        status: false,
        message: "studentId and a positive payment amount are required.",
      });
    }

    const student = await prisma.student.findFirst({ where: { id: studentId } });
    if (!student) {
      return res.status(404).json({ status: false, message: "Student not found." });
    }

    const remainingBefore = Number(student.remaining_amount || 0);
    if (remainingBefore <= 0) {
      return res.status(400).json({
        status: false,
        message: "This student has no outstanding fee balance.",
      });
    }

    if (numericAmount > remainingBefore) {
      return res.status(400).json({
        status: false,
        message: `Payment amount (₹${numericAmount}) cannot exceed remaining due (₹${remainingBefore}).`,
      });
    }

    const nextPaid = Math.round((Number(student.Amount_paid || 0) + numericAmount) * 100) / 100;
    const totalAmount = Number(student.Total_amount || nextPaid);
    const nextRemaining = Math.max(0, Math.round((totalAmount - nextPaid) * 100) / 100);
    const nextRemainingPct =
      totalAmount > 0 ? Math.round((nextRemaining / totalAmount) * 100) : 0;

    const updatedStudent = await prisma.student.update({
      where: { id: student.id },
      data: {
        Amount_paid: Math.round(nextPaid),
        remaining_amount: Math.round(nextRemaining),
        Remaining_percentage: nextRemainingPct,
      },
    });

    const payment = recordStudentPayment({
      studentId: updatedStudent.id,
      studentName: updatedStudent.name,
      studentMobile: updatedStudent.mobile,
      packageName: updatedStudent.package_name,
      amount: numericAmount,
      paymentMethod,
      note: note || (nextRemaining === 0 ? "Final installment settled" : "Installment payment"),
      collectedAt: collectedAt || new Date().toISOString(),
      systemID: systemId || updatedStudent.systemID || null,
    });

    const overview = await getFinancialOverview(systemId);

    return res.status(200).json({
      status: true,
      message: `Collected ₹${numericAmount} from ${updatedStudent.name}!`,
      data: {
        student: updatedStudent,
        payment,
        overview,
      },
    });
  } catch (error) {
    console.error("Error collecting student fee:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to collect student fee",
    });
  }
}

export async function getExpensesController(req, res) {
  try {
    const systemId = getSystemId(req);
    return res.status(200).json({
      status: true,
      data: listSchoolExpenses(systemId),
    });
  } catch (error) {
    console.error("Error listing expenses:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to list expenses",
    });
  }
}

export async function addExpenseController(req, res) {
  try {
    const systemId = getSystemId(req);
    const {
      date,
      category,
      vehicleId,
      vehicleName,
      description,
      amount,
      status = "Paid",
      recordedBy = "Admin",
    } = req.body || {};

    let resolvedVehicleName = vehicleName || null;
    if (vehicleId && !resolvedVehicleName) {
      const car = await prisma.car.findFirst({ where: { id: vehicleId } });
      if (car) {
        resolvedVehicleName = `${car.name}${car.car_Number ? ` (${car.car_Number})` : ""}`;
      }
    }

    const expense = createSchoolExpense({
      date,
      category,
      vehicleId: vehicleId || null,
      vehicleName: resolvedVehicleName,
      description,
      amount,
      status,
      recordedBy,
      systemID: systemId,
    });

    const overview = await getFinancialOverview(systemId);

    return res.status(201).json({
      status: true,
      message: "Expense recorded successfully!",
      data: {
        expense,
        overview,
      },
    });
  } catch (error) {
    console.error("Error creating expense:", error);
    const isValidation = /required|positive/i.test(error.message || "");
    return res.status(isValidation ? 400 : 500).json({
      status: false,
      message: error.message || "Failed to record expense",
    });
  }
}

export async function updateExpenseController(req, res) {
  try {
    const systemId = getSystemId(req);
    const { id } = req.params;
    const { status } = req.body || {};
    const updated = updateSchoolExpenseStatus(id, status, systemId);
    if (!updated) {
      return res.status(404).json({ status: false, message: "Expense not found." });
    }
    return res.status(200).json({
      status: true,
      data: updated,
    });
  } catch (error) {
    console.error("Error updating expense:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to update expense",
    });
  }
}

export async function deleteExpenseController(req, res) {
  try {
    const systemId = getSystemId(req);
    const { id } = req.params;
    const deleted = deleteSchoolExpense(id, systemId);
    if (!deleted) {
      return res.status(404).json({ status: false, message: "Expense not found." });
    }
    return res.status(200).json({
      status: true,
      message: "Expense deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting expense:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to delete expense",
    });
  }
}

export async function getInvoiceSettingsController(req, res) {
  try {
    const systemId = getSystemId(req);
    const settings = await getInvoiceSettings(systemId);
    return res.status(200).json({
      status: true,
      data: settings,
    });
  } catch (error) {
    console.error("Error fetching invoice settings:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to fetch invoice settings",
    });
  }
}

export async function saveInvoiceSettingsController(req, res) {
  try {
    const systemId = getSystemId(req);
    const settings = await saveInvoiceSettings(req.body || {}, systemId);
    return res.status(200).json({
      status: true,
      message: "Invoice branding & GST settings saved!",
      data: settings,
    });
  } catch (error) {
    console.error("Error saving invoice settings:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to save invoice settings",
    });
  }
}

export async function getCaExportBundleController(req, res) {
  try {
    const systemId = getSystemId(req);
    const { startDate, endDate } = req.query || {};
    const bundle = await getCaExportBundle(systemId, {
      startDate: startDate || null,
      endDate: endDate || null,
    });
    return res.status(200).json({
      status: true,
      data: bundle,
    });
  } catch (error) {
    console.error("Error generating CA export bundle:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to generate CA export bundle",
    });
  }
}
