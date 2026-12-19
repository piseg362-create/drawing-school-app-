import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";
import { createMockReq, createMockRes } from "./helpers/httpMock.js";

const tempDb = setupTempDatabase("student-qr-test-");
const { default: prisma, als } = await import("../main/server/config/database.js");
const {
  getStudentIdCard,
  verifyStudentQrCard,
  shareStudentIdCardWhatsApp,
  updateStudentPhoto,
} = await import("../main/server/controllers/student.controller/qr.student.controller.js");

const TENANT_A = "school-qr-a";
const TENANT_B = "school-qr-b";

// Valid 1x1 transparent PNG base64
const SAMPLE_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("student QR identity card & WhatsApp share controllers", () => {
  let studentA;
  let generatedQrPayload;
  let generatedCardCode;

  before(async () => {
    await als.run(TENANT_A, async () => {
      await prisma.schoolSetUp.create({
        data: {
          school_name: "Apex Motor Training",
          contact_Number: "9988776655",
          support_Email: "apex@test.com",
          address: "MG Road, Pune",
        },
      });
      const car = await prisma.car.create({
        data: {
          name: "WagonR",
          transmission: "Manual",
          car_Number: "MH14QR0001",
          car_year: "2025",
        },
      });
      const pkg = await prisma.package.create({
        data: { name: "21-Day 4W", price: 5000, duration: 21 },
      });
      const instructor = await prisma.instructor.create({
        data: {
          name: "Vikas Joshi",
          mobile: "9811002200",
          licenseNumber: "MH-INS-77",
          joiningDate: new Date("2025-01-01"),
          payment: 22000,
          paymentDate: 1,
          assignedCarId: car.id,
        },
      });
      studentA = await prisma.student.create({
        data: {
          name: "Meera Patil",
          mobile: "9876543210",
          packageId: pkg.id,
          package_name: pkg.name,
          Assigned_Instructor: instructor.id,
          Assigned_car_id: car.id,
          Total_amount: 5000,
          Amount_paid: 3000,
          remaining_amount: 2000,
          Remaining_percentage: 40,
          Course_Start_date: new Date("2026-12-10"),
          Course_End_Date: new Date("2026-12-31"),
        },
      });
      await prisma.schedule.create({
        data: {
          student_id: studentA.id,
          Batch_time: "08:00 AM - 09:00 AM",
          Duration_time: "1h",
          Car_id: car.id,
        },
      });
    });
  });

  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("generates student QR ID card payload, shareText, and whatsappUrl", async () => {
    const res = createMockRes();
    await als.run(TENANT_A, () =>
      getStudentIdCard(createMockReq({ params: { id: studentA.id } }), res)
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.status, true);
    const data = res.body.data;
    assert.match(data.cardCode, /^SD-[A-F0-9]{8}$/);
    assert.match(data.qrPayload, /^SCHOOLDESK:ID:/);
    assert.match(data.shareText, /Apex Motor Training/);
    assert.match(data.shareText, /Meera Patil/);
    assert.match(data.shareText, /08:00 AM - 09:00 AM/);
    assert.match(data.whatsappUrl, /https:\/\/api\.whatsapp\.com\/send\?phone=919876543210/);
    assert.equal(data.courseDays, 21);
    assert.ok(Array.isArray(data.attendanceRecords));

    generatedQrPayload = data.qrPayload;
    generatedCardCode = data.cardCode;
  });

  it("verifies signed QR payload, rejects tampered signatures, and supports attendance check-in", async () => {
    // Tampered signature -> 403
    const badRes = createMockRes();
    await als.run(TENANT_A, () =>
      verifyStudentQrCard(
        createMockReq({
          body: { code: `SCHOOLDESK:ID:${studentA.id}:DEAD000000` },
        }),
        badRes
      )
    );
    assert.equal(badRes.statusCode, 403);

    // Valid signed QR + markAttendance -> 200 & PRESENT recorded
    const goodRes = createMockRes();
    await als.run(TENANT_A, () =>
      verifyStudentQrCard(
        createMockReq({
          body: { code: generatedQrPayload, markAttendance: true },
        }),
        goodRes
      )
    );
    assert.equal(goodRes.statusCode, 200);
    assert.equal(goodRes.body.data.verified, true);
    assert.equal(goodRes.body.data.signatureVerified, true);
    assert.equal(goodRes.body.data.todayAttendance.status, "PRESENT");
    assert.equal(goodRes.body.data.todayAttendance.note, "QR ID Card Check-In");

    // Card code lookup works too
    const codeRes = createMockRes();
    await als.run(TENANT_A, () =>
      verifyStudentQrCard(
        createMockReq({
          body: { code: generatedCardCode, markAttendance: false },
        }),
        codeRes
      )
    );
    assert.equal(codeRes.statusCode, 200);
    assert.equal(codeRes.body.data.student.id, studentA.id);

    // Cross-tenant isolation -> 404
    const crossRes = createMockRes();
    await als.run(TENANT_B, () =>
      verifyStudentQrCard(
        createMockReq({
          body: { code: generatedQrPayload },
        }),
        crossRes
      )
    );
    assert.equal(crossRes.statusCode, 404);
  });

  it("supports WhatsApp Web fallback and Cloud API image upload/send", async () => {
    // 1. WhatsApp Web share link
    const webRes = createMockRes();
    await als.run(TENANT_A, () =>
      shareStudentIdCardWhatsApp(
        createMockReq({
          params: { id: studentA.id },
          body: { mode: "whatsapp_web", customCaption: "Custom ID Card Caption" },
        }),
        webRes
      )
    );
    assert.equal(webRes.statusCode, 200);
    assert.equal(webRes.body.data.mode, "whatsapp_web");
    assert.equal(webRes.body.data.shareText, "Custom ID Card Caption");
    assert.match(webRes.body.data.whatsappUrl, /phone=919876543210/);

    // 2. Cloud API not configured -> clean fallback
    const noTokenRes = createMockRes();
    await als.run(TENANT_A, () =>
      shareStudentIdCardWhatsApp(
        createMockReq({
          params: { id: studentA.id },
          body: { mode: "cloud_api", imageBase64: SAMPLE_PNG_DATA_URL },
        }),
        noTokenRes
      )
    );
    assert.equal(noTokenRes.statusCode, 200);
    assert.equal(noTokenRes.body.data.sentViaCloudApi, false);
    assert.equal(noTokenRes.body.data.mode, "whatsapp_web_fallback");

    // 3. With connected Cloud API token -> uploads media and sends image message
    await als.run(TENANT_A, () =>
      prisma.whatsAppToken.create({
        data: {
          wabaId: "waba-123",
          phoneNumberId: "phone-123",
          accessToken: "test-access-token",
          status: "connected",
          schoolId: TENANT_A,
        },
      })
    );

    const calls = [];
    const mockFetch = async (url, init) => {
      calls.push({ url, method: init.method });
      if (url.endsWith("/media")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ id: "media-id-999" }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          messages: [{ id: "wamid.xyz123", message_status: "accepted" }],
        }),
      };
    };

    const cloudRes = createMockRes();
    await als.run(TENANT_A, () =>
      shareStudentIdCardWhatsApp(
        createMockReq({
          params: { id: studentA.id },
          body: {
            mode: "cloud_api",
            imageBase64: SAMPLE_PNG_DATA_URL,
            fetchImpl: mockFetch,
          },
        }),
        cloudRes
      )
    );
    assert.equal(cloudRes.statusCode, 200);
    assert.equal(cloudRes.body.data.sentViaCloudApi, true);
    assert.equal(cloudRes.body.data.mediaId, "media-id-999");
    assert.equal(cloudRes.body.data.messageId, "wamid.xyz123");
    assert.equal(calls.length, 2);
    assert.match(calls[0].url, /\/phone-123\/media$/);
    assert.match(calls[1].url, /\/phone-123\/messages$/);
  });

  it("uploads, retrieves, verifies, and removes student photo on Identity Card", async () => {
    const invalidRes = createMockRes();
    await als.run(TENANT_A, () =>
      updateStudentPhoto(
        createMockReq({
          params: { id: studentA.id },
          body: { photoDataUrl: "not-a-valid-image" },
        }),
        invalidRes
      )
    );
    assert.equal(invalidRes.statusCode, 400);

    const saveRes = createMockRes();
    await als.run(TENANT_A, () =>
      updateStudentPhoto(
        createMockReq({
          params: { id: studentA.id },
          body: { photoDataUrl: SAMPLE_PNG_DATA_URL },
        }),
        saveRes
      )
    );
    assert.equal(saveRes.statusCode, 200);
    assert.equal(saveRes.body.data.photoDataUrl, SAMPLE_PNG_DATA_URL);

    const cardRes = createMockRes();
    await als.run(TENANT_A, () =>
      getStudentIdCard(createMockReq({ params: { id: studentA.id } }), cardRes)
    );
    assert.equal(cardRes.statusCode, 200);
    assert.equal(cardRes.body.data.photoDataUrl, SAMPLE_PNG_DATA_URL);

    const verifyRes = createMockRes();
    await als.run(TENANT_A, () =>
      verifyStudentQrCard(
        createMockReq({ body: { code: generatedCardCode } }),
        verifyRes
      )
    );
    assert.equal(verifyRes.statusCode, 200);
    assert.equal(verifyRes.body.data.student.photoDataUrl, SAMPLE_PNG_DATA_URL);

    const removeRes = createMockRes();
    await als.run(TENANT_A, () =>
      updateStudentPhoto(
        createMockReq({
          params: { id: studentA.id },
          body: { photoDataUrl: null },
        }),
        removeRes
      )
    );
    assert.equal(removeRes.statusCode, 200);
    assert.equal(removeRes.body.data.photoDataUrl, null);
  });
});
