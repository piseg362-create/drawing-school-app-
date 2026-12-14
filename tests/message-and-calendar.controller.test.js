import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";
import { createMockReq, createMockRes } from "./helpers/httpMock.js";

const tempDb = setupTempDatabase("msg-cal-test-");
const { default: prisma, als } = await import("../main/server/config/database.js");
const {
  verifyWebhook,
  enqueueMessage,
  retryMessage,
} = await import("../main/server/controllers/message.controller/message.controller.js");
const {
  getEvents,
  createEvent,
} = await import("../main/server/controllers/calendar.controller/calendar.controller.js");

const TENANT = "school-msg-cal";

describe("message and calendar controllers", () => {
  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("verifies Meta webhook challenge and rejects wrong token", async () => {
    process.env.META_WEBHOOK_VERIFY_TOKEN = "secret-verify-token";

    const okRes = createMockRes();
    await verifyWebhook(
      createMockReq({
        query: {
          "hub.mode": "subscribe",
          "hub.verify_token": "secret-verify-token",
          "hub.challenge": "challenge-123",
        },
      }),
      okRes
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.sent, "challenge-123");

    const badTokenRes = createMockRes();
    await verifyWebhook(
      createMockReq({
        query: {
          "hub.mode": "subscribe",
          "hub.verify_token": "wrong",
          "hub.challenge": "challenge-123",
        },
      }),
      badTokenRes
    );
    assert.equal(badTokenRes.statusCode, 403);

    const missingRes = createMockRes();
    await verifyWebhook(createMockReq({ query: {} }), missingRes);
    assert.equal(missingRes.statusCode, 400);
  });

  it("enqueues and retries messages while respecting WhatsApp policy", async () => {
    const enqueueRes = createMockRes();
    await als.run(TENANT, () =>
      enqueueMessage(
        createMockReq({
          body: {
            recipient: "919999999999",
            templateName: "custom_notice",
            variables: { name: "Test" },
          },
        }),
        enqueueRes
      )
    );
    assert.equal(enqueueRes.statusCode, 201);
    const msgId = enqueueRes.body.data.id;

    // Simulate failed message then retry
    await als.run(TENANT, () =>
      prisma.messageQueue.update({
        where: { id: msgId },
        data: { status: "FAILED", attempts: 3, lastError: "Timeout" },
      })
    );

    const retryRes = createMockRes();
    await als.run(TENANT, () => retryMessage(createMockReq({ params: { id: msgId } }), retryRes));
    assert.equal(retryRes.statusCode, 200);
    assert.equal(retryRes.body.data.status, "PENDING");
    assert.equal(retryRes.body.data.attempts, 0);
    assert.equal(retryRes.body.data.lastError, null);

    // Activate switch-off mode and confirm new enqueue is blocked
    await als.run(TENANT, () =>
      prisma.whatsAppToken.create({
        data: {
          wabaId: "waba-msg",
          phoneNumberId: "phone-msg",
          accessToken: "tok",
          status: "CONNECTED",
          schoolId: TENANT,
          switchOffMode: true,
          systemID: TENANT,
        },
      })
    );

    const blockedRes = createMockRes();
    await als.run(TENANT, () =>
      enqueueMessage(
        createMockReq({ body: { recipient: "919999999999", templateName: "custom_notice" } }),
        blockedRes
      )
    );
    assert.equal(blockedRes.statusCode, 400);
  });

  it("creates calendar events and merges mocked Google ICS holidays", async () => {
    const badRes = createMockRes();
    await als.run(TENANT, () => createEvent(createMockReq({ body: { title: "Missing Date" } }), badRes));
    assert.equal(badRes.statusCode, 400);

    const createRes = createMockRes();
    await als.run(TENANT, () =>
      createEvent(
        createMockReq({
          body: { title: "RTO Inspection", date: "2026-12-20", description: "Track check" },
        }),
        createRes
      )
    );
    assert.equal(createRes.statusCode, 201);

    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => ({
      text: async () =>
        [
          "BEGIN:VCALENDAR",
          "BEGIN:VEVENT",
          "DTSTART;VALUE=DATE:20261225",
          "SUMMARY:Christmas Day",
          "END:VEVENT",
          "END:VCALENDAR",
        ].join("\n"),
    });

    try {
      const listRes = createMockRes();
      await als.run(TENANT, () => getEvents(createMockReq(), listRes));
      assert.equal(listRes.statusCode, 200);
      assert.equal(listRes.body.data.length, 2);
      assert.ok(listRes.body.data.some((e) => e.title.includes("Christmas Day") && e.type === "HOLIDAY"));
      assert.ok(listRes.body.data.some((e) => e.title === "RTO Inspection" && e.type === "TASK"));
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
