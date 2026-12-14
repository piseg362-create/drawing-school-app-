import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { shouldRunRecovery, wakeMessageWorker } from "../main/worker/messageWorker.js";

describe("messageWorker scheduling helpers", () => {
  it("throttles stuck-message recovery to once per 60 seconds", () => {
    const start = 1_000_000;
    assert.equal(shouldRunRecovery(0, start), true);
    assert.equal(shouldRunRecovery(start, start + 3_000), false);
    assert.equal(shouldRunRecovery(start, start + 59_999), false);
    assert.equal(shouldRunRecovery(start, start + 60_000), true);
  });

  it("wakeMessageWorker safely no-ops when worker has not been started", () => {
    assert.doesNotThrow(() => wakeMessageWorker());
  });
});
