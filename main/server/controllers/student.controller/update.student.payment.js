import prisma, { als } from "../../config/database.js";
import { recordStudentPayment } from "../../services/financeService.js";

export async function markPaymentComplete(req, res) {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ status: false, message: "Student ID is required" });
    }

    const student = await prisma.student.findUnique({
      where: { id }
    });

    if (!student) {
      return res.status(404).json({ status: false, message: "Student not found" });
    }

    const collectedDelta = Math.max(
      0,
      Number(student.Total_amount || 0) - Number(student.Amount_paid || 0)
    );

    // Mark as fully paid
    const updatedStudent = await prisma.student.update({
      where: { id },
      data: {
        Amount_paid: student.Total_amount,
        remaining_amount: 0,
        Remaining_percentage: 0
      }
    });

    if (collectedDelta > 0) {
      try {
        recordStudentPayment({
          studentId: updatedStudent.id,
          studentName: updatedStudent.name,
          studentMobile: updatedStudent.mobile,
          packageName: updatedStudent.package_name,
          amount: collectedDelta,
          paymentMethod: req.body?.paymentMethod || "Cash",
          note: req.body?.note || "Full balance settled",
          systemID: als.getStore() || updatedStudent.systemID || null,
        });
      } catch (ledgerErr) {
        console.warn("Notice: failed to record payment completion in ledger:", ledgerErr.message);
      }
    }

    return res.status(200).json({
      status: true,
      message: "Payment marked as completed successfully",
      data: updatedStudent
    });
  } catch (error) {
    console.error("Error updating payment:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Something went wrong"
    });
  }
}
