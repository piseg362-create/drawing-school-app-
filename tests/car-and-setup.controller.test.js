import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";
import { createMockReq, createMockRes } from "./helpers/httpMock.js";

const tempDb = setupTempDatabase("setup-car-test-");
const { default: prisma, als } = await import("../main/server/config/database.js");
const { getStatus } = await import(
  "../main/server/controllers/setup.controller/status.setup.controller.js"
);
const { saveSchoolData, getSchoolData } = await import(
  "../main/server/controllers/data.setup/school.setup.js"
);
const {
  deletePackageById,
  getPackagesController,
  savePackageData,
  updatePackageById,
} = await import("../main/server/controllers/data.setup/package.setup.js");
const { createCar } = await import(
  "../main/server/controllers/car.controller/create.car.js"
);
const { getAllCars } = await import(
  "../main/server/controllers/car.controller/get.car.js"
);
const { updateCar, markCarServiceCompleted, deleteCar } = await import(
  "../main/server/controllers/car.controller/update.car.js"
);

const TENANT = "school-setup-test";

describe("setup, package, and car controllers", () => {
  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("reports incomplete setup status initially", async () => {
    const res = createMockRes();
    await als.run(TENANT, () => getStatus(createMockReq(), res));

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.setupComplete, false);
    assert.equal(res.body.checklist.schoolSetup, false);
  });

  it("validates and saves school data, updating setupChecklist", async () => {
    const badRes = createMockRes();
    await als.run(TENANT, () => saveSchoolData(createMockReq({ body: { name: "Only Name" } }), badRes));
    assert.equal(badRes.statusCode, 400);

    const createRes = createMockRes();
    await als.run(TENANT, () =>
      saveSchoolData(
        createMockReq({
          body: {
            name: "Metro Driving School",
            mobile: "9998887776",
            address: "MG Road",
            reminderDays: 7,
            workingEndTime: "18:30",
          },
        }),
        createRes
      )
    );
    assert.equal(createRes.statusCode, 200);
    assert.equal(createRes.body.data.school_name, "Metro Driving School");
    assert.equal(createRes.body.data.reminderDays, 7);

    const getRes = createMockRes();
    await als.run(TENANT, () => getSchoolData(createMockReq(), getRes));
    assert.equal(getRes.statusCode, 200);
    assert.equal(getRes.body.data.workingEndTime, "18:30");

    const statusRes = createMockRes();
    await als.run(TENANT, () => getStatus(createMockReq(), statusRes));
    assert.equal(statusRes.body.checklist.schoolSetup, true);
  });

  it("creates and updates packages by name", async () => {
    const badRes = createMockRes();
    await als.run(TENANT, () => savePackageData(createMockReq({ body: { name: "Half" } }), badRes));
    assert.equal(badRes.statusCode, 400);

    const createRes = createMockRes();
    await als.run(TENANT, () =>
      savePackageData(createMockReq({ body: { name: "Pro 30", price: "7500", duration: "30" } }), createRes)
    );
    assert.equal(createRes.statusCode, 200);
    assert.equal(createRes.body.data.duration, 30);

    const updateRes = createMockRes();
    await als.run(TENANT, () =>
      savePackageData(createMockReq({ body: { name: "Pro 30", price: "8000", duration: "30" } }), updateRes)
    );
    assert.equal(updateRes.statusCode, 200);
    assert.match(updateRes.body.message, /updated/i);

    const pkgId = updateRes.body.data.id;

    // List packages with summary
    const listPkgRes = createMockRes();
    await als.run(TENANT, () => getPackagesController(createMockReq(), listPkgRes));
    assert.equal(listPkgRes.statusCode, 200);
    assert.equal(listPkgRes.body.summary.totalPackages, 1);
    assert.equal(listPkgRes.body.summary.activePackages, 1);

    // Update package name, price & active toggle by ID
    const editRes = createMockRes();
    await als.run(TENANT, () =>
      updatePackageById(
        createMockReq({
          params: { id: pkgId },
          body: { name: "Pro 30 Plus", price: 8500, duration: 35, isActive: false },
        }),
        editRes
      )
    );
    assert.equal(editRes.statusCode, 200);
    assert.equal(editRes.body.data.name, "Pro 30 Plus");
    assert.equal(editRes.body.data.isActive, false);

    // Delete package by ID cleanly
    const delPkgRes = createMockRes();
    await als.run(TENANT, () =>
      deletePackageById(createMockReq({ params: { id: pkgId } }), delPkgRes)
    );
    assert.equal(delPkgRes.statusCode, 200);
  });

  it("creates cars, prevents duplicate plate numbers, and paginates list", async () => {
    const badRes = createMockRes();
    await als.run(TENANT, () => createCar(createMockReq({ body: { name: "Alto" } }), badRes));
    assert.equal(badRes.statusCode, 400);

    const car1Res = createMockRes();
    await als.run(TENANT, () =>
      createCar(
        createMockReq({
          body: {
            name: "Maruti Alto",
            transmission: "Manual",
            car_Number: "MH01AA1111",
            car_year: "2023",
          },
        }),
        car1Res
      )
    );
    assert.equal(car1Res.statusCode, 201);

    const dupRes = createMockRes();
    await als.run(TENANT, () =>
      createCar(
        createMockReq({
          body: {
            name: "Duplicate Alto",
            transmission: "Manual",
            car_Number: "MH01AA1111",
            car_year: "2023",
          },
        }),
        dupRes
      )
    );
    assert.equal(dupRes.statusCode, 409);

    const car2Res = createMockRes();
    await als.run(TENANT, () =>
      createCar(
        createMockReq({
          body: {
            name: "Hyundai i20",
            transmission: "Automatic",
            car_Number: "MH01BB2222",
            car_year: "2024",
            maintenanceTypes: [{ type: "OIL_CHANGE", intervalDays: 90 }],
          },
        }),
        car2Res
      )
    );
    assert.equal(car2Res.statusCode, 201);

    const listRes = createMockRes();
    await als.run(TENANT, () => getAllCars(createMockReq({ query: { page: "1", limit: "10" } }), listRes));
    assert.equal(listRes.statusCode, 200);
    assert.equal(listRes.body.pagination.totalCars, 2);
    const byPlate = Object.fromEntries(listRes.body.data.map((c) => [c.car_Number, c]));
    assert.equal(byPlate.MH01AA1111.status, "Available");
    assert.equal(byPlate.MH01BB2222.status, "Available");
    assert.ok(byPlate.MH01BB2222.nextServiceDate);

    // Update odometer, compliance & Maintenance override
    const updRes = createMockRes();
    await als.run(TENANT, () =>
      updateCar(
        createMockReq({
          params: { id: byPlate.MH01BB2222.id },
          body: {
            odometerKm: 12500,
            statusOverride: "Maintenance",
            insuranceExpiry: new Date().toISOString().slice(0, 10),
          },
        }),
        updRes
      )
    );
    assert.equal(updRes.statusCode, 200);

    const listAfterUpd = createMockRes();
    await als.run(TENANT, () => getAllCars(createMockReq(), listAfterUpd));
    const updCar = listAfterUpd.body.data.find((c) => c.car_Number === "MH01BB2222");
    assert.equal(updCar.status, "Maintenance");
    assert.equal(updCar.mileage, "12,500 km");
    assert.equal(updCar.hasComplianceAlert, true);

    // Log service completed -> Available again
    const svcRes = createMockRes();
    await als.run(TENANT, () =>
      markCarServiceCompleted(
        createMockReq({
          params: { id: byPlate.MH01BB2222.id },
          body: { odometerKm: 12540, serviceCost: 1800, serviceNote: "Oil change" },
        }),
        svcRes
      )
    );
    assert.equal(svcRes.statusCode, 200);
    assert.equal(svcRes.body.data.statusOverride, "Available");

    // Delete car cleanly
    const delRes = createMockRes();
    await als.run(TENANT, () =>
      deleteCar(createMockReq({ params: { id: byPlate.MH01AA1111.id } }), delRes)
    );
    assert.equal(delRes.statusCode, 200);
  });
});
