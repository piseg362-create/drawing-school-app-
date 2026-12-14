import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ACTIVE_POLL_MS,
  IDLE_POLL_MS,
  getMessagePollingPlan,
} from "../renderer/lib/messagePolling.js";

describe("getMessagePollingPlan", () => {
  it("skips message fetch and slows polling to 30s when queue is idle", () => {
    assert.deepEqual(
      getMessagePollingPlan({ isProcessing: false, pendingCount: 0, wasActive: false }),
      {
        isActive: false,
        shouldFetchMessages: false,
        nextDelayMs: IDLE_POLL_MS,
      }
    );
  });

  it("polls messages every 3s when queue is processing or has pending items", () => {
    assert.deepEqual(
      getMessagePollingPlan({ isProcessing: true, pendingCount: 0, wasActive: false }),
      {
        isActive: true,
        shouldFetchMessages: true,
        nextDelayMs: ACTIVE_POLL_MS,
      }
    );

    assert.deepEqual(
      getMessagePollingPlan({ isProcessing: false, pendingCount: 2, wasActive: false }),
      {
        isActive: true,
        shouldFetchMessages: true,
        nextDelayMs: ACTIVE_POLL_MS,
      }
    );
  });

  it("fetches messages one final time when transitioning from active to idle", () => {
    assert.deepEqual(
      getMessagePollingPlan({ isProcessing: false, pendingCount: 0, wasActive: true }),
      {
        isActive: false,
        shouldFetchMessages: true,
        nextDelayMs: IDLE_POLL_MS,
      }
    );
  });

  it("pauses polling while document is hidden", () => {
    assert.deepEqual(
      getMessagePollingPlan({ isProcessing: true, pendingCount: 3, wasActive: true, isHidden: true }),
      {
        isActive: true,
        shouldFetchMessages: false,
        nextDelayMs: null,
      }
    );
  });
});
