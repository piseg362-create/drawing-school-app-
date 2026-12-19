import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";
import { createMockReq, createMockRes } from "./helpers/httpMock.js";

const tempDb = setupTempDatabase("attendance-payroll-test-");
const { default: prisma, als } = await import("../main/server/config/database.js");
const {
  markStudentAttendance,
  markAllStudentsAttendance,
  getStudentAttendanceSummary,
} = await import("../main/server/controllers/schedule.controller/attendance.student.js");
const {
  getEmployeeAttendance,
  markEmployeeAttendance,
  markMissedEmployeeAttendance,
} = await import("../main/server/controllers/instructor.controller/attendance.employee.js");
const { calculateEmployeeSalary } = await import(
  "../main/server/controllers/instructor.controller/payroll.employee.js"
);

const TENANT = "school-attendance-test";

describe("attendance and payroll controllers", () => {
  let car;
  let instructor;
  let student;

  before(async () => {
    await als.run(TENANT, async () => {
      car = await prisma.car.create({
        data: { name: "Baleno", transmission: "Manual", car_Number: "KA01CD4321", car_year: "2024" },
      });
      const pkg = await prisma.package.create({
        data: { name: "Basic", price: 4000, duration: 15 },
      });
      instructor = await prisma.instructor.create({
        data: {
          name: "Suresh",
          mobile: "9123456789",
          licenseNumber: "KA-9988",
          joiningDate: new Date("2025-01-01"),
          payment: 30000,
          paymentDate: 1,
          assignedCarId: car.id,
        },
      });
      student = await prisma.student.create({
        data: {
          name: "Rohan",
          mobile: "9000111222",
          packageId: pkg.id,
          package_name: pkg.name,
          Assigned_Instructor: instructor.id,
          Assigned_car_id: car.id,
          Total_amount: 4000,
          Amount_paid: 4000,
          Remaining_percentage: 0,
          remaining_amount: 0,
          Course_Start_date: new Date("2026-12-01"),
        },
      });
    });
  });

  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("marks, updates, summarizes, and clears student attendance", async () => {
    const date = "2026-12-10";

    const markRes = createMockRes();
    await als.run(TENANT, () =>
      markStudentAttendance(
        createMockReq({ body: { studentId: student.id, date, status: "PRESENT", note: "On time" } }),
        markRes
      )
    );
    assert.equal(markRes.statusCode, 200);
    assert.equal(markRes.body.data.status, "PRESENT");

    const bulkRes = createMockRes();
    await als.run(TENANT, () =>
      markAllStudentsAttendance(
        createMockReq({ body: { studentIds: [student.id], date: "2026-12-11", status: "ABSENT" } }),
        bulkRes
      )
    );
    assert.equal(bulkRes.statusCode, 200);

    const summaryRes = createMockRes();
    await als.run(TENANT, () =>
      getStudentAttendanceSummary(createMockReq({ query: { studentId: student.id } }), summaryRes)
    );
    assert.equal(summaryRes.statusCode, 200);
    assert.equal(summaryRes.body.data.totalPresent, 1);
    assert.equal(summaryRes.body.data.totalAbsent, 1);

    const clearRes = createMockRes();
    await als.run(TENANT, () =>
      markStudentAttendance(
        createMockReq({ body: { studentId: student.id, date, status: "NOT_MARKED" } }),
        clearRes
      )
    );
    assert.equal(clearRes.statusCode, 200);
    assert.equal(clearRes.body.data, null);
  });

  it("validates and records employee attendance and calculates pro-rated salary", async () => {
    const invalidRes = createMockRes();
    await als.run(TENANT, () =>
      markEmployeeAttendance(
        createMockReq({ body: { instructorId: instructor.id, status: "INVALID" } }),
        invalidRes
      )
    );
    assert.equal(invalidRes.statusCode, 400);

    // No attendance in 2026-11 -> falls back to full baseSalary
    const fullSalRes = createMockRes();
    await als.run(TENANT, () =>
      calculateEmployeeSalary(
        createMockReq({ query: { instructorId: instructor.id, month: "2026-11" } }),
        fullSalRes
      )
    );
    assert.equal(fullSalRes.statusCode, 200);
    assert.equal(fullSalRes.body.data.salaryBreakdown.earnedSalary, 30000);

    // Mark 1 PRESENT + 1 HALF_DAY + 1 LEAVE in 2026-12
    await als.run(TENANT, async () => {
      await markEmployeeAttendance(
        createMockReq({ body: { instructorId: instructor.id, date: "2026-12-01", status: "PRESENT" } }),
        createMockRes()
      );
      await markEmployeeAttendance(
        createMockReq({ body: { instructorId: instructor.id, date: "2026-12-02", status: "HALF_DAY" } }),
        createMockRes()
      );
      await markEmployeeAttendance(
        createMockReq({ body: { instructorId: instructor.id, date: "2026-12-03", status: "LEAVE" } }),
        createMockRes()
      );
    });

    const dailyRes = createMockRes();
    await als.run(TENANT, () =>
      getEmployeeAttendance(createMockReq({ query: { date: "2026-12-02" } }), dailyRes)
    );
    assert.equal(dailyRes.statusCode, 200);
    assert.equal(dailyRes.body.stats.halfDay, 1);
    assert.equal(dailyRes.body.stats.rate, 50);

    // 30_days basis: dailyRate = 30000 / 30 = 1000
    // Unpaid leaves: 1.5 effective days -> 1500
    const unpaidLeaveSal = createMockRes();
    await als.run(TENANT, () =>
      calculateEmployeeSalary(
        createMockReq({
          query: {
            instructorId: instructor.id,
            month: "2026-12",
            calculationBasis: "30_days",
            includeLeavesAsPaid: "false",
          },
        }),
        unpaidLeaveSal
      )
    );
    assert.equal(unpaidLeaveSal.statusCode, 200);
    assert.equal(unpaidLeaveSal.body.data.salaryBreakdown.earnedSalary, 1500);

    // Paid leaves: 2.5 effective days -> 2500
    const paidLeaveSal = createMockRes();
    await als.run(TENANT, () =>
      calculateEmployeeSalary(
        createMockReq({
          query: {
            instructorId: instructor.id,
            month: "2026-12",
            calculationBasis: "30_days",
            includeLeavesAsPaid: "true",
          },
        }),
        paidLeaveSal
      )
    );
    assert.equal(paidLeaveSal.statusCode, 200);
    assert.equal(paidLeaveSal.body.data.salaryBreakdown.earnedSalary, 2500);
  });

  it("backfills missed employee attendance range without clobbering marked days unless overwriteExisting is true", async () => {
    // Validations
    const badRangeRes = createMockRes();
    await als.run(TENANT, () =>
      markMissedEmployeeAttendance(
        createMockReq({
          body: {
            instructorId: instructor.id,
            startDate: "2026-12-10",
            endDate: "2026-12-08",
            status: "PRESENT",
          },
        }),
        badRangeRes
      )
    );
    assert.equal(badRangeRes.statusCode, 400);

    // First pre-mark 2026-12-12 as ABSENT so we can verify overwriteExisting=false preserves it
    await als.run(TENANT, () =>
      markEmployeeAttendance(
        createMockReq({ body: { instructorId: instructor.id, date: "2026-12-12", status: "ABSENT" } }),
        createMockRes()
      )
    );

    // Backfill 2026-12-11 .. 2026-12-13 as PRESENT (overwriteExisting = false)
    const backfillRes = createMockRes();
    await als.run(TENANT, () =>
      markMissedEmployeeAttendance(
        createMockReq({
          body: {
            instructorId: instructor.id,
            startDate: "2026-12-11",
            endDate: "2026-12-13",
            status: "PRESENT",
            note: "Missed field log",
            overwriteExisting: false,
          },
        }),
        backfillRes
      )
    );
    assert.equal(backfillRes.statusCode, 200);
    assert.equal(backfillRes.body.data.totalDays, 3);
    assert.equal(backfillRes.body.data.created, 2); // 11th & 13th created
    assert.equal(backfillRes.body.data.skipped, 1); // 12th preserved

    // Now overwriteExisting = true updates 12th to PRESENT
    const overwriteRes = createMockRes();
    await als.run(TENANT, () =>
      markMissedEmployeeAttendance(
        createMockReq({
          body: {
            instructorId: instructor.id,
            startDate: "2026-12-12",
            endDate: "2026-12-12",
            status: "PRESENT",
            overwriteExisting: true,
          },
        }),
        overwriteRes
      )
    );
    assert.equal(overwriteRes.statusCode, 200);
    assert.equal(overwriteRes.body.data.updated, 1);

    // Verify payroll calculation reflects the 3 newly added PRESENT days (prev 1.5 + 3 = 4.5 effective days -> 4500)
    const updatedSalaryRes = createMockRes();
    await als.run(TENANT, () =>
      calculateEmployeeSalary(
        createMockReq({
          query: {
            instructorId: instructor.id,
            month: "2026-12",
            calculationBasis: "30_days",
            includeLeavesAsPaid: "false",
          },
        }),
        updatedSalaryRes
      )
    );
    assert.equal(updatedSalaryRes.statusCode, 200);
    assert.equal(updatedSalaryRes.body.data.salaryBreakdown.earnedSalary, 4500);
  });
});
