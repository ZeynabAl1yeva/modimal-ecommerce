import { beforeAll, beforeEach, afterAll, test, expect } from "@jest/globals";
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
    replSet: { count: 1, dbName: "isolated_discount_tests" },
  });
  await connectDatabase(mongo.getUri("isolated_discount_tests"));
  await Promise.all([
    Product.init(),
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
  if (mongoose.connection.name !== "isolated_discount_tests")
    throw new Error("Unsafe test database");
  await Product.deleteMany({});
});
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

test.each([
  [160, 20, 128, 32],
  [19.99, 15, 16.99, 3],
  [0.29, 50, 0.15, 0.14],
  [0.03, 50, 0.02, 0.01],
  [0.05, 10, 0.05, 0],
  [100, 20.005, 80, 20],
  [160, 100, 0, 160],
])(
  "central pricing rounds final unit price half-up: %s at %s%%",
  (price, discountPercentage, expected, saved) => {
    expect(
      calculatePricing({ price, discountEnabled: true, discountPercentage }),
    ).toMatchObject({
      discountedPrice: expected,
      finalPrice: expected,
      discountAmount: saved,
    });
  },
);
test.each([NaN, Infinity, -Infinity, -1, 100.01, "20", null])(
  "central pricing rejects invalid percentage %s",
  (discountPercentage) => {
    expect(() =>
      calculatePricing({
        price: 160,
        discountEnabled: true,
        discountPercentage,
      }),
    ).toThrow();
  },
);
test("disabled discounts never change the selling price and cents avoid binary artifacts", () => {
  expect(
    calculatePricing({
      price: 160,
      discountEnabled: false,
      discountPercentage: 75,
    }),
  ).toEqual({
    discountEnabled: false,
    discountPercentage: 75,
    discountedPrice: null,
    finalPrice: 160,
    discountAmount: 0,
  });
  expect(moneyCents(0.29)).toBe(29);
  expect(() => moneyCents(1.005)).toThrow();
});
test("creation without discounts and active discounts return consistent non-persisted calculated fields", async () => {
  const normal = await create();
  expect(normal).toMatchObject({
    price: 160,
    discountEnabled: false,
    discountPercentage: 0,
    discountedPrice: null,
    finalPrice: 160,
    discountAmount: 0,
  });
  const sale = await create({ discountEnabled: true, discountPercentage: 20 });
  expect(sale).toMatchObject({
    price: 160,
    discountEnabled: true,
    discountPercentage: 20,
    discountedPrice: 128,
    finalPrice: 128,
    discountAmount: 32,
  });
  const stored = await Product.findById(sale._id).lean();
  for (const field of ["discountedPrice", "finalPrice", "discountAmount"])
    expect(stored[field]).toBeUndefined();
  for (const path of [
    "/api/products",
    "/api/products/" + sale._id,
    "/api/categories/" + base.category,
    "/api/collections/essentials",
  ]) {
    const r = await request(app).get(path).expect(200);
    const records = Array.isArray(r.body.data)
      ? r.body.data
      : r.body.data.products || [r.body.data];
    expect(records.find((p) => p._id === sale._id)).toMatchObject({
      finalPrice: 128,
      discountAmount: 32,
    });
  }
});
test.each([-1, 101, null, "20", true])(
  "API rejects invalid discount percentage %s",
  async (discountPercentage) => {
    await call(
      "post",
      "/products",
      payload({ discountEnabled: true, discountPercentage }),
    ).expect(400);
    expect(await Product.countDocuments()).toBe(0);
  },
);
test("zero enabled percentage, wrong booleans and invalid original monetary values are rejected", async () => {
  for (const extra of [
    { discountEnabled: true, discountPercentage: 0 },
    { discountEnabled: "true", discountPercentage: 20 },
    { price: -1 },
    { price: 1.001 },
    { price: null },
  ])
    await call("post", "/products", payload(extra)).expect(400);
  const invalid = new Product({
    ...base,
    discountEnabled: true,
    discountPercentage: 0,
  });
  await expect(invalid.validate()).rejects.toThrow();
});
test.each(["discountedPrice", "finalPrice", "discountAmount", "originalPrice"])(
  "client cannot override calculated field %s",
  async (field) => {
    await call("post", "/products", payload({ [field]: 1 })).expect(400);
    const p = await create({ discountEnabled: true, discountPercentage: 20 });
    await call("patch", "/products/" + p._id, { [field]: 1 }).expect(400);
    expect(
      (
        await request(app)
          .get("/api/products/" + p._id)
          .expect(200)
      ).body.data.finalPrice,
    ).toBe(128);
  },
);
test("price and percentage updates recalculate, and disabling restores the original selling price", async () => {
  const p = await create({ discountEnabled: true, discountPercentage: 20 });
  let r = await call("patch", "/products/" + p._id, { price: 200 }).expect(200);
  expect(r.body.data).toMatchObject({
    price: 200,
    finalPrice: 160,
    discountAmount: 40,
  });
  r = await call("patch", "/products/" + p._id, {
    discountPercentage: 10,
  }).expect(200);
  expect(r.body.data.finalPrice).toBe(180);
  await call("patch", "/products/" + p._id, { discountPercentage: 0 }).expect(
    400,
  );
  r = await call("patch", "/products/" + p._id, {
    discountEnabled: false,
  }).expect(200);
  expect(r.body.data).toMatchObject({
    price: 200,
    discountedPrice: null,
    finalPrice: 200,
    discountAmount: 0,
  });
});
test("missing legacy discount fields remain disabled without writes, ignoring stale stored calculated values", async () => {
  const legacy = {
    ...base,
    _id: new mongoose.Types.ObjectId(),
    slug: "legacy-no-discount",
    price: 160,
    finalPrice: 1,
    discountedPrice: 1,
    discountAmount: 159,
  };
  await Product.collection.insertOne(legacy);
  const before = await Product.collection.findOne({ _id: legacy._id });
  const r = await request(app)
    .get("/api/products/" + legacy._id)
    .expect(200);
  expect(r.body.data).toMatchObject({
    price: 160,
    discountEnabled: false,
    discountPercentage: 0,
    discountedPrice: null,
    finalPrice: 160,
    discountAmount: 0,
  });
  expect(await Product.collection.findOne({ _id: legacy._id })).toEqual(before);
  const filter = await request(app)
    .get("/api/products?minPrice=150&onSale=false")
    .expect(200);
  expect(filter.body.data).toHaveLength(1);
});
test("multi-color creation copies configuration once and later edits preserve independent sibling pricing", async () => {
  const p = await create({ discountEnabled: true, discountPercentage: 20 }, 3);
  const navy = p.colorVariants.find((v) => v.slug === "navy"),
    copper = p.colorVariants.find((v) => v.slug === "copper"),
    black = p.colorVariants.find((v) => v.slug === "black");
  expect(
    p.colorVariants.every(
      (v) =>
        v.price === 160 && v.finalPrice === 128 && v.discountPercentage === 20,
    ),
  ).toBe(true);
  const before = await Product.findById(navy.productId).lean();
  await call("patch", "/products/" + copper.productId, {
    discountPercentage: 10,
  }).expect(200);
  await call("patch", "/products/" + black.productId, {
    discountEnabled: false,
  }).expect(200);
  expect(await Product.findById(navy.productId).lean()).toEqual(before);
  const r = await request(app)
    .get("/api/products/" + navy.productId)
    .expect(200);
  expect(
    r.body.data.colorVariants.find((v) => v.slug === "navy").finalPrice,
  ).toBe(128);
  expect(
    r.body.data.colorVariants.find((v) => v.slug === "copper").finalPrice,
  ).toBe(144);
  expect(
    r.body.data.colorVariants.find((v) => v.slug === "black").finalPrice,
  ).toBe(160);
  const own = r.body.data.colorVariants.find((v) => v.slug === "navy");
  const safe = await call("patch", "/products/" + navy.productId, {
    colorVariants: [{ ...own, finalPrice: 1, discountPercentage: 99 }],
  }).expect(200);
  expect(safe.body.data.finalPrice).toBe(128); // Per-color descriptors are read-only pricing metadata.
});
test("duplicate and explicit added colors copy configuration but remain independent", async () => {
  const p = await create({ discountEnabled: true, discountPercentage: 20 });
  const before = await Product.findById(p._id).lean();
  const copy = (
    await call("post", "/products/" + p._id + "/duplicate", {}).expect(201)
  ).body.data;
  expect(copy).toMatchObject({
    price: 160,
    discountEnabled: true,
    discountPercentage: 20,
    finalPrice: 128,
  });
  await call("patch", "/products/" + copy._id, {
    discountPercentage: 50,
  }).expect(200);
  const added = (
    await call("post", "/products/" + p._id + "/colors", {
      ...colors[1],
    }).expect(201)
  ).body.data;
  expect(added.finalPrice).toBe(128);
  expect(await Product.findById(p._id).lean()).toEqual(before);
});
test("sale filtering, combined filters, final-price sorting and pagination use calculated cents before paging", async () => {
  const a = await create({
    price: 200,
    discountEnabled: true,
    discountPercentage: 50,
  });
  const b = await create({ price: 120 });
  const c = await create({
    price: 150,
    discountEnabled: true,
    discountPercentage: 50,
  });
  const d = await create({
    price: 100,
    discountEnabled: false,
    discountPercentage: 80,
  });
  await Product.collection.insertOne({
    ...base,
    _id: new mongoose.Types.ObjectId(),
    slug: "legacy-90",
    price: 90,
    collections: ["essentials"],
  });
  const sale = await request(app)
    .get("/api/products")
    .query({
      onSale: "true",
      category: base.category,
      collection: "essentials",
      search: "Discount",
      inStock: "true",
      sort: "price_asc",
    })
    .expect(200);
  expect(sale.body.data.map((p) => p._id)).toEqual([c._id, a._id]);
  const off = await request(app).get("/api/products?onSale=false").expect(200);
  expect(off.body.pagination.total).toBe(3);
  const page = await call(
    "get",
    "/products?sort=price_asc&limit=2&page=2",
  ).expect(200);
  expect(page.body.pagination.total).toBe(5);
  expect(page.body.data.map((p) => p._id)).toEqual([a._id, d._id]);
  const range = await request(app)
    .get("/api/products?minPrice=80&maxPrice=110&sort=price_desc")
    .expect(200);
  expect(range.body.data.map((p) => p.finalPrice)).toEqual([100, 100, 90]);
  const nested = await request(app)
    .get("/api/categories/" + base.category + "?onSale=true&maxPrice=100")
    .expect(200);
  expect(nested.body.data.products).toHaveLength(2);
  await request(app).get("/api/products?onSale=yes").expect(400);
});
test("database Decimal128 calculation agrees with centralized pricing at half-cent and fractional percentage boundaries", async () => {
  const cases = [
    [0.29, 50],
    [0.03, 50],
    [0.05, 10],
    [100, 20.005],
    [100, 20.005000000000003],
    [99.99, 12.3456789012345],
    [0.03, 66.66666666666667],
    [100000, 0.0000001],
    [160, 100],
  ];
  for (const [price, discountPercentage] of cases)
    await create({ price, discountEnabled: true, discountPercentage });
  const rows = await Product.aggregate(pricingAggregationStages());
  for (const p of rows)
    expect(Number(p._sellingPriceCents.toString()) / 100).toBe(
      calculatePricing(p).finalPrice,
    );
});
test("checkout uses fresh final unit prices, rejects client totals and supports a 100% free product", async () => {
  const p = await create({
    discountEnabled: true,
    discountPercentage: 20,
    stockQuantity: 10,
    inStock: true,
  });
  expect(
    (await pay([{ productId: p._id, quantity: 2 }]).expect(200)).body.total,
  ).toBe(256);
  await call("patch", "/products/" + p._id, {
    price: 200,
    discountPercentage: 25,
  }).expect(200);
  expect(
    (await pay([{ productId: p._id, quantity: 2 }]).expect(200)).body.total,
  ).toBe(300);
  await pay([{ productId: p._id, quantity: 1, price: 1 }]).expect(400);
  await pay([{ productId: p._id, quantity: 1 }], { total: 1 }).expect(400);
  await call("patch", "/products/" + p._id, { discountPercentage: 100 }).expect(
    200,
  );
  const before = await Product.findById(p._id).lean();
  const free = await pay([{ productId: p._id, quantity: 5 }]).expect(200);
  expect(free.body.total).toBe(0);
  expect(free.body.status).toBe("success");
  expect(await Product.findById(p._id).lean()).toEqual(before);
  const rounded = await create({
    price: 0.03,
    discountEnabled: true,
    discountPercentage: 50,
    stockQuantity: 10,
    inStock: true,
  });
  expect(
    (await pay([{ productId: rounded._id, quantity: 3 }]).expect(200)).body
      .total,
  ).toBe(0.06);
});
