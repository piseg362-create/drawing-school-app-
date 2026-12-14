import crypto from "node:crypto";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";
import { createMockReq, createMockRes } from "./helpers/httpMock.js";

const tempDb = setupTempDatabase("payment-test-");
const { default: prisma } = await import("../main/server/config/database.js");
const { processLicensePayment } = await import(
  "../main/server/controllers/payment.controller/payment.controller.js"
);

describe("payment.controller processLicensePayment", () => {
  before(async () => {
    process.env.RAZORPAY_KEY_SECRET = "test_razorpay_secret";
    await prisma.demoStatus.create({
      data: { isDemo: true, startDate: new Date() },
    });
  });

  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("rejects missing Razorpay parameters and simulate bypass attempts with 400", async () => {
    const res = createMockRes();
    await processLicensePayment(createMockReq({ body: { razorpay_order_id: "order_1" } }), res);
    assert.equal(res.statusCode, 400);

    const simRes = createMockRes();
    await processLicensePayment(createMockReq({ body: { simulate: true } }), simRes);
    assert.equal(simRes.statusCode, 400);
    const demo = await prisma.demoStatus.findFirst({});
    assert.equal(demo.isDemo, true);
  });

  it("rejects tampered signature with 400 and leaves demo active", async () => {
    const res = createMockRes();
    await processLicensePayment(
      createMockReq({
        body: {
          razorpay_order_id: "order_123",
          razorpay_payment_id: "pay_456",
          razorpay_signature: "invalid_signature",
        },
      }),
      res
    );
    assert.equal(res.statusCode, 400);
    const demo = await prisma.demoStatus.findFirst({});
    assert.equal(demo.isDemo, true);
  });

  it("verifies valid HMAC-SHA256 signature and unlocks license", async () => {
    const orderId = "order_valid_1";
    const paymentId = "pay_valid_1";
    const signature = crypto
      .createHmac("sha256", "test_razorpay_secret")
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const res = createMockRes();
    await processLicensePayment(
      createMockReq({
        body: {
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
        },
      }),
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);

    const demo = await prisma.demoStatus.findFirst({});
    assert.equal(demo.isDemo, false);
  });
});
