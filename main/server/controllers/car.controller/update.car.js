import prisma, { als } from "../../config/database.js";
import { saveCarMeta } from "../../services/vehicleMetaService.js";
import { createSchoolExpense } from "../../services/financeService.js";

function getSystemId(req) {
  return als.getStore() || req.headers["x-system-id"] || null;
}

export async function updateCar(req, res) {
  try {
    const { id } = req.params;
    const systemId = getSystemId(req);
    const {
      name,
      transmission,
      car_Number,
      car_year,
      odometerKm,
      statusOverride,
      insuranceExpiry,
      pucExpiry,
      notes,
    } = req.body || {};

    const existing = await prisma.car.findFirst({ where: { id } });
    if (!existing) {
      return res.status(404).json({ status: false, message: "Vehicle not found." });
    }

    if (car_Number && car_Number !== existing.car_Number) {
      const dup = await prisma.car.findFirst({
        where: { car_Number, NOT: { id } },
      });
      if (dup) {
        return res.status(409).json({
          status: false,
          message: "Another vehicle already uses this license plate number.",
        });
      }
    }

    const updated = await prisma.car.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(transmission !== undefined ? { transmission } : {}),
        ...(car_Number !== undefined ? { car_Number } : {}),
        ...(car_year !== undefined ? { car_year: String(car_year) } : {}),
      },
    });

    const meta = saveCarMeta(
      id,
      { odometerKm, statusOverride, insuranceExpiry, pucExpiry, notes },
      systemId || existing.systemID || null
    );

    return res.status(200).json({
      status: true,
      message: "Vehicle updated successfully!",
      data: { ...updated, ...meta },
    });
  } catch (error) {
    console.error("Error updating car:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to update vehicle",
    });
  }
}

export async function markCarServiceCompleted(req, res) {
  try {
    const { id } = req.params;
    const systemId = getSystemId(req);
    const { odometerKm, serviceCost = 0, serviceNote = "" } = req.body || {};

    const car = await prisma.car.findFirst({
      where: { id },
      include: { maintenanceSchedules: { include: { items: true } } },
    });
    if (!car) {
      return res.status(404).json({ status: false, message: "Vehicle not found." });
    }

    const now = new Date();
    for (const sched of car.maintenanceSchedules || []) {
      await prisma.maintenanceSchedule.update({
        where: { id: sched.id },
        data: { serviceDate: now },
      });
      for (const item of sched.items || []) {
        const days = Number(item.intervalDays || 90);
        await prisma.maintenanceItem.update({
          where: { id: item.id },
          data: { nextServiceDate: new Date(now.getTime() + days * 86400000) },
        });
      }
    }

    const meta = saveCarMeta(
      id,
      {
        ...(odometerKm !== undefined ? { odometerKm } : {}),
        statusOverride: "Available",
        lastServicedAt: now.toISOString().slice(0, 10),
        ...(serviceNote ? { notes: serviceNote } : {}),
      },
      systemId || car.systemID || null
    );

    const costNum = Number(serviceCost || 0);
    if (costNum > 0) {
      try {
        createSchoolExpense({
          date: now.toISOString().slice(0, 10),
          category: "Maintenance",
          vehicleId: car.id,
          vehicleName: `${car.name} (${car.car_Number})`,
          description: serviceNote || `Routine service — ${car.name}`,
          amount: costNum,
          status: "Paid",
          systemID: systemId || car.systemID || null,
        });
      } catch (expErr) {
        console.warn("Notice: failed to record service expense:", expErr.message);
      }
    }

    return res.status(200).json({
      status: true,
      message: `${car.name} service marked completed & set Available!`,
      data: meta,
    });
  } catch (error) {
    console.error("Error marking car service done:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to log vehicle service",
    });
  }
}

export async function deleteCar(req, res) {
  try {
    const { id } = req.params;
    const car = await prisma.car.findFirst({ where: { id } });
    if (!car) {
      return res.status(404).json({ status: false, message: "Vehicle not found." });
    }

    await prisma.student.updateMany({
      where: { Assigned_car_id: id },
      data: { Assigned_car_id: null },
    });
    await prisma.instructor.updateMany({
      where: { assignedCarId: id },
      data: { assignedCarId: null },
    });
    await prisma.schedule.deleteMany({
      where: { Car_id: id },
    });

    await prisma.car.delete({ where: { id } });

    return res.status(200).json({
      status: true,
      message: "Vehicle deleted successfully.",
    });
  } catch (error) {
    console.error("Error deleting car:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Failed to delete vehicle",
    });
  }
}
