import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";
import { createMockReq, createMockRes } from "./helpers/httpMock.js";

const tempDb = setupTempDatabase("crm-controller-test-");
const { default: prisma, als } = await import("../main/server/config/database.js");
const { createStudent } = await import(
  "../main/server/controllers/student.controller/create.student.controller.js"
);
const {
  createEnquiryController,
  deleteEnquiryController,
  getEnquiriesController,
  getReferralsController,
  updateEnquiryController,
} = await import("../main/server/controllers/crm.controller.js");

const TENANT_A = "school-crm-a";
const TENANT_B = "school-crm-b";

describe("enquiries CRM and optional referral/discount tracker", () => {
  let carA;
  let pkgA;
  let instructorA;
  let referrerStudentId;
  let enquiryToConvertId;

  before(async () => {
    await als.run(TENANT_A, async () => {
      carA = await prisma.car.create({
        data: {
          name: "Baleno Delta",
          transmission: "Manual",
          car_Number: "MH12CRM001",
          car_year: "2025",
        },
      });
      pkgA = await prisma.package.create({
        data: { name: "Standard 21D", price: 5000, duration: 21 },
      });
      instructorA = await prisma.instructor.create({
        data: {
          name: "Anil Kumar",
          mobile: "9811110000",
          licenseNumber: "MH-INS-CRM",
          joiningDate: new Date("2025-01-01"),
          payment: 20000,
          paymentDate: 1,
          assignedCarId: carA.id,
        },
      });
    });

    await als.run(TENANT_B, async () => {
      await prisma.car.create({
        data: {
          name: "Alto",
          transmission: "Manual",
          car_Number: "KA01CRM999",
          car_year: "2024",
        },
      });
    });
  });

  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("creates, updates, filters, and deletes walk-in/phone enquiries", async () => {
    const todayStr = new Date().toISOString().slice(0, 10);

    const badRes = createMockRes();
    await als.run(TENANT_A, () =>
      createEnquiryController(createMockReq({ body: { name: "No Phone" } }), badRes)
    );
    assert.equal(badRes.statusCode, 400);

    const addRes1 = createMockRes();
    await als.run(TENANT_A, () =>
      createEnquiryController(
        createMockReq({
          body: {
            name: "Kiran Kulkarni",
            mobile: "9810001111",
            source: "Walk-In",
            interestedPackageId: pkgA.id,
            preferredBatchTime: "08:00 AM - 09:00 AM",
            followUpDate: todayStr,
            notes: "Wants weekend orientation",
          },
        }),
        addRes1
      )
    );
    assert.equal(addRes1.statusCode, 201);
    enquiryToConvertId = addRes1.body.data.id;
    assert.equal(addRes1.body.data.interestedPackageName, "Standard 21D");

    const addRes2 = createMockRes();
    await als.run(TENANT_A, () =>
      createEnquiryController(
        createMockReq({
          body: {
            name: "Temp Lead",
            mobile: "9810002222",
            source: "Phone Call",
            status: "FOLLOW_UP",
          },
        }),
        addRes2
      )
    );
    assert.equal(addRes2.statusCode, 201);

    const updRes = createMockRes();
    await als.run(TENANT_A, () =>
      updateEnquiryController(
        createMockReq({
          params: { id: enquiryToConvertId },
          body: { status: "TRIAL_BOOKED" },
        }),
        updRes
      )
    );
    assert.equal(updRes.statusCode, 200);
    assert.equal(updRes.body.data.status, "TRIAL_BOOKED");

    const listRes = createMockRes();
    await als.run(TENANT_A, () =>
      getEnquiriesController(createMockReq({ query: { status: "DUE_TODAY" } }), listRes)
    );
    assert.equal(listRes.statusCode, 200);
    assert.equal(listRes.body.data.enquiries.length, 1);
    assert.equal(listRes.body.data.counts.trialBooked, 1);

    const delRes = createMockRes();
    await als.run(TENANT_A, () =>
      deleteEnquiryController(createMockReq({ params: { id: addRes2.body.data.id } }), delRes)
    );
    assert.equal(delRes.statusCode, 200);

    // Tenant B sees zero Tenant A enquiries
    const listB = createMockRes();
    await als.run(TENANT_B, () => getEnquiriesController(createMockReq(), listB));
    assert.equal(listB.statusCode, 200);
    assert.equal(listB.body.data.enquiries.length, 0);
  });

  it("enrolls student cleanly with NO discount required when user leaves discount empty", async () => {
    const res = createMockRes();
    await als.run(TENANT_A, () =>
      createStudent(
        createMockReq({
          body: {
            name: "Sneha Joshi",
            mobile: "9820001111",
            packageId: pkgA.id,
            package_name: pkgA.name,
            instructorId: instructorA.id,
            Amount_paid: 2000,
            Assigned_car_id: carA.id,
            batch_time: "09:00 AM - 10:00 AM",
            startDate: new Date().toISOString().slice(0, 10),
          },
        }),
        res
      )
    );

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.data.Total_amount, 5000);
    assert.equal(res.body.data.remaining_amount, 3000);
    referrerStudentId = res.body.data.id;
  });

  it("applies optional Flat/Percent discount & referral, converts enquiry, and updates referral leaderboard", async () => {
    // Reject > 100% discount
    const badDiscRes = createMockRes();
    await als.run(TENANT_A, () =>
      createStudent(
        createMockReq({
          body: {
            name: "Bad Discount",
            mobile: "9820009999",
            packageId: pkgA.id,
            package_name: pkgA.name,
            instructorId: instructorA.id,
            Amount_paid: 0,
            Assigned_car_id: carA.id,
            batch_time: "10:00 AM - 11:00 AM",
            startDate: new Date().toISOString().slice(0, 10),
            discountType: "PERCENT",
            discountValue: 120,
          },
        }),
        badDiscRes
      )
    );
    assert.equal(badDiscRes.statusCode, 400);

    // Valid enrollment converting enquiry + Flat ₹500 discount + Referred by Sneha Joshi
    const enrollRes = createMockRes();
    await als.run(TENANT_A, () =>
      createStudent(
        createMockReq({
          body: {
            name: "Kiran Kulkarni",
            mobile: "9810001111",
            packageId: pkgA.id,
            package_name: pkgA.name,
            instructorId: instructorA.id,
            Amount_paid: 2500,
            Assigned_car_id: carA.id,
            batch_time: "08:00 AM - 09:00 AM",
            startDate: new Date().toISOString().slice(0, 10),
            discountType: "FLAT",
            discountValue: 500,
            couponCode: "FRIEND500",
            referredByStudentId: referrerStudentId,
            enquiryId: enquiryToConvertId,
          },
        }),
        enrollRes
      )
    );

    assert.equal(enrollRes.statusCode, 201);
    assert.equal(enrollRes.body.data.Total_amount, 4500);
    assert.equal(enrollRes.body.data.Amount_paid, 2500);
    assert.equal(enrollRes.body.data.remaining_amount, 2000);

    // Verify enquiry was marked CONVERTED automatically
    const enqAfter = createMockRes();
    await als.run(TENANT_A, () =>
      getEnquiriesController(createMockReq({ query: { status: "CONVERTED" } }), enqAfter)
    );
    assert.equal(enqAfter.body.data.enquiries.length, 1);
    assert.equal(enqAfter.body.data.enquiries[0].convertedStudentId, enrollRes.body.data.id);

    // Verify Referrals & Discounts dashboard summary
    const refRes = createMockRes();
    await als.run(TENANT_A, () => getReferralsController(createMockReq(), refRes));
    assert.equal(refRes.statusCode, 200);
    const refData = refRes.body.data;
    assert.equal(refData.summary.totalReferrals, 1);
    assert.equal(refData.summary.discountedEnrollments, 1);
    assert.equal(refData.summary.totalDiscountsGiven, 500);
    assert.equal(refData.topReferrers[0].referrerName, "Sneha Joshi");
    assert.equal(refData.topReferrers[0].referralsCount, 1);
    assert.equal(refData.topReferrers[0].revenueGenerated, 4500);
  });
});
