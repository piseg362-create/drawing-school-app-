import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";
import { createMockReq, createMockRes } from "./helpers/httpMock.js";

const tempDb = setupTempDatabase("student-test-");
const { default: prisma, als } = await import("../main/server/config/database.js");
const { createStudent } = await import(
  "../main/server/controllers/student.controller/create.student.controller.js"
);
const { markPaymentComplete } = await import(
  "../main/server/controllers/student.controller/update.student.payment.js"
);
const { updateStudent } = await import(
  "../main/server/controllers/student.controller/update.student.controller.js"
);
const { deleteStudent } = await import(
  "../main/server/controllers/student.controller/delete.student.controller.js"
);

const TENANT = "school-student-test";

describe("student controllers", () => {
  let pkg;
  let car;
  let instructor;

  before(async () => {
    await als.run(TENANT, async () => {
      await prisma.schoolSetUp.create({
        data: {
          school_name: "Test Driving Academy",
          contact_Number: "9876543210",
          support_Email: "academy@example.com",
          address: "Main Road",
          reminderDays: 5,
          enableOnboardingMsg: true,
          enableReminderMsg: true,
          enableCompletionMsg: true,
        },
      });
      pkg = await prisma.package.create({
        data: { name: "Standard 15D", price: 5000, duration: 15 },
      });
      car = await prisma.car.create({
        data: { name: "Swift", transmission: "Manual", car_Number: "MH12AB1234", car_year: "2024" },
      });
      instructor = await prisma.instructor.create({
        data: {
          name: "Ramesh Kumar",
          mobile: "9000000001",
          licenseNumber: "DL-1234",
          joiningDate: new Date("2025-01-01"),
          payment: 15000,
          paymentDate: 5,
          assignedCarId: car.id,
        },
      });
    });
  });

  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("rejects missing required fields with 400", async () => {
    const req = createMockReq({ body: { name: "Incomplete" } });
    const res = createMockRes();
    await als.run(TENANT, () => createStudent(req, res));

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.status, false);
  });

  it("rejects unknown package with 404 and over-payment with 400", async () => {
    const badPkgRes = createMockRes();
    await als.run(TENANT, () =>
      createStudent(
        createMockReq({
          body: {
            name: "Amit",
            mobile: "9111111111",
            packageId: "non-existent",
            package_name: "Standard 15D",
            instructorId: instructor.id,
            Amount_paid: 1000,
            startDate: "2026-12-01",
          },
        }),
        badPkgRes
      )
    );
    assert.equal(badPkgRes.statusCode, 404);

    const overPayRes = createMockRes();
    await als.run(TENANT, () =>
      createStudent(
        createMockReq({
          body: {
            name: "Amit",
            mobile: "9111111111",
            packageId: pkg.id,
            package_name: pkg.name,
            instructorId: instructor.id,
            Amount_paid: 6000,
            startDate: "2026-12-01",
          },
        }),
        overPayRes
      )
    );
    assert.equal(overPayRes.statusCode, 400);
    assert.match(overPayRes.body.message, /cannot be greater than package price/i);
  });

  it("creates student, schedule, and 3 WhatsApp queue items in a transaction", async () => {
    const req = createMockReq({
      body: {
        name: "Priya Sharma",
        mobile: "9888888888",
        packageId: pkg.id,
        package_name: pkg.name,
        instructorId: instructor.id,
        Assigned_car_id: car.id,
        Amount_paid: 2000,
        startDate: "2026-12-10",
        batch_time: "09:00 AM - 10:00 AM",
      },
    });
    const res = createMockRes();

    await als.run(TENANT, () => createStudent(req, res));

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.status, true);
    assert.equal(res.body.data.Total_amount, 5000);
    assert.equal(res.body.data.Amount_paid, 2000);
    assert.equal(res.body.data.remaining_amount, 3000);
    assert.equal(res.body.data.Remaining_percentage, 60);
    assert.equal(res.body.schedule.Batch_time, "09:00 AM - 10:00 AM");

    const queued = await als.run(TENANT, async () =>
      prisma.messageQueue.findMany({ where: { recipient: "919888888888" } })
    );
    assert.equal(queued.length, 3);
  });

  it("rejects duplicate student mobile with 409", async () => {
    const res = createMockRes();
    await als.run(TENANT, () =>
      createStudent(
        createMockReq({
          body: {
            name: "Priya Duplicate",
            mobile: "9888888888",
            packageId: pkg.id,
            package_name: pkg.name,
            instructorId: instructor.id,
            Amount_paid: 1000,
            startDate: "2026-12-10",
          },
        }),
        res
      )
    );
    assert.equal(res.statusCode, 409);
  });

  it("marks payment complete and deletes student cleanly", async () => {
    const student = await als.run(TENANT, async () =>
      prisma.student.findFirst({ where: { mobile: "9888888888" } })
    );

    const payRes = createMockRes();
    await als.run(TENANT, () =>
      markPaymentComplete(createMockReq({ params: { id: student.id } }), payRes)
    );
    assert.equal(payRes.statusCode, 200);
    assert.equal(payRes.body.data.Amount_paid, 5000);
    assert.equal(payRes.body.data.remaining_amount, 0);
    assert.equal(payRes.body.data.Remaining_percentage, 0);

    const updRes = createMockRes();
    await als.run(TENANT, () =>
      updateStudent(
        createMockReq({
          params: { id: student.id },
          body: { Enrollment_status: "Completed" },
        }),
        updRes
      )
    );
    assert.equal(updRes.statusCode, 200);
    assert.equal(updRes.body.data.Enrollment_status, "Completed");

    const delRes = createMockRes();
    await als.run(TENANT, () =>
      deleteStudent(createMockReq({ params: { id: student.id } }), delRes)
    );
    assert.equal(delRes.statusCode, 200);

    const afterDelete = await als.run(TENANT, async () =>
      prisma.student.findUnique({ where: { id: student.id } })
    );
    assert.equal(afterDelete, null);
  });

  it("skips WhatsApp queuing when Switch Off Mode is active", async () => {
    await als.run(TENANT, async () =>
      prisma.whatsAppToken.create({
        data: {
          wabaId: "waba-1",
          phoneNumberId: "phone-1",
          accessToken: "token-1",
          status: "CONNECTED",
          schoolId: TENANT,
          switchOffMode: true,
          systemID: TENANT,
        },
      })
    );

    const res = createMockRes();
    await als.run(TENANT, () =>
      createStudent(
        createMockReq({
          body: {
            name: "Silent Student",
            mobile: "9777777777",
            packageId: pkg.id,
            package_name: pkg.name,
            instructorId: instructor.id,
            Assigned_car_id: car.id,
            Amount_paid: 1500,
            startDate: "2026-12-10",
            batch_time: "11:00 AM - 12:00 PM",
          },
        }),
        res
      )
    );

    assert.equal(res.statusCode, 201);
    const queued = await als.run(TENANT, async () =>
      prisma.messageQueue.findMany({ where: { recipient: "919777777777" } })
    );
    assert.equal(queued.length, 0);
  });
});
