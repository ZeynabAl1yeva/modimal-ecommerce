import { beforeAll, beforeEach, afterAll, test, expect } from "@jest/globals";
import mongoose from "mongoose";
import request from "supertest";
import jwt from "jsonwebtoken";
import { readFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";
import {
  migrateProductIdentityIndexes,
  inspectProductIdentityIndexes,
  legacyIdIndexName,
} from "../src/services/productIdentityIndexes.js";
import Product from "../src/models/Product.js";
import Category from "../src/models/Category.js";
import Collection from "../src/models/Collection.js";
import User from "../src/models/User.js";
const legacy = JSON.parse(
  readFileSync("tests/fixtures/products.json", "utf8"),
)[0];
const payload = (slug) => {
  const { id, ...data } = legacy;
  return { ...data, slug, collections: ["essentials"], isBestSeller: false };
};
process.env.JWT_SECRET =
  "isolated-identifier-regression-secret-over-thirty-two-characters";
process.env.TMP = resolve(".cache/tmp");
process.env.TEMP = process.env.TMP;
mkdirSync(process.env.TMP, { recursive: true });
let mongo, app, cookie, token;
const csrf = "b".repeat(64);
const call = (method, path, body) => {
  const r = request(app)
    [method]("/api/admin" + path)
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrf);
  return body === undefined ? r : r.send(body);
};
const create = async (slug = "modern-product", extra = {}) =>
  (await call("post", "/products", { ...payload(slug), ...extra }).expect(201))
    .body.data;
const pay = (items) =>
  request(app)
    .post("/api/payment/checkout")
    .auth(token, { type: "bearer" })
    .send({ items, paymentMethod: "demo" });
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { downloadDir: resolve(".cache/mongodb") },
    instance: { dbName: "isolated_identifier_tests" },
  });
  await connectDatabase(mongo.getUri("isolated_identifier_tests"));
  await Promise.all([
    Product.init(),
    Category.init(),
    Collection.init(),
    User.init(),
  ]);
  await Category.create({
    name: "Tops",
    slug: legacy.category,
    description: "Private test",
  });
  await Collection.create({
    name: "Essentials",
    slug: "essentials",
    description: "Private test",
  });
  const user = await User.create({
    name: "Identifier Test Admin",
    email: "identifiers@example.com",
    passwordHash: "not-a-login-credential",
    role: "admin",
  });
  cookie =
    "modimal_admin=" +
    jwt.sign({ version: 0, csrf }, process.env.JWT_SECRET, {
      subject: String(user._id),
      issuer: "modimal-api",
      audience: "modimal-admin",
      expiresIn: "1h",
    });
  token = jwt.sign({}, process.env.JWT_SECRET, {
    subject: String(user._id),
    issuer: "modimal-api",
    audience: "modimal-students",
    expiresIn: "1h",
  });
  app = createApp();
});
beforeEach(async () => {
  if (mongoose.connection.name !== "isolated_identifier_tests")
    throw new Error("Unsafe test database");
  await Product.deleteMany({});
});
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
test("new products use MongoDB _id and multiple records can omit the custom ID", async () => {
  const a = await create("first"),
    b = await create("second");
  expect(a._id).toMatch(/^[a-f0-9]{24}$/);
  expect(b._id).not.toBe(a._id);
  expect(a.id).toBeUndefined();
  expect(b.id).toBeUndefined();
  const raw = await Product.findById(a._id).lean();
  expect(raw.id).toBeUndefined();
  expect(String(raw._id)).toBe(a._id);
});
test("public and admin detail APIs resolve MongoDB ObjectId including uppercase hex", async () => {
  const p = await create();
  for (const id of [p._id, p._id.toUpperCase()]) {
    let r = await request(app)
      .get("/api/products/" + id)
      .expect(200);
    expect(r.body.data._id).toBe(p._id);
    r = await call("get", "/products/" + id).expect(200);
    expect(r.body.data._id).toBe(p._id);
  }
  const list = await request(app).get("/api/products").expect(200);
  expect(list.body.data[0]._id).toBe(p._id);
  expect(list.body.data[0].id).toBeUndefined();
});
test("legacy MOD aliases remain available without changing stored identity", async () => {
  const p = await create("legacy-product", { id: "MOD-999" });
  for (const path of ["/api/products/" + p._id, "/api/products/MOD-999"]) {
    const r = await request(app).get(path).expect(200);
    expect(r.body.data._id).toBe(p._id);
    expect(r.body.data.id).toBe("MOD-999");
  }
  await call("patch", "/products/MOD-999", {
    name: "Edited legacy product",
  }).expect(200);
  const raw = await Product.findById(p._id).lean();
  expect(raw.id).toBe("MOD-999");
  expect(String(raw._id)).toBe(p._id);
});
test("SEO slug lookup works explicitly and through the existing public detail route", async () => {
  const p = await create("versatile-wrap-blouse");
  for (const path of [
    "/api/products/slug/" + p.slug,
    "/api/products/" + p.slug,
  ]) {
    const r = await request(app).get(path).expect(200);
    expect(r.body.data._id).toBe(p._id);
  }
});
test("ObjectId takes priority over an ambiguous slug; explicit slug lookup remains unambiguous", async () => {
  const primary = await create("original"),
    seo = await create(primary._id);
  const byId = await request(app)
    .get("/api/products/" + primary._id)
    .expect(200);
  expect(byId.body.data._id).toBe(primary._id);
  const bySlug = await request(app)
    .get("/api/products/slug/" + primary._id)
    .expect(200);
  expect(bySlug.body.data._id).toBe(seo._id);
});
test.each([
  "000000000000000000000000",
  "undefined",
  "null",
  "not a valid identifier",
  "$ne",
  "MOD-987",
])(
  "unknown or malformed identifier returns 404, never a cast 500: %s",
  async (id) => {
    await request(app)
      .get("/api/products/" + encodeURIComponent(id))
      .expect(404);
    await call("get", "/products/" + encodeURIComponent(id)).expect(404);
  },
);
test("edit, duplicate and delete use _id and cannot overwrite MongoDB identity", async () => {
  const p = await create();
  let r = await call("patch", "/products/" + p._id, {
    subtitle: "Updated",
  }).expect(200);
  expect(r.body.data._id).toBe(p._id);
  expect(r.body.data.subtitle).toBe("Updated");
  await call("patch", "/products/" + p._id, {
    _id: String(new mongoose.Types.ObjectId()),
  }).expect(400);
  r = await call("post", "/products/" + p._id + "/duplicate", {}).expect(201);
  expect(r.body.data._id).not.toBe(p._id);
  expect(r.body.data.id).toBeUndefined();
  expect(r.body.data.images).toEqual(p.images);
  await call("delete", "/products/" + r.body.data._id).expect(200);
  await request(app)
    .get("/api/products/" + p._id)
    .expect(200);
});
test("new products with no legacy ID work in simulated checkout", async () => {
  const p = await create();
  const r = await pay([{ productId: p._id, quantity: 2 }]).expect(200);
  expect(r.body.total).toBe(legacy.price * 2);
  expect((await Product.findById(p._id)).stockQuantity).toBe(
    legacy.stockQuantity,
  );
});
test("checkout aggregates _id and legacy aliases for the same product before stock and quantity checks", async () => {
  const p = await create("legacy-checkout", { id: "MOD-777" });
  let r = await pay([
    { productId: p._id, quantity: 1 },
    { productId: "MOD-777", quantity: 1 },
  ]).expect(200);
  expect(r.body.total).toBe(legacy.price * 2);
  await pay([
    { productId: p._id, quantity: 6 },
    { productId: "MOD-777", quantity: 6 },
  ]).expect(409);
  await pay([
    { productId: p._id, quantity: 60 },
    { productId: "MOD-777", quantity: 60 },
  ]).expect(400);
});
test("pagination uses _id as a stable tie-breaker for products without custom IDs", async () => {
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push((await create("tie-" + i))._id);
  await Product.collection.updateMany(
    {},
    { $set: { createdAt: new Date("2020-01-01T00:00:00.000Z") } },
  );
  const pages = [];
  for (let page = 1; page <= 3; page++) {
    const r = await request(app)
      .get("/api/products")
      .query({ sort: "newest", page, limit: 1 })
      .expect(200);
    pages.push(r.body.data[0]._id);
  }
  expect(pages).toEqual([...ids].sort());
});
test("legacy identifiers stay uniquely constrained without requiring them on new products", async () => {
  await create("old-a", { id: "MOD-555" });
  await call("post", "/products", {
    ...payload("old-b"),
    id: "MOD-555",
  }).expect(409);
  await create("new-a");
  await create("new-b");
});
test("legacy index migration is dry-run by default and never changes product records or _ids", async () => {
  await Product.collection.dropIndex(legacyIdIndexName);
  await Product.collection.createIndex(
    { id: 1 },
    { name: "id_1", unique: true },
  );
  const a = await create("old-index-a", { id: "MOD-601" }),
    b = await create("old-index-b", { id: "MOD-602" });
  const before = await Product.find().sort({ _id: 1 }).lean();
  const blocked = await call("post", "/products", payload("blocked")).expect(
    409,
  );
  expect(blocked.body.code).toBe("LEGACY_ID_INDEX_MIGRATION_REQUIRED");
  expect(await Product.countDocuments()).toBe(2);
  const indexes = await inspectProductIdentityIndexes(Product.collection);
  const dry = await migrateProductIdentityIndexes(Product.collection);
  expect(dry.apply).toBe(false);
  expect(dry.blockingIndexes).toEqual(["id_1"]);
  expect(await inspectProductIdentityIndexes(Product.collection)).toEqual(
    indexes,
  );
  expect(await Product.find().sort({ _id: 1 }).lean()).toEqual(before);
  const result = await migrateProductIdentityIndexes(Product.collection, {
    apply: true,
  });
  expect(result.recordsModified).toBe(0);
  expect(await Product.find().sort({ _id: 1 }).lean()).toEqual(before);
  expect([String(before[0]._id), String(before[1]._id)].sort()).toEqual(
    [a._id, b._id].sort(),
  );
  await create("after-a");
  await create("after-b");
  expect(await Product.countDocuments()).toBe(4);
  await migrateProductIdentityIndexes(Product.collection, { apply: true });
  expect(await Product.countDocuments()).toBe(4);
});
