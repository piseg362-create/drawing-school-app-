import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";
import { createMockReq, createMockRes } from "./helpers/httpMock.js";

const tempDb = setupTempDatabase("whatsapp-lock-test-");
const { default: prisma, als } = await import("../main/server/config/database.js");
const {
  hashLockPassword,
  verifyLockPassword,
  issueUnlockToken,
  isUnlockTokenValid,
  requireWhatsAppUnlocked,
} = await import("../main/server/config/whatsappLock.js");
const {
  getWhatsAppLockStatus,
  unlockWhatsAppSetup,
  lockWhatsAppSetup,
  setWhatsAppLockPassword,
  resetWhatsAppLockPassword,
} = await import("../main/server/controllers/whatsapp.controller/lock.controller.js");

const TENANT_A = "school-lock-a";
const TENANT_B = "school-lock-b";

describe("whatsappLock helpers and middleware", () => {
  before(async () => {
    await als.run(TENANT_A, async () => {
      await prisma.schoolSetUp.create({
        data: {
          school_name: "Lock Test School A",
          contact_Number: "9999999999",
          support_Email: "a@school.com",
          address: "Main Street",
        },
      });
    });

    await als.run(TENANT_B, async () => {
      await prisma.schoolSetUp.create({
        data: {
          school_name: "Lock Test School B",
          contact_Number: "8888888888",
          support_Email: "b@school.com",
          address: "Second Street",
        },
      });
    });
  });

  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("hashes and verifies passwords with scrypt and rejects short passwords", () => {
    assert.throws(() => hashLockPassword("123"), /at least 4 characters/);

    const h1 = hashLockPassword("mySecret99");
    const h2 = hashLockPassword("mySecret99");
    assert.notEqual(h1, h2);
    assert.equal(verifyLockPassword("mySecret99", h1), true);
    assert.equal(verifyLockPassword("wrongPass", h1), false);
  });

  it("isolates unlock tokens by tenant and honors expiration", () => {
    const tokenA = issueUnlockToken(TENANT_A, 60_000);
    assert.equal(isUnlockTokenValid(tokenA, TENANT_A), true);
    assert.equal(isUnlockTokenValid(tokenA, TENANT_B), false);

    const expiredToken = issueUnlockToken(TENANT_A, -1);
    assert.equal(isUnlockTokenValid(expiredToken, TENANT_A), false);
  });

  it("allows mutations when no lock password is set", async () => {
    const statusRes = createMockRes();
    await als.run(TENANT_A, () => getWhatsAppLockStatus(createMockReq(), statusRes));
    assert.equal(statusRes.statusCode, 200);
    assert.equal(statusRes.body.data.hasLock, false);
    assert.equal(statusRes.body.data.unlocked, true);

    let nextCalled = false;
    await als.run(TENANT_A, () =>
      requireWhatsAppUnlocked(createMockReq(), createMockRes(), () => {
        nextCalled = true;
      })
    );
    assert.equal(nextCalled, true);
  });

  it("sets a lock password, blocks unauthorized mutations with 403, and unlocks only on correct password", async () => {
    // Enable lock for Tenant A
    const setRes = createMockRes();
    await als.run(TENANT_A, () =>
      setWhatsAppLockPassword(createMockReq({ body: { newPassword: "admin-pin-42" } }), setRes)
    );
    assert.equal(setRes.statusCode, 200);
    assert.equal(setRes.body.data.hasLock, true);

    // Without token -> middleware returns 403 locked
    const blockedRes = createMockRes();
    let nextCalled = false;
    await als.run(TENANT_A, () =>
      requireWhatsAppUnlocked(createMockReq(), blockedRes, () => {
        nextCalled = true;
      })
    );
    assert.equal(nextCalled, false);
    assert.equal(blockedRes.statusCode, 403);
    assert.equal(blockedRes.body.locked, true);

    // Wrong password -> 401
    const wrongRes = createMockRes();
    await als.run(TENANT_A, () =>
      unlockWhatsAppSetup(createMockReq({ body: { password: "wrong-password" } }), wrongRes)
    );
    assert.equal(wrongRes.statusCode, 401);
    assert.equal(wrongRes.body.unlocked, false);

    // Correct password -> 200 + token
    const okRes = createMockRes();
    await als.run(TENANT_A, () =>
      unlockWhatsAppSetup(createMockReq({ body: { password: "admin-pin-42" } }), okRes)
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.data.unlocked, true);
    const unlockToken = okRes.body.data.unlockToken;
    assert.ok(unlockToken);

    // Middleware allows Tenant A with token, rejects Tenant A token if used on locked Tenant B
    let allowedA = false;
    await als.run(TENANT_A, () =>
      requireWhatsAppUnlocked(
        createMockReq({ headers: { "x-whatsapp-unlock-token": unlockToken } }),
        createMockRes(),
        () => {
          allowedA = true;
        }
      )
    );
    assert.equal(allowedA, true);

    // Lock Tenant B and confirm Tenant A's token cannot unlock Tenant B
    await als.run(TENANT_B, () =>
      setWhatsAppLockPassword(createMockReq({ body: { newPassword: "tenant-b-pin" } }), createMockRes())
    );
    const crossTenantRes = createMockRes();
    await als.run(TENANT_B, () =>
      requireWhatsAppUnlocked(
        createMockReq({ headers: { "x-whatsapp-unlock-token": unlockToken } }),
        crossTenantRes,
        () => {}
      )
    );
    assert.equal(crossTenantRes.statusCode, 403);

    // Explicit Lock Now revokes token
    await als.run(TENANT_A, () =>
      lockWhatsAppSetup(
        createMockReq({ headers: { "x-whatsapp-unlock-token": unlockToken } }),
        createMockRes()
      )
    );
    const afterLockRes = createMockRes();
    await als.run(TENANT_A, () =>
      requireWhatsAppUnlocked(
        createMockReq({ headers: { "x-whatsapp-unlock-token": unlockToken } }),
        afterLockRes,
        () => {}
      )
    );
    assert.equal(afterLockRes.statusCode, 403);
  });

  it("requires current password to update or remove the lock", async () => {
    const wrongUpdateRes = createMockRes();
    await als.run(TENANT_A, () =>
      setWhatsAppLockPassword(
        createMockReq({ body: { currentPassword: "bad", newPassword: "new-pin-99" } }),
        wrongUpdateRes
      )
    );
    assert.equal(wrongUpdateRes.statusCode, 401);

    const removeRes = createMockRes();
    await als.run(TENANT_A, () =>
      setWhatsAppLockPassword(
        createMockReq({ body: { currentPassword: "admin-pin-42", removeLock: true } }),
        removeRes
      )
    );
    assert.equal(removeRes.statusCode, 200);
    assert.equal(removeRes.body.data.hasLock, false);

    // Mutations allowed again after lock removed
    let allowed = false;
    await als.run(TENANT_A, () =>
      requireWhatsAppUnlocked(createMockReq(), createMockRes(), () => {
        allowed = true;
      })
    );
    assert.equal(allowed, true);
  });

  it("creates a default SchoolSetUp record when setting a lock password before school profile setup", async () => {
    const newTenant = "school-lock-brand-new";
    const res = createMockRes();
    await als.run(newTenant, () =>
      setWhatsAppLockPassword(createMockReq({ body: { newPassword: "first-pin" } }), res)
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.hasLock, true);
    assert.equal(res.body.data.unlocked, true);
    assert.ok(res.body.data.unlockToken);
  });

  it("resets forgotten lock password only after verifying matching account owner credentials", async () => {
    await als.run(TENANT_B, () =>
      setWhatsAppLockPassword(createMockReq({ body: { newPassword: "old-b-pin" } }), createMockRes())
    );

    // Wrong account password -> 401
    const badAuthRes = createMockRes();
    await als.run(TENANT_B, () =>
      resetWhatsAppLockPassword(
        createMockReq({
          body: { identifier: "b@school.com", accountPassword: "wrong", newPassword: "new-b-pin" },
        }),
        badAuthRes,
        {
          fetchFn: async () => ({
            ok: false,
            json: async () => ({ success: false, message: "Invalid credentials" }),
          }),
        }
      )
    );
    assert.equal(badAuthRes.statusCode, 401);

    // Account belonging to another tenant -> 403
    const wrongTenantRes = createMockRes();
    await als.run(TENANT_B, () =>
      resetWhatsAppLockPassword(
        createMockReq({
          body: { identifier: "a@school.com", accountPassword: "valid", newPassword: "new-b-pin" },
        }),
        wrongTenantRes,
        {
          fetchFn: async () => ({
            ok: true,
            json: async () => ({ success: true, data: { systemUserId: TENANT_A } }),
          }),
        }
      )
    );
    assert.equal(wrongTenantRes.statusCode, 403);

    // Matching owner -> 200 + replaces lock password
    const okResetRes = createMockRes();
    await als.run(TENANT_B, () =>
      resetWhatsAppLockPassword(
        createMockReq({
          body: { identifier: "b@school.com", accountPassword: "valid", newPassword: "new-b-pin" },
        }),
        okResetRes,
        {
          fetchFn: async () => ({
            ok: true,
            json: async () => ({ success: true, data: { systemUserId: TENANT_B } }),
          }),
        }
      )
    );
    assert.equal(okResetRes.statusCode, 200);
    assert.equal(okResetRes.body.data.unlocked, true);
    assert.ok(okResetRes.body.data.unlockToken);

    // Old lock password no longer works, new one works
    const oldUnlockRes = createMockRes();
    await als.run(TENANT_B, () =>
      unlockWhatsAppSetup(createMockReq({ body: { password: "old-b-pin" } }), oldUnlockRes)
    );
    assert.equal(oldUnlockRes.statusCode, 401);

    const newUnlockRes = createMockRes();
    await als.run(TENANT_B, () =>
      unlockWhatsAppSetup(createMockReq({ body: { password: "new-b-pin" } }), newUnlockRes)
    );
    assert.equal(newUnlockRes.statusCode, 200);
    assert.equal(newUnlockRes.body.data.unlocked, true);

    // Demo tenant can reset directly without remote call
    const demoResetRes = createMockRes();
    await als.run("demo-school-tenant", () =>
      resetWhatsAppLockPassword(
        createMockReq({ body: { newPassword: "demo-new-pin" } }),
        demoResetRes
      )
    );
    assert.equal(demoResetRes.statusCode, 200);
    assert.equal(demoResetRes.body.data.unlocked, true);
  });
});
