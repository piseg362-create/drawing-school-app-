import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupTempDatabase } from "./helpers/tempDb.js";
import { createMockReq, createMockRes } from "./helpers/httpMock.js";

const tempDb = setupTempDatabase("finance-controller-test-");
const { default: prisma, als } = await import("../main/server/config/database.js");
const { createStudent } = await import(
  "../main/server/controllers/student.controller/create.student.controller.js"
);
const { markPaymentComplete } = await import(
  "../main/server/controllers/student.controller/update.student.payment.js"
);
const {
  getFinanceOverviewController,
  collectStudentFeeController,
  getExpensesController,
  addExpenseController,
  updateExpenseController,
  deleteExpenseController,
  getInvoiceSettingsController,
  saveInvoiceSettingsController,
  getCaExportBundleController,
} = await import("../main/server/controllers/finance.controller.js");
const { listStudentPayments, computeGstBreakup } = await import(
  "../main/server/services/financeService.js"
);

const TENANT_A = "school-finance-a";
const TENANT_B = "school-finance-b";

describe("financial management & revenue controllers", () => {
  let carA;
  let pkgA;
  let instructorA;
  let studentAId;
  let studentBId;
  let createdExpenseId;

  before(async () => {
    await als.run(TENANT_A, async () => {
      carA = await prisma.car.create({
        data: {
          name: "Swift VXi",
          transmission: "Manual",
          car_Number: "MH12FIN001",
          car_year: "2024",
        },
      });
      pkgA = await prisma.package.create({
        data: { name: "Standard 4W", price: 5000, duration: 21 },
      });
      instructorA = await prisma.instructor.create({
        data: {
          name: "Rajesh Verma",
          mobile: "9811112222",
          licenseNumber: "MH-INS-101",
          joiningDate: new Date("2025-01-01"),
          payment: 20000,
          paymentDate: 1,
          assignedCarId: carA.id,
        },
      });

      const cycle = await prisma.paymentCycle.create({
        data: {
          instructorId: instructorA.id,
          month: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
          baseAmount: 20000,
          deductions: 0,
          bonus: 0,
          amountTaken: 2000,
          netAmount: 18000,
          note: "Payroll settlement",
          status: "PAID",
          paidAt: new Date(),
        },
      });

      await prisma.paymentTaken.create({
        data: {
          paymentCycleId: cycle.id,
          amount: 2000,
          note: "Mid-month advance",
          takenAt: new Date(),
        },
      });
    });

    await als.run(TENANT_B, async () => {
      const carB = await prisma.car.create({
        data: {
          name: "i20",
          transmission: "Manual",
          car_Number: "KA01OTH999",
          car_year: "2024",
        },
      });
      const pkgB = await prisma.package.create({
        data: { name: "Pro 4W", price: 9000, duration: 30 },
      });
      const instB = await prisma.instructor.create({
        data: {
          name: "Tenant B Coach",
          mobile: "9700000000",
          licenseNumber: "KA-OTH-1",
          joiningDate: new Date("2025-01-01"),
          payment: 15000,
          paymentDate: 1,
          assignedCarId: carB.id,
        },
      });
      const stB = await prisma.student.create({
        data: {
          name: "Tenant B Student",
          mobile: "9700000001",
          packageId: pkgB.id,
          package_name: pkgB.name,
          Assigned_Instructor: instB.id,
          Assigned_car_id: carB.id,
          Total_amount: 9000,
          Amount_paid: 9000,
          Remaining_percentage: 0,
          remaining_amount: 0,
          Course_Start_date: new Date(),
        },
      });
      studentBId = stB.id;
    });
  });

  after(async () => {
    await prisma.$disconnect();
    tempDb.cleanup();
  });

  it("logs initial enrollment payment when createStudent is called", async () => {
    const res = createMockRes();
    await als.run(TENANT_A, () =>
      createStudent(
        createMockReq({
          body: {
            name: "Aarav Sharma",
            mobile: "9822223333",
            packageId: pkgA.id,
            package_name: pkgA.name,
            instructorId: instructorA.id,
            Amount_paid: 2000,
            Assigned_car_id: carA.id,
            batch_time: "09:00 AM",
            startDate: new Date().toISOString().slice(0, 10),
          },
        }),
        res
      )
    );

    assert.equal(res.statusCode, 201);
    studentAId = res.body.data.id;

    const ledger = await als.run(TENANT_A, () => listStudentPayments(TENANT_A));
    assert.equal(ledger.length, 1);
    assert.equal(ledger[0].studentId, studentAId);
    assert.equal(ledger[0].amount, 2000);
  });

  it("rejects overpayment and records partial installment via collectStudentFeeController", async () => {
    const badRes = createMockRes();
    await als.run(TENANT_A, () =>
      collectStudentFeeController(
        createMockReq({
          body: { studentId: studentAId, amount: 4000, paymentMethod: "UPI" },
        }),
        badRes
      )
    );
    assert.equal(badRes.statusCode, 400);

    const goodRes = createMockRes();
    await als.run(TENANT_A, () =>
      collectStudentFeeController(
        createMockReq({
          body: {
            studentId: studentAId,
            amount: 1500,
            paymentMethod: "UPI",
            note: "2nd installment",
          },
        }),
        goodRes
      )
    );
    assert.equal(goodRes.statusCode, 200);
    assert.equal(goodRes.body.data.student.Amount_paid, 3500);
    assert.equal(goodRes.body.data.student.remaining_amount, 1500);
    assert.equal(goodRes.body.data.payment.paymentMethod, "UPI");
  });

  it("records only collectedDelta in ledger when markPaymentComplete settles balance", async () => {
    const res = createMockRes();
    await als.run(TENANT_A, () =>
      markPaymentComplete(
        createMockReq({
          params: { id: studentAId },
          body: { paymentMethod: "Bank Transfer" },
        }),
        res
      )
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.Amount_paid, 5000);
    assert.equal(res.body.data.remaining_amount, 0);

    const ledger = await als.run(TENANT_A, () => listStudentPayments(TENANT_A));
    assert.equal(ledger.length, 3);
    const totalCollected = ledger.reduce((sum, item) => sum + item.amount, 0);
    assert.equal(totalCollected, 5000);
  });

  it("creates, updates status, lists, and deletes operational expenses", async () => {
    const todayStr = new Date().toISOString().slice(0, 10);

    const invalidRes = createMockRes();
    await als.run(TENANT_A, () =>
      addExpenseController(
        createMockReq({ body: { date: todayStr, category: "Fuel", description: "Petrol", amount: -10 } }),
        invalidRes
      )
    );
    assert.equal(invalidRes.statusCode, 400);

    const addRes = createMockRes();
    await als.run(TENANT_A, () =>
      addExpenseController(
        createMockReq({
          body: {
            date: todayStr,
            category: "Fuel",
            vehicleId: carA.id,
            description: "Full tank petrol",
            amount: 3000,
            status: "Pending",
          },
        }),
        addRes
      )
    );
    assert.equal(addRes.statusCode, 201);
    createdExpenseId = addRes.body.data.expense.id;
    assert.match(addRes.body.data.expense.vehicleName, /Swift VXi/);

    const patchRes = createMockRes();
    await als.run(TENANT_A, () =>
      updateExpenseController(
        createMockReq({ params: { id: createdExpenseId }, body: { status: "Paid" } }),
        patchRes
      )
    );
    assert.equal(patchRes.statusCode, 200);
    assert.equal(patchRes.body.data.status, "Paid");

    // Add a disposable expense to verify delete
    const tempExpRes = createMockRes();
    await als.run(TENANT_A, () =>
      addExpenseController(
        createMockReq({
          body: {
            date: todayStr,
            category: "Cleaning",
            description: "Car wash temp",
            amount: 500,
            status: "Paid",
          },
        }),
        tempExpRes
      )
    );
    assert.equal(tempExpRes.statusCode, 201);

    const delRes = createMockRes();
    await als.run(TENANT_A, () =>
      deleteExpenseController(createMockReq({ params: { id: tempExpRes.body.data.expense.id } }), delRes)
    );
    assert.equal(delRes.statusCode, 200);

    const listRes = createMockRes();
    await als.run(TENANT_A, () => getExpensesController(createMockReq(), listRes));
    assert.equal(listRes.statusCode, 200);
    assert.equal(listRes.body.data.length, 1);
  });

  it("computes revenue, payroll + operational expenses, net profit, and isolates tenants", async () => {
    const resA = createMockRes();
    await als.run(TENANT_A, () => getFinanceOverviewController(createMockReq(), resA));
    assert.equal(resA.statusCode, 200);

    const dataA = resA.body.data;
    // Daily/weekly/monthly/total revenue = 5000 (2000 + 1500 + 1500)
    assert.equal(dataA.summary.daily.revenue, 5000);
    assert.equal(dataA.summary.weekly.revenue, 5000);
    assert.equal(dataA.summary.monthly.revenue, 5000);
    assert.equal(dataA.summary.overall.totalRevenue, 5000);

    // Expenses = Fuel (3000) + Advance (2000) + Net Paid Cycle (18000) = 23000 (no double counting!)
    assert.equal(dataA.summary.overall.totalExpenses, 23000);
    assert.equal(dataA.summary.overall.netProfit, -18000);
    assert.equal(dataA.trends.daily.length, 14);
    assert.equal(dataA.trends.weekly.length, 8);
    assert.equal(dataA.trends.monthly.length, 6);
    assert.equal(dataA.outstandingStudents.length, 0);
    assert.equal(
      dataA.collectionHistory.some((p) => p.studentId === studentBId),
      false
    );

    const resB = createMockRes();
    await als.run(TENANT_B, () => getFinanceOverviewController(createMockReq(), resB));
    assert.equal(resB.statusCode, 200);
    // Tenant B has legacy student with 9000 Amount_paid -> backfilled automatically
    assert.equal(resB.body.data.summary.overall.totalRevenue, 9000);
    assert.equal(resB.body.data.summary.overall.totalExpenses, 0);
    assert.equal(resB.body.data.summary.overall.netProfit, 9000);
  });

  it("saves branded GST invoice settings, computes GST splits, and generates CA export bundle", async () => {
    // 1. Unit check inclusive & exclusive GST computation
    const inc = computeGstBreakup(1180, { gstEnabled: true, gstRate: 18, taxMode: "INCLUSIVE" });
    assert.equal(inc.taxableAmount, 1000);
    assert.equal(inc.cgstAmount, 90);
    assert.equal(inc.sgstAmount, 90);
    assert.equal(inc.grossAmount, 1180);

    const exc = computeGstBreakup(1000, { gstEnabled: true, gstRate: 18, taxMode: "EXCLUSIVE" });
    assert.equal(exc.taxableAmount, 1000);
    assert.equal(exc.totalTax, 180);
    assert.equal(exc.grossAmount, 1180);

    // 2. Save invoice settings for Tenant A only
    const saveRes = createMockRes();
    await als.run(TENANT_A, () =>
      saveInvoiceSettingsController(
        createMockReq({
          body: {
            schoolDisplayName: "Apex Motor Training",
            gstin: "27abcde1234f1z5",
            invoicePrefix: "apx!",
            gstEnabled: true,
            gstRate: 18,
            taxMode: "INCLUSIVE",
          },
        }),
        saveRes
      )
    );
    assert.equal(saveRes.statusCode, 200);
    assert.equal(saveRes.body.data.invoicePrefix, "APX");
    assert.equal(saveRes.body.data.gstin, "27ABCDE1234F1Z5");
    assert.equal(saveRes.body.data.gstEnabled, true);

    // Tenant B remains unaffected (default non-GST)
    const getB = createMockRes();
    await als.run(TENANT_B, () => getInvoiceSettingsController(createMockReq(), getB));
    assert.equal(getB.statusCode, 200);
    assert.equal(getB.body.data.gstEnabled, false);
    assert.equal(getB.body.data.invoicePrefix, "INV");

    // 3. CA Export Bundle includes all Tenant A invoices, sequential APX numbers, and expenses
    const todayStr = new Date().toISOString().slice(0, 10);
    const caRes = createMockRes();
    await als.run(TENANT_A, () =>
      getCaExportBundleController(
        createMockReq({ query: { startDate: todayStr, endDate: todayStr } }),
        caRes
      )
    );
    assert.equal(caRes.statusCode, 200);
    const bundle = caRes.body.data;
    assert.equal(bundle.summary.invoiceCount, 3);
    assert.equal(bundle.summary.grossRevenue, 5000);
    assert.ok(bundle.summary.totalGstCollected > 0);
    assert.equal(bundle.summary.operationalExpenses, 3000);
    assert.equal(bundle.summary.payrollExpenses, 20000);
    assert.match(bundle.invoices[0].invoiceNumber, /^APX-\d{4}-\d{4}$/);
  });
});
