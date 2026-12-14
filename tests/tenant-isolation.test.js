import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";

const tempDb = setupTempDatabase("tenant-test-");
const { default: prisma, als } = await import("../main/server/config/database.js");

describe("multi-tenant Prisma isolation", () => {
  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("isolates records across tenants via AsyncLocalStorage", async () => {
    const createdByA = await als.run("tenant-a", async () =>
      prisma.package.create({
        data: { name: "Tenant A Basic", price: 3000, duration: 15 },
      })
    );

    const createdByB = await als.run("tenant-b", async () =>
      prisma.package.create({
        data: { name: "Tenant B Pro", price: 5000, duration: 30 },
      })
    );

    const tenantAPackages = await als.run("tenant-a", async () =>
      prisma.package.findMany()
    );
    assert.equal(tenantAPackages.length, 1);
    assert.equal(tenantAPackages[0].id, createdByA.id);

    const crossTenantUnique = await als.run("tenant-a", async () =>
      prisma.package.findUnique({ where: { id: createdByB.id } })
    );
    assert.equal(crossTenantUnique, null);

    const unauthCount = await prisma.package.count();
    assert.equal(unauthCount, 0);

    await assert.rejects(
      () =>
        als.run("tenant-a", async () =>
          prisma.package.delete({ where: { id: createdByB.id } })
        ),
      /Record not found or access denied/
    );

    const allPackages = await als.run("__BYPASS_TENANT__", async () =>
      prisma.package.findMany()
    );
    assert.equal(allPackages.length, 2);
  });
});
