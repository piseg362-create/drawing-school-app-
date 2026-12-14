import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getMonthlyWhatsAppSpend,
  getWhatsAppSendingBlockReason,
  cancelPendingMessages,
} from "../main/server/config/whatsappPolicy.js";

function createMockDb({ token = null, sentMessages = [], updatedCount = 0 } = {}) {
  let lastUpdateManyArgs = null;
  return {
    get lastUpdateManyArgs() {
      return lastUpdateManyArgs;
    },
    whatsAppToken: {
      async findFirst() {
        return token;
      },
    },
    messageQueue: {
      async findMany() {
        return sentMessages;
      },
      async updateMany(args) {
        lastUpdateManyArgs = args;
        return { count: updatedCount };
      },
    },
  };
}

describe("whatsappPolicy", () => {
  it("calculates monthly spend using utility and marketing rates", async () => {
    const db = createMockDb({
      sentMessages: [
        { template: { category: "UTILITY" } },
        { template: { category: "UTILITY" } },
        { template: { category: "MARKETING" } },
      ],
    });

    const spend = await getMonthlyWhatsAppSpend(
      { utilityRate: 0.2, monthlyBudget: 10, safeMode: true },
      db
    );

    assert.equal(spend.monthSentCount, 3);
    assert.ok(Math.abs(spend.monthSpend - 1.2) < 1e-9);
    assert.equal(spend.monthlyBudget, 10);
    assert.equal(spend.budgetReached, false);
  });

  it("blocks sending when switchOffMode is enabled", async () => {
    const db = createMockDb({ token: { switchOffMode: true, safeMode: false } });
    const result = await getWhatsAppSendingBlockReason(db);

    assert.equal(result.blocked, true);
    assert.equal(result.code, "SWITCH_OFF_MODE");
  });

  it("blocks sending when safeMode monthly budget is reached", async () => {
    const db = createMockDb({
      token: { switchOffMode: false, safeMode: true, monthlyBudget: 1.0, utilityRate: 0.5 },
      sentMessages: [
        { template: { category: "UTILITY" } },
        { template: { category: "UTILITY" } },
      ],
    });

    const result = await getWhatsAppSendingBlockReason(db);

    assert.equal(result.blocked, true);
    assert.equal(result.code, "SAFE_MODE_BUDGET_REACHED");
    assert.equal(result.budgetReached, true);
  });

  it("allows sending when within safeMode budget", async () => {
    const db = createMockDb({
      token: { switchOffMode: false, safeMode: true, monthlyBudget: 5.0, utilityRate: 0.5 },
      sentMessages: [{ template: { category: "UTILITY" } }],
    });

    const result = await getWhatsAppSendingBlockReason(db);

    assert.equal(result.blocked, false);
    assert.equal(result.code, null);
    assert.equal(result.monthSentCount, 1);
  });

  it("marks PENDING messages as FAILED when cancelled", async () => {
    const db = createMockDb({ updatedCount: 4 });
    const count = await cancelPendingMessages("Switch off enabled", db);

    assert.equal(count, 4);
    assert.deepEqual(db.lastUpdateManyArgs, {
      where: { status: "PENDING" },
      data: {
        status: "FAILED",
        processingAt: null,
        lastError: "Switch off enabled",
      },
    });
  });
});
