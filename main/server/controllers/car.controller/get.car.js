import prisma, { als } from "../../config/database.js";
import { getBulkCarMeta } from "../../services/vehicleMetaService.js";

function computeDaysUntil(dateStr, now = new Date()) {
  if (!dateStr) return null;
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return null;
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  return Math.round((targetDay - startToday) / 86400000);
}

export async function getAllCars(req, res) {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
    const search = String(req.query.search || "").trim().toLowerCase();
    const statusFilter = String(req.query.status || "ALL").trim();
    const systemId = als.getStore() || req.headers["x-system-id"] || null;

    const allCars = await prisma.car.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        instructors: {
          select: { id: true, name: true },
        },
        students: {
          select: { id: true, Enrollment_status: true },
        },
        maintenanceSchedules: {
          include: {
            items: true,
          },
        },
      },
    });

    const carIds = allCars.map((c) => c.id);
    const metaMap = getBulkCarMeta(carIds, systemId);
    const now = new Date();

    const enrichedAll = allCars.map((car) => {
      const meta = metaMap.get(car.id) || {
        odometerKm: 0,
        statusOverride: "Available",
        insuranceExpiry: null,
        pucExpiry: null,
        lastServicedAt: null,
        notes: "",
      };

      const instructorName =
        car.instructors && car.instructors.length > 0
          ? car.instructors.map((inst) => inst.name).join(", ")
          : "Unassigned";

      const allItems = [];
      let earliestNextDate = null;
      let hasOverdueService = false;

      for (const sched of car.maintenanceSchedules || []) {
        for (const item of sched.items || []) {
          let nextDate = item.nextServiceDate ? new Date(item.nextServiceDate) : null;
          if (!nextDate && item.intervalDays && sched.serviceDate) {
            nextDate = new Date(
              new Date(sched.serviceDate).getTime() + Number(item.intervalDays) * 86400000
            );
          }
          if (nextDate && !Number.isNaN(nextDate.getTime())) {
            if (!earliestNextDate || nextDate < earliestNextDate) {
              earliestNextDate = nextDate;
            }
            const daysLeft = computeDaysUntil(nextDate.toISOString(), now);
            if (daysLeft !== null && daysLeft <= 0) {
              hasOverdueService = true;
            }
          }
          allItems.push({
            id: item.id,
            type: item.type,
            intervalDays: item.intervalDays,
            nextServiceDate: nextDate ? nextDate.toISOString() : null,
          });
        }
      }

      const insDays = computeDaysUntil(meta.insuranceExpiry, now);
      const pucDays = computeDaysUntil(meta.pucExpiry, now);
      const hasComplianceAlert =
        (insDays !== null && insDays <= 15) || (pucDays !== null && pucDays <= 15);

      let status = meta.statusOverride || "Available";
      if (status === "Available" && hasOverdueService) {
        status = "Maintenance";
      }

      const activeStudentsCount = (car.students || []).filter(
        (s) => s.Enrollment_status === "CHOSEN" || s.Enrollment_status === "ACTIVE" || s.Enrollment_status === "Pending"
      ).length;

      return {
        ...car,
        instructor: instructorName,
        status,
        statusOverride: meta.statusOverride || "Available",
        odometerKm: Number(meta.odometerKm || 0),
        mileage: `${Number(meta.odometerKm || 0).toLocaleString("en-IN")} km`,
        insuranceExpiry: meta.insuranceExpiry || null,
        pucExpiry: meta.pucExpiry || null,
        insuranceDaysLeft: insDays,
        pucDaysLeft: pucDays,
        hasComplianceAlert,
        lastServicedAt: meta.lastServicedAt || null,
        notes: meta.notes || "",
        nextServiceDate: earliestNextDate ? earliestNextDate.toISOString() : null,
        hasOverdueService,
        maintenanceItems: allItems,
        activeStudentsCount,
      };
    });

    const summary = {
      totalFleet: enrichedAll.length,
      availableCount: enrichedAll.filter((c) => c.status === "Available").length,
      maintenanceCount: enrichedAll.filter((c) => c.status === "Maintenance").length,
      onLessonCount: enrichedAll.filter((c) => c.status === "On Lesson").length,
      complianceAlertCount: enrichedAll.filter((c) => c.hasComplianceAlert).length,
    };

    const filtered = enrichedAll.filter((car) => {
      if (statusFilter && statusFilter !== "ALL") {
        if (statusFilter === "COMPLIANCE_ALERT") {
          if (!car.hasComplianceAlert) return false;
        } else if (car.status !== statusFilter) {
          return false;
        }
      }
      if (search) {
        const hay = [car.name, car.car_Number, car.transmission, car.instructor]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const totalCars = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCars / limit));
    const skip = (page - 1) * limit;
    const paginated = filtered.slice(skip, skip + limit);

    return res.status(200).json({
      status: true,
      message: "Cars fetched successfully",
      summary,
      pagination: {
        currentPage: page,
        limit,
        totalCars,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
      data: paginated,
    });
  } catch (error) {
    console.error("Error fetching cars:", error);
    return res.status(500).json({
      status: false,
      message: error.message || "Something went wrong",
    });
  }
}
