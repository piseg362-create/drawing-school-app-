import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";
import { createMockReq, createMockRes } from "./helpers/httpMock.js";

const tempDb = setupTempDatabase("schedule-rto-progress-test-");
const { default: prisma, als } = await import("../main/server/config/database.js");
const { createStudent } = await import(
  "../main/server/controllers/student.controller/create.student.controller.js"
);
const {
  assignSchedule,
  getScheduleAvailability,
} = await import("../main/server/controllers/schedule.controller/get.schedule.js");
const {
  getRtoTestPipeline,
  getStudentProfileMeta,
  updateLicenseTestStatus,
  updateStudentDocuments,
  updateStudentProgress,
} = await import(
  "../main/server/controllers/student.controller/license.student.controller.js"
);

const TENANT = "feature-345-tenant";

describe("slot conflict guard, RTO pipeline, document checklist, and training progress", () => {
  let pkg;
  let carA;
  let carB;
  let instA;
  let instB;
  let student1;
  let student2;

  before(async () => {
    await als.run(TENANT, async () => {
      await prisma.schoolSetUp.create({
        data: {
          school_name: "Apex Driving Academy",
          contact_Number: "9876500001",
          support_Email: "apex@test.com",
          address: "MG Road",
        },
      });
      await prisma.whatsAppToken.create({
        data: {
          wabaId: "waba-f",
          phoneNumberId: "phone-f",
          accessToken: "tok-f",
          status: "CONNECTED",
          schoolId: TENANT,
          switchOffMode: true,
        },
      });
      pkg = await prisma.package.create({
        data: { name: "21-Day Course", price: 6500, duration: 21 },
      });
      carA = await prisma.car.create({
        data: { name: "Maruti Swift", transmission: "Manual", car_Number: "MH12AA1001", car_year: "2024" },
      });
      carB = await prisma.car.create({
        data: { name: "Hyundai i20", transmission: "Automatic", car_Number: "MH12BB2002", car_year: "2025" },
      });
      instA = await prisma.instructor.create({
        data: { name: "Instructor A", mobile: "9000000011", isActive: true, assignedCarId: carA.id },
      });
      instB = await prisma.instructor.create({
        data: { name: "Instructor B", mobile: "9000000022", isActive: true, assignedCarId: carB.id },
      });
    });
  });

  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("allows up to 5 students per batch slot and blocks the 6th with 409", async () => {
    const startStr = new Date().toISOString().split("T")[0];

    // Enroll 5 students in the exact same carA + instA + 09:00 AM - 10:00 AM slot
    for (let idx = 1; idx <= 5; idx++) {
      const res = createMockRes();
      await als.run(TENANT, () =>
        createStudent(
          createMockReq({
            body: {
              name: idx === 1 ? "Aarav" : `BatchStudent ${idx}`,
              mobile: `980000000${idx}`,
              packageId: pkg.id,
              package_name: pkg.name,
              instructorId: instA.id,
              Assigned_car_id: carA.id,
              Amount_paid: 3000,
              startDate: startStr,
              batch_time: "09:00 AM - 10:00 AM",
            },
          }),
          res
        )
      );
      assert.equal(res.statusCode, 201);
      if (idx === 1) student1 = res.body.data;
    }

    // 6th student on same car + overlapping slot => 409 full
    const carFullRes = createMockRes();
    await als.run(TENANT, () =>
      createStudent(
        createMockReq({
          body: {
            name: "Sixth Student",
            mobile: "9800000006",
            packageId: pkg.id,
            package_name: pkg.name,
            instructorId: instB.id,
            Assigned_car_id: carA.id,
            Amount_paid: 3000,
            startDate: startStr,
            batch_time: "09:00 AM - 10:00 AM",
          },
        }),
        carFullRes
      )
    );
    assert.equal(carFullRes.statusCode, 409);
    assert.match(carFullRes.body.message, /full \(5\/5/i);

    // 6th student on different car + full instructor instA + overlapping slot => 409 full
    const instFullRes = createMockRes();
    await als.run(TENANT, () =>
      createStudent(
        createMockReq({
          body: {
            name: "Sixth Student",
            mobile: "9800000006",
            packageId: pkg.id,
            package_name: pkg.name,
            instructorId: instA.id,
            Assigned_car_id: carB.id,
            Amount_paid: 3000,
            startDate: startStr,
            batch_time: "09:30 AM - 10:30 AM",
          },
        }),
        instFullRes
      )
    );
    assert.equal(instFullRes.statusCode, 409);
    assert.match(instFullRes.body.message, /Instructor A.*full \(5\/5/i);

    // Different car + different instructor in same 09:00 AM slot => allowed (201)
    const res2 = createMockRes();
    await als.run(TENANT, () =>
      createStudent(
        createMockReq({
          body: {
            name: "Vihaan",
            mobile: "9800000007",
            packageId: pkg.id,
            package_name: pkg.name,
            instructorId: instB.id,
            Assigned_car_id: carB.id,
            Amount_paid: 3000,
            startDate: startStr,
            batch_time: "09:00 AM - 10:00 AM",
          },
        }),
        res2
      )
    );
    assert.equal(res2.statusCode, 201);
    student2 = res2.body.data;
  });

  it("returns slot availability matrix with arrays and enforces 5/5 capacity in assignSchedule", async () => {
    const availRes = createMockRes();
    await als.run(TENANT, () => getScheduleAvailability(createMockReq(), availRes));

    assert.equal(availRes.statusCode, 200);
    assert.equal(availRes.body.data.capacity, 5);
    const slot9 = availRes.body.data.slots.find((s) => s.batchTime === "09:00 AM - 10:00 AM");
    assert.ok(slot9);
    assert.equal(slot9.bookedCount, 6);
    assert.equal(slot9.carBookings[carA.id].length, 5);
    assert.equal(slot9.carBookings[carA.id][0].studentName, "Aarav");
    assert.equal(slot9.carBookings[carB.id].length, 1);
    assert.equal(slot9.carBookings[carB.id][0].studentName, "Vihaan");

    // Reassigning student2 to full carA at 09:00 AM must reject with 409
    const badAssignRes = createMockRes();
    await als.run(TENANT, () =>
      assignSchedule(
        createMockReq({
          body: {
            studentId: student2.id,
            carId: carA.id,
            instructorId: instB.id,
            batchTime: "09:00 AM - 10:00 AM",
          },
        }),
        badAssignRes
      )
    );
    assert.equal(badAssignRes.statusCode, 409);

    // Reassigning student2 to open slot 11:00 AM - 12:00 PM succeeds
    const goodAssignRes = createMockRes();
    await als.run(TENANT, () =>
      assignSchedule(
        createMockReq({
          body: {
            studentId: student2.id,
            carId: carA.id,
            instructorId: instB.id,
            batchTime: "11:00 AM - 12:00 PM",
          },
        }),
        goodAssignRes
      )
    );
    assert.equal(goodAssignRes.statusCode, 200);
    assert.equal(goodAssignRes.body.data.Batch_time, "11:00 AM - 12:00 PM");
  });

  it("saves document checklist, training milestones, and aggregates RTO pipeline", async () => {
    const todayIso = new Date().toISOString();

    await als.run(TENANT, () =>
      updateLicenseTestStatus(
        createMockReq({
          params: { id: student1.id },
          body: { status: "SCHEDULED", testDate: todayIso, testTime: "10:00 AM", location: "Pune RTO" },
        }),
        createMockRes()
      )
    );

    await als.run(TENANT, () =>
      updateLicenseTestStatus(
        createMockReq({
          params: { id: student2.id },
          body: { status: "PASSED", testDate: todayIso, testTime: "11:00 AM", location: "Pune RTO" },
        }),
        createMockRes()
      )
    );

    const docRes = createMockRes();
    await als.run(TENANT, () =>
      updateStudentDocuments(
        createMockReq({
          params: { id: student1.id },
          body: {
            llVerified: true,
            llNumber: "MH12-LL-2026-99",
            llExpiryDate: "2027-05-01",
            idProofVerified: true,
            photosSubmitted: true,
            form1aSubmitted: true,
          },
        }),
        docRes
      )
    );
    assert.equal(docRes.statusCode, 200);
    assert.equal(docRes.body.data.documentStats.completedCount, 4);
    assert.equal(docRes.body.data.documentStats.isComplete, true);

    await als.run(TENANT, () =>
      prisma.studentAttendance.create({
        data: {
          studentId: student1.id,
          date: new Date(),
          status: "PRESENT",
          systemID: TENANT,
        },
      })
    );

    const progRes = createMockRes();
    await als.run(TENANT, () =>
      updateStudentProgress(
        createMockReq({
          params: { id: student1.id },
          body: {
            skills: { controls: true, clutchGear: true, steering: true, cityTraffic: true },
            trainerRemarks: "Smooth gear transitions.",
            certificateIssuedAt: todayIso,
          },
        }),
        progRes
      )
    );
    assert.equal(progRes.statusCode, 200);
    assert.equal(progRes.body.data.skillStats.completedCount, 4);
    assert.equal(progRes.body.data.skillStats.percentage, 50);

    const metaRes = createMockRes();
    await als.run(TENANT, () =>
      getStudentProfileMeta(createMockReq({ params: { id: student1.id } }), metaRes)
    );
    assert.equal(metaRes.statusCode, 200);
    assert.equal(metaRes.body.data.attendanceSummary.presentCount, 1);
    assert.equal(metaRes.body.data.attendanceSummary.packageDuration, 21);
    assert.equal(metaRes.body.data.documents.llNumber, "MH12-LL-2026-99");

    const rtoRes = createMockRes();
    await als.run(TENANT, () =>
      getRtoTestPipeline(createMockReq({ query: { filter: "passed" } }), rtoRes)
    );
    assert.equal(rtoRes.statusCode, 200);
    assert.equal(rtoRes.body.counts.passed, 1);
    assert.equal(rtoRes.body.counts.upcoming, 1);
    assert.equal(rtoRes.body.data.length, 1);
    assert.equal(rtoRes.body.data[0].id, student2.id);
  });
});
