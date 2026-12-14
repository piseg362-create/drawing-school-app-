import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";

const tempDb = setupTempDatabase("demo-test-");
const { default: prisma } = await import("../main/server/config/database.js");
const { calculateTrialStatus, getDemoStatus } = await import(
  "../main/server/controllers/demo.controller/demo.controller.js"
);

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe("calculateTrialStatus", () => {
  const start = new Date("2026-12-01T00:00:00.000Z");

  it("keeps 15 days remaining after 5 minutes (not accelerated)", () => {
    const result = calculateTrialStatus(start, new Date("2026-12-01T00:05:00.000Z"));
    assert.deepEqual(result, { remainingDays: 15, isExpired: false });
  });

  it("returns 1 day remaining after 14 full days", () => {
    const result = calculateTrialStatus(start, new Date("2026-12-15T00:00:00.000Z"));
    assert.deepEqual(result, { remainingDays: 1, isExpired: false });
  });

  it("expires after 15 full days", () => {
    const result = calculateTrialStatus(start, new Date("2026-12-16T00:00:00.000Z"));
    assert.deepEqual(result, { remainingDays: 0, isExpired: true });
  });

  it("clamps negative clock drift to full duration", () => {
    const result = calculateTrialStatus(start, new Date("2026-11-30T22:00:00.000Z"));
    assert.deepEqual(result, { remainingDays: 15, isExpired: false });
  });

  it("treats invalid start dates as expired", () => {
    const result = calculateTrialStatus("invalid-date", new Date("2026-12-01T00:00:00.000Z"));
    assert.deepEqual(result, { remainingDays: 0, isExpired: true });
  });
});

describe("getDemoStatus controller", () => {
  before(async () => {
    await prisma.demoStatus.deleteMany({});
  });

  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("creates an initial 15-day demo record when none exists", async () => {
    const res = createMockRes();
    await getDemoStatus({}, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.isDemo, true);
    assert.equal(res.body.remainingDays, 15);
    assert.equal(res.body.isExpired, false);
  });

  it("returns unlocked state when isDemo is false", async () => {
    const existing = await prisma.demoStatus.findFirst({});
    await prisma.demoStatus.update({
      where: { id: existing.id },
      data: { isDemo: false },
    });

    const res = createMockRes();
    await getDemoStatus({}, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.isDemo, false);
    assert.equal(res.body.isExpired, false);
    assert.equal(res.body.remainingDays, 0);
  });
});
