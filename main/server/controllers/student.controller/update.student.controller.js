import prisma, { als } from "../../config/database.js";
import { wakeMessageWorker } from "../../../worker/messageWorker.js";
import { recordStudentPayment } from "../../services/financeService.js";

export async function updateStudent(req, res) {
  try {
    const { id } = req.params;
    const data = req.body;
    
    const beforeStudent = await prisma.student.findUnique({ where: { id } });

    const updated = await prisma.student.update({
      where: { id },
      data: {
        name: data.name,
        email: data.email,
        mobile: data.mobile,
        Assigned_Instructor: data.Assigned_Instructor,
        Assigned_car_id: data.Assigned_car_id,
        Enrollment_status: data.Enrollment_status,
        Course_Start_date: data.Course_Start_date ? new Date(data.Course_Start_date) : undefined,
        Total_amount: data.Total_amount,
        Amount_paid: data.Amount_paid,
        address: data.address
      }
    });

    if (
      beforeStudent &&
      data.Amount_paid !== undefined &&
      Number(data.Amount_paid) > Number(beforeStudent.Amount_paid || 0)
    ) {
      const delta = Number(data.Amount_paid) - Number(beforeStudent.Amount_paid || 0);
      try {
        recordStudentPayment({
          studentId: updated.id,
          studentName: updated.name,
          studentMobile: updated.mobile,
          packageName: updated.package_name,
          amount: delta,
          paymentMethod: data.paymentMethod || "Cash",
          note: "Updated fee payment",
          systemID: als.getStore() || updated.systemID || null,
        });
      } catch (ledgerErr) {
        console.warn("Notice: failed to record updated payment delta:", ledgerErr.message);
      }
    }

    // If student course is marked Completed, expedite course completion message immediately
    if (data.Enrollment_status && data.Enrollment_status.toLowerCase() === "completed") {
      try {
        const studentMobile = updated.mobile?.length === 10 ? "91" + updated.mobile : updated.mobile;
        const completionTemplates = await prisma.whatsAppTemplate.findMany({
          where: { name: "completion" }
        });
        const templateIds = completionTemplates.map(t => t.id);
        
        if (templateIds.length > 0 && studentMobile) {
          const expedited = await prisma.messageQueue.updateMany({
            where: {
              templateId: { in: templateIds },
              recipient: studentMobile,
              status: "PENDING"
            },
            data: { scheduledAt: new Date() }
          });
          if (expedited.count > 0) {
            wakeMessageWorker();
          }
        }
      } catch (msgErr) {
        console.warn("Notice: could not expedite completion message on student status change:", msgErr.message);
      }
    }

    return res.status(200).json({ success: true, message: "Student updated successfully", data: updated });
  } catch (error) {
    console.error("Update Student Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
}
