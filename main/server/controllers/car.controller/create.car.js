import prisma, { als } from "../../config/database.js";
import { saveCarMeta } from "../../services/vehicleMetaService.js";

export async function createCar(req, res) {
  try {
    const {
      name,
      transmission,
      car_Number,
      car_year,
      maintenanceTypes,
      odometerKm,
      insuranceExpiry,
      pucExpiry,
      notes,
    } = req.body;

    if (!name || !transmission || !car_Number || !car_year) {
      return res.status(400).json({
        status: false,
        message: "Missing required input values",
      });
    }

    const currentTenantId = als.getStore() || req.headers['x-system-id'] || null;

    const isCarExist = await prisma.car.findFirst({
      where: {
        car_Number,
      },
    });

    if (isCarExist) {
      return res.status(409).json({
        status: false,
        message: "Car with this number already exists",
      });
    }

    const carData = {
      name,
      transmission,
      car_Number,
      car_year,
      systemID: currentTenantId,
    };

    const nowMs = Date.now();
    if (maintenanceTypes && maintenanceTypes.length > 0) {
      carData.maintenanceSchedules = {
        create: {
          serviceDate: new Date(nowMs),
          systemID: currentTenantId,
          items: {
            create: maintenanceTypes.map((item) => {
              const days = item.intervalDays ? parseInt(item.intervalDays, 10) : null;
              return {
                type: item.type,
                intervalDays: days,
                nextServiceDate: days && days > 0 ? new Date(nowMs + days * 86400000) : null,
                systemID: currentTenantId,
              };
            }),
          },
        },
      };
    }

    const result = await prisma.car.create({
      data: carData,
    });

    saveCarMeta(
      result.id,
      {
        odometerKm: odometerKm || 0,
        statusOverride: "Available",
        insuranceExpiry: insuranceExpiry || null,
        pucExpiry: pucExpiry || null,
        notes: notes || "",
      },
      currentTenantId
    );

    return res.status(201).json({
      status: true,
      message: "Car created successfully",
      data: result,
    });
  } catch (error) {
    console.error("Error creating car:", error);

    return res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message || "Something went wrong",
    });
  }
}
