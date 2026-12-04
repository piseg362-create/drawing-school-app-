import prisma from "../../config/database.js";

export async function updateInstructor(req, res) {
  try {
    const { id } = req.params;
    const data = req.body || {};

    const carId = data.assignedCarId !== undefined ? data.assignedCarId : data.Assigned_car_id;
    const updateData = {
      name: data.name !== undefined ? data.name : undefined,
      mobile: data.mobile !== undefined ? data.mobile : undefined,
      licenseNumber: data.licenseNumber !== undefined ? data.licenseNumber : undefined,
      joiningDate: data.joiningDate ? new Date(data.joiningDate) : undefined,
      payment:
        data.payment !== undefined && data.payment !== ""
          ? Number(data.payment)
          : undefined,
      paymentDate:
        data.paymentDate !== undefined && data.paymentDate !== ""
          ? Number(data.paymentDate)
          : undefined,
      assignedCarId: carId !== undefined ? (carId || null) : undefined,
      isActive: data.isActive !== undefined ? Boolean(data.isActive) : undefined,
    };

    if (data.jobType === "INSTRUCTOR" || data.jobType === "RECEPTION") {
      updateData.jobType = data.jobType;
    }

    const updated = await prisma.instructor.update({
      where: { id },
      data: updateData,
    });

    return res.status(200).json({ success: true, message: "Instructor updated successfully", data: updated });
  } catch (error) {
    console.error("Update Instructor Error:", error);
    return res.status(500).json({ success: false, message: error?.message || "Internal server error" });
  }
}
