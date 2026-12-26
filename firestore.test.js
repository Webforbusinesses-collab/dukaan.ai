const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_shop_1";
const BOB_UID = "bob_shop_2";

const [emulatorHost, emulatorPortStr] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085").split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

const past = () => new Date(Date.now() - 5000);
const future = () => new Date(Date.now() + 60000);

test("Unauthenticated users are denied across shop collections", async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  await assertFails(db.collection("users").doc(ALICE_UID).get());
  await assertFails(db.collection("users").doc(ALICE_UID).collection("products").get());
  await assertFails(db.collection("users").doc(ALICE_UID).collection("sales").get());
  await assertFails(
    db.collection("users").doc(ALICE_UID).collection("products").doc("p1").set({
      userId: ALICE_UID,
      name: "Milk",
      category: "Dairy",
      unit: "packet",
      purchasePrice: 42,
      sellingPrice: 50,
      stockQty: 10,
      lowStockThreshold: 5,
      createdAt: past(),
      updatedAt: past(),
    })
  );
});

test("Cross-tenant isolation blocks Bob from Alice's shop data", async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      shopName: "Sri Lakshmi Kirana",
      ownerName: "Lakshmi",
      businessType: "Kirana Store",
      preferredLanguage: "te",
      onboardingCompleted: true,
      createdAt: past(),
      updatedAt: past(),
    });
    await ctx.firestore().collection("users").doc(ALICE_UID).collection("customers").doc("c1").set({
      userId: ALICE_UID,
      name: "Ramesh",
      phone: "9876543210",
      totalPurchases: 500,
      outstandingBalance: 120,
      createdAt: past(),
      updatedAt: past(),
    });
  });

  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(bobDb.collection("users").doc(ALICE_UID).collection("customers").get());
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("customers").doc("c1").update({
      outstandingBalance: 0,
      updatedAt: past(),
    })
  );
});

test("Owner can create, read, and update ShopProfile with valid schema", async () => {
  const db = testEnv.authenticatedContext(ALICE_UID).firestore();
  const created = past();

  await assertSucceeds(
    db.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      shopName: "Aahana Retail",
      ownerName: "Suresh",
      businessType: "General Store",
      phone: "9848012345",
      city: "Hyderabad",
      preferredLanguage: "mix",
      onboardingCompleted: true,
      createdAt: created,
      updatedAt: created,
    })
  );

  await assertSucceeds(
    db.collection("users").doc(ALICE_UID).update({
      preferredLanguage: "te",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject ghost field
  await assertFails(
    db.collection("users").doc(ALICE_UID).update({
      isAdmin: true,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject immutable createdAt modification
  await assertFails(
    db.collection("users").doc(ALICE_UID).update({
      createdAt: new Date(Date.now() - 1000),
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject future timestamp
  await assertFails(
    db.collection("users").doc(ALICE_UID).update({
      shopName: "Tampered",
      updatedAt: future(),
    })
  );
});

test("Owner can manage products, sales, expenses, customers, credit payments, alerts, and daily closings", async () => {
  const db = testEnv.authenticatedContext(ALICE_UID).firestore();
  const ts = past();

  await assertSucceeds(
    db.collection("users").doc(ALICE_UID).collection("products").doc("prod_1").set({
      userId: ALICE_UID,
      name: "Dairy Fresh Milk 500ml",
      category: "Dairy",
      unit: "packet",
      purchasePrice: 42,
      sellingPrice: 50,
      stockQty: 20,
      lowStockThreshold: 5,
      imageKey: "milk",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Reject extra @DocumentId 'id' key
  await assertFails(
    db.collection("users").doc(ALICE_UID).collection("products").doc("prod_2").set({
      id: "prod_2",
      userId: ALICE_UID,
      name: "Bad",
      category: "Dairy",
      unit: "packet",
      purchasePrice: 10,
      sellingPrice: 20,
      stockQty: 5,
      lowStockThreshold: 2,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    db.collection("users").doc(ALICE_UID).collection("products").doc("prod_1").update({
      stockQty: 15,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertSucceeds(
    db.collection("users").doc(ALICE_UID).collection("sales").doc("sale_1").set({
      userId: ALICE_UID,
      productId: "prod_1",
      productName: "Dairy Fresh Milk 500ml",
      quantity: 5,
      unit: "packet",
      purchasePrice: 42,
      sellingPrice: 50,
      totalAmount: 250,
      grossProfit: 40,
      paymentMode: "CASH",
      source: "VOICE",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    db.collection("users").doc(ALICE_UID).collection("expenses").doc("exp_1").set({
      userId: ALICE_UID,
      category: "Electricity",
      amount: 500,
      paymentMode: "UPI",
      source: "VOICE",
      notes: "Monthly bill",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    db.collection("users").doc(ALICE_UID).collection("customers").doc("cust_1").set({
      userId: ALICE_UID,
      name: "Ramesh Kumar",
      phone: "9876543210",
      totalPurchases: 120,
      outstandingBalance: 120,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    db.collection("users").doc(ALICE_UID).collection("credit_payments").doc("pay_1").set({
      userId: ALICE_UID,
      customerId: "cust_1",
      customerName: "Ramesh Kumar",
      amount: 120,
      paymentMode: "CASH",
      source: "VOICE",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Credit payments are immutable once created
  await assertFails(
    db.collection("users").doc(ALICE_UID).collection("credit_payments").doc("pay_1").update({
      amount: 50,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertSucceeds(
    db.collection("users").doc(ALICE_UID).collection("alerts").doc("alert_1").set({
      userId: ALICE_UID,
      type: "LOW_STOCK",
      severity: "HIGH",
      title: "Milk running low",
      detail: "Only 4 packets left",
      resolved: false,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    db.collection("users").doc(ALICE_UID).collection("alerts").doc("alert_1").update({
      resolved: true,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertSucceeds(
    db.collection("users").doc(ALICE_UID).collection("daily_closings").doc("2026-12-22").set({
      userId: ALICE_UID,
      dateKey: "2026-12-22",
      totalSales: 250,
      grossProfit: 40,
      totalExpenses: 500,
      cashReceived: 250,
      upiReceived: 0,
      creditSales: 0,
      expectedCash: -250,
      actualCash: 0,
      difference: 250,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Empty/populated subcollection list queries succeed for owner
  await assertSucceeds(db.collection("users").doc(ALICE_UID).collection("products").get());
  await assertSucceeds(db.collection("users").doc(ALICE_UID).collection("sales").get());
  await assertSucceeds(db.collection("users").doc(ALICE_UID).collection("expenses").get());
  await assertSucceeds(db.collection("users").doc(ALICE_UID).collection("customers").get());
  await assertSucceeds(db.collection("users").doc(ALICE_UID).collection("credit_payments").get());
  await assertSucceeds(db.collection("users").doc(ALICE_UID).collection("alerts").get());
  await assertSucceeds(db.collection("users").doc(ALICE_UID).collection("daily_closings").get());
});
