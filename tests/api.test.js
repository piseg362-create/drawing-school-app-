import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  isValidEmail,
  buildAuthIdentifierPayload,
  storeAuthTokens,
  clearAuthTokens,
  getSystemId,
} from "../renderer/lib/api.js";

function installMockStorage() {
  const store = new Map();
  const storage = {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
  globalThis.window = {};
  globalThis.localStorage = storage;
  return storage;
}

describe("renderer/lib/api helpers", () => {
  let prevWindow;
  let prevLocalStorage;

  beforeEach(() => {
    prevWindow = globalThis.window;
    prevLocalStorage = globalThis.localStorage;
    installMockStorage();
  });

  afterEach(() => {
    globalThis.window = prevWindow;
    globalThis.localStorage = prevLocalStorage;
  });

  it("validates email addresses accurately", () => {
    assert.equal(isValidEmail("owner@school.com"), true);
    assert.equal(isValidEmail("  owner@school.co.in "), true);
    assert.equal(isValidEmail("not-an-email"), false);
    assert.equal(isValidEmail("missing@domain"), false);
  });

  it("classifies email, mobileNumber, and businessName identifiers", () => {
    assert.deepEqual(buildAuthIdentifierPayload("test@example.com"), {
      key: "email",
      value: "test@example.com",
      payload: { email: "test@example.com" },
    });

    assert.deepEqual(buildAuthIdentifierPayload("+919876543210"), {
      key: "mobileNumber",
      value: "+919876543210",
      payload: { mobileNumber: "+919876543210" },
    });

    assert.deepEqual(buildAuthIdentifierPayload("Apex Driving School"), {
      key: "businessName",
      value: "Apex Driving School",
      payload: { businessName: "Apex Driving School" },
    });
  });

  it("stores and clears auth tokens while preserving non-token user fields", () => {
    localStorage.setItem(
      "user",
      JSON.stringify({
        businessName: "Apex",
        systemUserId: "tenant-123",
        accessToken: "old-access",
        refreshToken: "old-refresh",
        token: "old-token",
      })
    );

    storeAuthTokens({ accessToken: "new-access", refreshToken: "new-refresh" });
    assert.equal(localStorage.getItem("accessToken"), "new-access");
    assert.equal(localStorage.getItem("token"), "new-access");
    assert.equal(localStorage.getItem("refreshToken"), "new-refresh");

    clearAuthTokens();
    assert.equal(localStorage.getItem("accessToken"), null);
    assert.equal(localStorage.getItem("refreshToken"), null);
    assert.equal(localStorage.getItem("token"), null);

    const remainingUser = JSON.parse(localStorage.getItem("user"));
    assert.equal(remainingUser.businessName, "Apex");
    assert.equal(remainingUser.accessToken, undefined);
    assert.equal(getSystemId(), "tenant-123");
  });
});
