import Bundle from "../src/models/Bundle.js";
import CheckoutReceipt from "../src/models/CheckoutReceipt.js";
import {
  beforeAll,
  beforeEach,
  afterAll,
  test,
  expect,
  jest,
} from "@jest/globals";
import { isReferenced } from "../src/services/mediaService.js";
import { readFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import request from "supertest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";
import Product from "../src/models/Product.js";
import Category from "../src/models/Category.js";
import Collection from "../src/models/Collection.js";
import User from "../src/models/User.js";
import {
  calculatePricing,
  moneyCents,
  pricingAggregationStages,
} from "../src/utils/pricing.js";

const { id, ...base } = JSON.parse(
  readFileSync("tests/fixtures/products.json", "utf8"),
)[0];
process.env.JWT_SECRET =
  "isolated-discount-tests-with-at-least-thirty-two-secret-characters";
process.env.TMP = resolve(".cache/tmp");
process.env.TEMP = process.env.TMP;
mkdirSync(process.env.TMP, { recursive: true });
let mongo,
  app,
  cookie,
  token,
  counter = 0;
const csrf = "c".repeat(64);
const colors = ["Navy", "Copper", "Black"].map((name, i) => ({
  name,
  slug: name.toLowerCase(),
  hex: ["#001144", "#B87333", "#000000"][i],
  images: [base.images[i % base.images.length]],
}));
const payload = (extra = {}, count = 1) => ({
  ...base,
  name: "Discount Wrap Top",
  slug: "discount-top-" + ++counter,
  price: 160,
  isBestSeller: false,
  collections: ["essentials"],
  colorVariants: colors.slice(0, count),
  defaultColor: "navy",
  ...extra,
});
const call = (method, path, body) => {
  const r = request(app)
    [method]("/api/admin" + path)
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrf);
  return body === undefined ? r : r.send(body);
};
const create = async (extra, count) =>
  (await call("post", "/products", payload(extra, count)).expect(201)).body
    .data;
const pay = (items, extra = {}) =>
  request(app)
    .post("/api/payment/checkout")
    .auth(token, { type: "bearer" })
    .send({ paymentMethod: "demo", items, ...extra });
beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create({
    binary: { downloadDir: resolve(".cache/mongodb") },
    replSet: { count: 1, dbName: "isolated_bundle_tests" },
  });
  await connectDatabase(mongo.getUri("isolated_bundle_tests"));
  await Promise.all([
    Product.init(),
    Bundle.createIndexes(),
    CheckoutReceipt.createIndexes(),
    Category.init(),
    Collection.init(),
    User.init(),
  ]);
  await Category.create({
    name: "Discount Tops",
    slug: base.category,
    description: "Private discount tests",
  });
  await Collection.create({
    name: "Essentials",
    slug: "essentials",
    description: "Private discount tests",
  });
  const admin = await User.create({
    name: "Discount Test Admin",
    email: "discount-tests@example.com",
    role: "admin",
    passwordHash: "not-a-login-hash",
  });
  const sign = (audience, claims) =>
    jwt.sign(claims, process.env.JWT_SECRET, {
      subject: String(admin._id),
      issuer: "modimal-api",
      audience,
      expiresIn: "1h",
    });
  cookie = "modimal_admin=" + sign("modimal-admin", { version: 0, csrf });
  token = sign("modimal-students", { version: 0 });
  app = createApp();
});
beforeEach(async () => {
  if (mongoose.connection.name !== "isolated_bundle_tests")
    throw new Error("Unsafe test database");
  await Bundle.deleteMany({});
  await CheckoutReceipt.deleteMany({});
  await Product.deleteMany({});
});
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

const bundleBody = (products, extra = {}) => ({
  name: "Summer Essentials",
  slug: "bundle-" + ++counter,
  description: "Existing pieces together",
  images: [base.images[0]],
  price: 220,
  currency: "USD",
  products: products.map((p) => ({ productId: p._id, quantity: 1 })),
  isActive: true,
  ...extra,
});
const makeBundle = async (products, extra) =>
  (await call("post", "/bundles", bundleBody(products, extra)).expect(201)).body
    .data;
const stocked = (extra) =>
  create({ stockQuantity: 20, inStock: true, ...extra });
const publicBundle = (id) => request(app).get("/api/bundles/" + id);
const memberships = async (id) =>
  (await call("get", "/products/" + id).expect(200)).body.data.bundles;
const inventoryPay = (
  items,
  key = "bundle-checkout-" + ++counter,
  extra = {},
) => pay(items, { idempotencyKey: key, ...extra });
test("bundle CRUD uses existing products, manual pricing, reverse summaries and no recursive serialization", async () => {
  const a = await stocked({ price: 90 }),
    b = await stocked({ price: 110 }),
    c = await stocked({ price: 50 });
  const bundle = await makeBundle([a, b, c], {
    discountEnabled: true,
    discountPercentage: 20,
  });
  expect(await Product.countDocuments()).toBe(3);
  expect(bundle).toMatchObject({
    price: 220,
    finalPrice: 176,
    discountAmount: 44,
    individualOriginalPriceTotal: 250,
    individualFinalPriceTotal: 250,
    totalSavings: 74,
    availableQuantity: 20,
    productCount: 3,
  });
  expect(bundle.products.map((p) => p.product._id)).toEqual([
    a._id,
    b._id,
    c._id,
  ]);
  expect(bundle.products[0].product.bundles).toBeUndefined();
  const detail = (
    await request(app)
      .get("/api/products/" + a._id)
      .expect(200)
  ).body.data;
  expect(detail.bundles[0]._id).toBe(bundle._id);
  expect(detail.bundles[0].products).toBeUndefined();
  expect(
    (await publicBundle(bundle.slug).expect(200)).body.data.finalPrice,
  ).toBe(176);
  await call("patch", "/products/" + a._id, {
    price: 100,
    discountEnabled: true,
    discountPercentage: 10,
  }).expect(200);
  expect((await publicBundle(bundle._id)).body.data).toMatchObject({
    price: 220,
    finalPrice: 176,
    individualOriginalPriceTotal: 260,
    individualFinalPriceTotal: 250,
  });
  await call("delete", "/bundles/" + bundle._id).expect(200);
  expect(await Product.countDocuments()).toBe(3);
  expect(await memberships(a._id)).toEqual([]);
});
test("drafts support fewer than two products, publication enforces two distinct members and an image", async () => {
  const a = await stocked();
  const draft = await makeBundle([a], { isActive: false });
  await publicBundle(draft._id).expect(404);
  await call("patch", "/bundles/" + draft._id, { isActive: true }).expect(400);
  await call("post", "/bundles", bundleBody([a, a])).expect(400);
  await call(
    "post",
    "/bundles",
    bundleBody([a], { isActive: true, images: [] }),
  ).expect(400);
  await call("post", "/bundles", bundleBody([], { isActive: false })).expect(
    201,
  );
});
test.each([-1, 101, "20", null])(
  "invalid percentage %p is rejected",
  async (value) => {
    await call(
      "post",
      "/bundles",
      bundleBody([], {
        isActive: false,
        discountEnabled: true,
        discountPercentage: value,
      }),
    ).expect(400);
  },
);
test.each([
  "finalPrice",
  "discountedPrice",
  "discountAmount",
  "individualFinalPriceTotal",
  "totalSavings",
  "availableQuantity",
  "stockQuantity",
])("calculated field %s cannot be submitted", async (key) => {
  await call(
    "post",
    "/bundles",
    bundleBody([], { isActive: false, [key]: 1 }),
  ).expect(400);
});
test("bundle pricing rounds half-up, allows free discounts and disables without stacking product discounts", async () => {
  const a = await stocked({
      price: 100,
      discountEnabled: true,
      discountPercentage: 50,
    }),
    b = await stocked({ price: 100 });
  const bundle = await makeBundle([a, b], {
    price: 0.29,
    discountEnabled: true,
    discountPercentage: 50,
  });
  expect(bundle).toMatchObject({
    finalPrice: 0.15,
    individualFinalPriceTotal: 150,
  });
  const free = (
    await call("patch", "/bundles/" + bundle._id, {
      discountPercentage: 100,
    }).expect(200)
  ).body.data;
  expect(free.finalPrice).toBe(0);
  expect(
    (
      await call("patch", "/bundles/" + bundle._id, {
        discountEnabled: false,
      }).expect(200)
    ).body.data.finalPrice,
  ).toBe(0.29);
  await call("patch", "/bundles/" + bundle._id, {
    discountEnabled: true,
    discountPercentage: 0,
  }).expect(400);
});
test("bidirectional edits preserve unchanged membership quantities and ordering and prevent active bundle underflow atomically", async () => {
  const a = await stocked(),
    b = await stocked(),
    c = await stocked();
  const first = await makeBundle([a, b], {
    products: [
      { productId: b._id, quantity: 3 },
      { productId: a._id, quantity: 2 },
    ],
  });
  const second = await makeBundle([b, c]);
  await call("patch", "/products/" + a._id, {
    bundleIds: [first._id, second._id],
  }).expect(200);
  expect(
    (await publicBundle(first._id)).body.data.products.map((p) => [
      p.productId,
      p.quantity,
    ]),
  ).toEqual([
    [b._id, 3],
    [a._id, 2],
  ]);
  expect((await publicBundle(second._id)).body.data.products[2]).toMatchObject({
    productId: a._id,
    quantity: 1,
  });
  const conflict = await call("patch", "/products/" + a._id, {
    name: "Must Roll Back",
    bundleIds: [],
  }).expect(409);
  expect(conflict.body.message).toContain(first.name);
  expect((await Product.findById(a._id)).name).toBe(a.name);
  expect((await memberships(a._id)).length).toBe(2);
  await call("patch", "/bundles/" + first._id, { isActive: false }).expect(200);
  await call("patch", "/products/" + a._id, { bundleIds: [] }).expect(200);
  expect(await memberships(a._id)).toEqual([]);
  await call("patch", "/bundles/" + second._id, {
    products: [
      { productId: a._id, quantity: 2 },
      { productId: b._id, quantity: 1 },
    ],
  }).expect(200);
  expect((await memberships(a._id))[0]._id).toBe(second._id);
});
test("product creation adds only explicitly selected independent colors and rolls back when a bundle is missing", async () => {
  const a = await stocked(),
    b = await stocked(),
    bundle = await makeBundle([a, b]);
  const created = (
    await call("post", "/products", {
      ...payload({}, 3),
      colorBundleMemberships: { navy: [bundle._id], copper: [], black: [] },
    }).expect(201)
  ).body.data;
  expect((await memberships(created._id)).map((b) => b._id)).toEqual([
    bundle._id,
  ]);
  const sibling = await Product.findOne({
    productGroupId: created.productGroupId,
    defaultColor: "copper",
  });
  expect(await memberships(sibling._id)).toEqual([]);
  const count = await Product.countDocuments();
  await call("post", "/products", {
    ...payload({}, 2),
    colorBundleMemberships: {
      navy: [new mongoose.Types.ObjectId().toString()],
    },
  }).expect(400);
  expect(await Product.countDocuments()).toBe(count);
  await call("post", "/products", {
    ...payload({}, 2),
    bundleIds: [bundle._id],
  }).expect(400);
  await call("patch", "/products/" + a._id, {
    bundleIds: [bundle._id, bundle._id],
  }).expect(400);
});
test("single product creation adds existing bundles and creation-key retries preserve memberships without duplicates", async () => {
  const a = await stocked(),
    b = await stocked(),
    bundle = await makeBundle([a, b]);
  const body = {
    ...payload(),
    bundleIds: [bundle._id],
    creationKey: "987c07db-898e-4733-99e9-dfece6a88b1e",
  };
  const first = (await call("post", "/products", body).expect(201)).body.data;
  const second = (await call("post", "/products", body).expect(201)).body.data;
  expect(second._id).toBe(first._id);
  expect(
    (await publicBundle(bundle._id)).body.data.products.filter(
      (p) => p.productId === first._id,
    ),
  ).toHaveLength(1);
  await call("post", "/products", { ...body, bundleIds: [] }).expect(409);
});
test("bundle publication, sale and derived availability filters run before pagination", async () => {
  const a = await stocked({ stockQuantity: 15 }),
    b = await stocked({ stockQuantity: 8 }),
    c = await stocked({ stockQuantity: 20 });
  const bundle = await makeBundle([a, b, c], {
    products: [
      { productId: a._id, quantity: 1 },
      { productId: b._id, quantity: 1 },
      { productId: c._id, quantity: 2 },
    ],
    discountEnabled: true,
    discountPercentage: 20,
  });
  expect(bundle.availableQuantity).toBe(8);
  await makeBundle([a, b], { isActive: false });
  const list = (
    await request(app)
      .get("/api/bundles?onSale=true&inStock=true&limit=1")
      .expect(200)
  ).body;
  expect(list.pagination.total).toBe(1);
  expect(list.data[0]._id).toBe(bundle._id);
  expect(list.data[0].products).toBeUndefined();
  expect(
    (await call("get", "/bundles?isActive=false").expect(200)).body.pagination
      .total,
  ).toBe(1);
  await Product.updateOne({ _id: c._id }, { $set: { stockQuantity: 1 } });
  expect((await publicBundle(bundle._id)).body.data.availableQuantity).toBe(0);
  expect(
    (await request(app).get("/api/bundles?inStock=true")).body.pagination.total,
  ).toBe(0);
  expect(
    (await request(app).get("/api/bundles?inStock=false")).body.pagination
      .total,
  ).toBe(1);
  await request(app).get("/api/bundles?onSale=yes").expect(400);
  await request(app).get("/api/bundles?search[$ne]=x").expect(400);
});
test("product archival conflicts identify active and inactive bundles, unavailable referenced products disable purchase", async () => {
  const a = await stocked(),
    b = await stocked(),
    bundle = await makeBundle([a, b], { isActive: false });
  expect(
    (await call("delete", "/products/" + a._id).expect(409)).body.message,
  ).toContain(bundle._id);
  await call("patch", "/bundles/" + bundle._id, { isActive: true }).expect(200);
  await Product.updateOne(
    { _id: a._id },
    { $set: { archivedAt: new Date(), inStock: false } },
  );
  expect((await publicBundle(bundle._id)).body.data.inStock).toBe(false);
  await inventoryPay([
    { type: "bundle", bundleId: bundle._id, quantity: 1 },
  ]).expect(409);
});
test("missing, archived members, bad quantity and duplicate slugs are rejected", async () => {
  const a = await stocked(),
    b = await stocked();
  const bundle = await makeBundle([a, b]);
  await call(
    "post",
    "/bundles",
    bundleBody([a, b], { slug: bundle.slug }),
  ).expect(409);
  await call("patch", "/bundles/" + bundle._id, {
    products: [{ productId: a._id, quantity: 0 }],
  }).expect(400);
  await call(
    "post",
    "/bundles",
    bundleBody([{ _id: new mongoose.Types.ObjectId().toString() }], {
      isActive: false,
    }),
  ).expect(400);
  await call(
    "post",
    "/bundles",
    bundleBody([a, b], { images: ["/images/missing.png"] }),
  ).expect(400);
});
test("checkout deducts overlapping inventory atomically and replays the same payment without a second deduction", async () => {
  const a = await stocked({ price: 90, stockQuantity: 10 }),
    b = await stocked({ price: 110, stockQuantity: 10 });
  const bundle = await makeBundle([a, b], {
    products: [
      { productId: a._id, quantity: 2 },
      { productId: b._id, quantity: 1 },
    ],
    discountEnabled: true,
    discountPercentage: 20,
  });
  const items = [
      { type: "product", productId: a._id, quantity: 1 },
      { type: "bundle", bundleId: bundle._id, quantity: 2 },
    ],
    key = "same-payment-key-12345";
  const first = await inventoryPay(items, key).expect(200);
  expect(first.body.total).toBe(442);
  expect((await Product.findById(a._id)).stockQuantity).toBe(5);
  expect((await Product.findById(b._id)).stockQuantity).toBe(8);
  const retry = await inventoryPay(items, key).expect(200);
  expect(retry.body).toEqual(first.body);
  expect((await Product.findById(a._id)).stockQuantity).toBe(5);
  await inventoryPay([{ ...items[0], quantity: 2 }], key).expect(409);
  const receipt = await CheckoutReceipt.findOne({ key }).lean();
  expect(receipt.snapshots[1]).toMatchObject({
    name: bundle.name,
    price: 220,
    discountPercentage: 20,
    finalPrice: 176,
  });
  await call("patch", "/bundles/" + bundle._id, { price: 300 }).expect(200);
  expect(
    (await CheckoutReceipt.findOne({ key }).lean()).snapshots[1].finalPrice,
  ).toBe(176);
});
test("insufficient mixed-cart stock leaves all products and receipts unchanged", async () => {
  const a = await stocked({ stockQuantity: 2 }),
    b = await stocked({ stockQuantity: 5 }),
    bundle = await makeBundle([a, b]);
  await inventoryPay([
    { type: "product", productId: a._id, quantity: 2 },
    { type: "bundle", bundleId: bundle._id, quantity: 1 },
  ]).expect(409);
  expect((await Product.findById(a._id)).stockQuantity).toBe(2);
  expect((await Product.findById(b._id)).stockQuantity).toBe(5);
  expect(await CheckoutReceipt.countDocuments()).toBe(0);
});
test("concurrent duplicate payments deduct once and competing payments cannot oversell", async () => {
  const a = await stocked({ stockQuantity: 1 }),
    b = await stocked({ stockQuantity: 1 }),
    bundle = await makeBundle([a, b]);
  const items = [{ type: "bundle", bundleId: bundle._id, quantity: 1 }];
  const results = await Promise.all([
    inventoryPay(items, "concurrent-payment-key"),
    inventoryPay(items, "concurrent-payment-key"),
  ]);
  expect(results.map((r) => r.status)).toEqual([200, 200]);
  expect(results[0].body.paymentId).toBe(results[1].body.paymentId);
  expect((await Product.findById(a._id)).stockQuantity).toBe(0);
  await inventoryPay(items).expect(409);
  expect(await CheckoutReceipt.countDocuments()).toBe(1);
});
test("bundle checkout requires idempotency and rejects prices, bad sizes, inactive bundles and client totals", async () => {
  const a = await stocked(),
    b = await stocked(),
    bundle = await makeBundle([a, b]);
  await pay([{ type: "bundle", bundleId: bundle._id, quantity: 1 }]).expect(
    400,
  );
  await inventoryPay([
    { type: "bundle", bundleId: bundle._id, quantity: 1, price: 0 },
  ]).expect(400);
  await inventoryPay(
    [{ type: "bundle", bundleId: bundle._id, quantity: 1 }],
    undefined,
    { total: 0 },
  ).expect(400);
  await inventoryPay([
    {
      type: "bundle",
      bundleId: bundle._id,
      quantity: 1,
      sizes: { [a._id]: "NONEXISTENT" },
    },
  ]).expect(400);
  await call("patch", "/bundles/" + bundle._id, { isActive: false }).expect(
    200,
  );
  await inventoryPay([
    { type: "bundle", bundleId: bundle._id, quantity: 1 },
  ]).expect(409);
});
test("zero-price bundle checkout uses fresh bundle pricing and legacy product-only simulation stays compatible", async () => {
  const a = await stocked(),
    b = await stocked(),
    bundle = await makeBundle([a, b]);
  await call("patch", "/bundles/" + bundle._id, {
    discountEnabled: true,
    discountPercentage: 100,
  }).expect(200);
  expect(
    (
      await inventoryPay([
        { type: "bundle", bundleId: bundle._id, quantity: 1 },
      ]).expect(200)
    ).body.total,
  ).toBe(0);
  const before = (await Product.findById(a._id)).stockQuantity;
  await pay([{ productId: a._id, quantity: 1 }]).expect(200);
  expect((await Product.findById(a._id)).stockQuantity).toBe(before);
});
test("unrelated product details always return an empty bundles array and admin bundle endpoints require authentication", async () => {
  const a = await stocked();
  expect(
    (await request(app).get("/api/products/" + a._id)).body.data.bundles,
  ).toEqual([]);
  await request(app)
    .post("/api/admin/bundles")
    .send(bundleBody([]))
    .expect(401);
  await request(app)
    .post("/api/admin/bundles")
    .set("Cookie", cookie)
    .send(bundleBody([]))
    .expect(403);
});
test("bundle-only media references are protected and deleting a bundle does not delete its images", async () => {
  const draft = await makeBundle([], { isActive: false });
  expect(await Product.countDocuments()).toBe(0);
  expect(await isReferenced(base.images[0])).toBe(true);
  await call("delete", "/bundles/" + draft._id).expect(200);
  expect(await isReferenced(base.images[0])).toBe(false);
  await request(app).get(base.images[0]).expect(200);
});
test("transaction-unavailable deployment fails explicitly before bundle or product membership writes", async () => {
  const a = await stocked(),
    b = await stocked();
  const command = mongoose.connection.db.command.bind(mongoose.connection.db);
  const mock = jest
    .spyOn(mongoose.connection.db, "command")
    .mockImplementation((cmd, ...args) =>
      cmd.hello ? Promise.resolve({ ok: 1 }) : command(cmd, ...args),
    );
  try {
    const failed = await call("post", "/bundles", bundleBody([a, b])).expect(
      503,
    );
    expect(failed.body.message).toContain("replica set");
    expect(await Bundle.countDocuments()).toBe(0);
    expect(await Product.countDocuments()).toBe(2);
  } finally {
    mock.mockRestore();
  }
});
