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
    replSet: { count: 1, dbName: "isolated_facet_tests" },
  });
  await connectDatabase(mongo.getUri("isolated_facet_tests"));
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
  if (mongoose.connection.name !== "isolated_facet_tests")
    throw new Error("Unsafe test database");
  await Product.deleteMany({});
});
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

const get = (path) => request(app).get(path);
const list = (query) => get("/api/products?" + new URLSearchParams(query));
const facets = (query) =>
  get("/api/products/filters?" + new URLSearchParams(query));
async function record({ color = "black", ...extra } = {}) {
  const variant = {
    name: color[0].toUpperCase() + color.slice(1),
    slug: color,
    hex:
      {
        black: "#000000",
        white: "#FFFFFF",
        navy: "#142D4E",
        burgundy: "#800020",
      }[color] || "#808080",
    images: [base.images[0]],
  };
  return create({
    name: "Linen Piece",
    description: extra.name || "A garment",
    price: 100,
    stockQuantity: 10,
    inStock: true,
    sizes: ["M"],
    colorVariants: [variant],
    defaultColor: color,
    ...extra,
  });
}
async function catalog() {
  if (!(await Category.exists({ slug: "pants" })))
    await Category.create({
      slug: "pants",
      name: "Pants",
      description: "Fixture",
    });
  if (!(await Collection.exists({ slug: "new-in" })))
    await Collection.create({
      slug: "new-in",
      name: "New In",
      description: "Fixture",
    });
  const a = await record({
    name: "A Linen",
    category: "pants",
    sizes: ["S", "M"],
    price: 160,
    discountEnabled: true,
    discountPercentage: 20,
    collections: ["essentials", "new-in"],
  });
  const b = await record({
    name: "B Linen",
    category: "pants",
    color: "white",
    sizes: ["M", "L"],
  });
  const c = await record({
    name: "C Wool",
    color: "navy",
    sizes: ["XS", "L"],
    price: 200,
    discountEnabled: true,
    discountPercentage: 50,
    stockQuantity: 0,
    inStock: false,
    collections: ["new-in"],
  });
  const d = await record({ name: "D Linen", sizes: ["XL", "M"], price: 50 });
  return { a, b, c, d };
}
test("dynamic options use main Product documents, taxonomy metadata, unique sizes and current selling prices", async () => {
  await catalog();
  const response = await facets({}).expect(200),
    data = response.body.data;
  expect(response.body.success).toBe(true);
  expect(data.total).toBe(4);
  expect(data.colors.map(({ slug, count }) => [slug, count])).toEqual([
    ["black", 2],
    ["navy", 1],
    ["white", 1],
  ]);
  expect(data.colors[0]).toMatchObject({
    name: "Black",
    hex: "#000000",
    selected: false,
  });
  expect(data.sizes.map(({ name, count }) => [name, count])).toEqual([
    ["XS", 1],
    ["S", 1],
    ["M", 3],
    ["L", 2],
    ["XL", 1],
  ]);
  expect(data.categories.find((c) => c.slug === "pants")).toMatchObject({
    name: "Pants",
    count: 2,
    _id: expect.any(String),
  });
  expect(data.collections.find((c) => c.slug === "new-in")).toMatchObject({
    name: "New In",
    count: 2,
  });
  expect(data.priceRange).toEqual({ min: 50, max: 128 });
  expect(data.availability).toEqual({ inStock: 3, outOfStock: 1 });
  expect(data.discounts).toEqual({ onSale: 2, regularPrice: 2 });
});
test("comma values are OR, types are AND, whitespace/case normalize and duplicate selections disappear", async () => {
  const { a, b, c, d } = await catalog();
  const result = await list({
    category: " PANTS, pants ",
    color: " black,WHITE,black ",
    size: " m, L ",
    collection: "essentials,new-in",
    sort: "name_asc",
  }).expect(200);
  expect(result.body.data.map((p) => p._id)).toEqual([a._id, b._id]);
  expect(
    (
      await list({
        category: "pants," + base.category,
        size: "XS,XL",
        sort: "name_asc",
      })
    ).body.data.map((p) => p._id),
  ).toEqual([c._id, d._id]);
  expect(
    (await list({ search: "linen", color: "navy,white" })).body.data.map(
      (p) => p._id,
    ),
  ).toEqual([b._id]);
});
test("current selling-price bounds, stable price sort and pagination are applied in the correct order", async () => {
  const { a, b, c, d } = await catalog();
  const result = await list({
    minPrice: "100",
    maxPrice: "130",
    sort: "price_desc",
    page: "1",
    limit: "2",
  }).expect(200);
  expect(result.body.data[0]._id).toBe(a._id);
  expect(result.body.pagination).toEqual({
    page: 1,
    limit: 2,
    total: 3,
    totalPages: 2,
    hasNextPage: true,
    hasPrevPage: false,
  });
  const second = await list({
    minPrice: "100",
    maxPrice: "130",
    sort: "price_desc",
    page: "2",
    limit: "2",
  });
  expect(second.body.pagination).toMatchObject({
    total: 3,
    hasNextPage: false,
    hasPrevPage: true,
  });
  expect(
    new Set([...result.body.data, ...second.body.data].map((p) => p._id)),
  ).toEqual(new Set([a._id, b._id, c._id]));
  const all = await list({ sort: "price_asc" });
  expect(all.body.data.map((p) => p.finalPrice)).toEqual([50, 100, 100, 128]);
  expect(all.body.data[0]._id).toBe(d._id);
  expect((await list({ page: "99" })).body).toMatchObject({
    data: [],
    pagination: {
      page: 99,
      total: 4,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: true,
    },
  });
});
test.each(["name_asc", "name_desc", "newest", "oldest"])(
  "sort %s has deterministic ObjectId ties",
  async (sort) => {
    const { a, b, c, d } = await catalog();
    const date = new Date("2025-01-01T00:00:00Z");
    for (const [i, p] of [a, b, c, d].entries())
      await Product.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(p._id) },
        {
          $set: {
            createdAt: new Date(date.getTime() + (i < 2 ? 0 : i * 1000)),
          },
        },
      );
    const response = await list({ sort }).expect(200);
    const ids = response.body.data.map((p) => p._id);
    if (sort === "name_asc") expect(ids).toEqual([a._id, b._id, c._id, d._id]);
    if (sort === "name_desc") expect(ids).toEqual([d._id, c._id, b._id, a._id]);
    if (sort === "newest")
      expect(ids).toEqual([d._id, c._id, ...[a._id, b._id].sort()]);
    if (sort === "oldest")
      expect(ids).toEqual([...[a._id, b._id].sort(), c._id, d._id]);
  },
);
test("contextual facets exclude only their own selectable dimension", async () => {
  await catalog();
  const { data } = (
    await facets({ category: "pants", color: "black", size: "M" }).expect(200)
  ).body;
  expect(data.total).toBe(1);
  expect(data.colors.map(({ slug, count }) => [slug, count])).toEqual([
    ["black", 1],
    ["white", 1],
  ]);
  expect(data.colors[0].selected).toBe(true);
  expect(data.sizes.map(({ name, count }) => [name, count])).toEqual([
    ["S", 1],
    ["M", 1],
  ]);
  expect(
    data.categories.map(({ slug, count }) => [slug, count]).sort(),
  ).toEqual(
    [
      ["pants", 1],
      [base.category, 1],
    ].sort(),
  );
  expect(data.priceRange).toEqual({ min: 128, max: 128 });
  const prices = (
    await facets({
      category: "pants",
      color: "black",
      size: "M",
      minPrice: "140",
      maxPrice: "150",
    })
  ).body.data;
  expect(prices.total).toBe(0);
  expect(prices.priceRange).toEqual({ min: 128, max: 128 });
});
test("fixed scopes cannot be removed by self-exclusion, including category and collection landing pages", async () => {
  await catalog();
  const scoped = (
    await facets({ scopeCategory: "pants", category: base.category }).expect(
      200,
    )
  ).body.data;
  expect(scoped.total).toBe(0);
  expect(scoped.categories.find((c) => c.slug === "pants").count).toBe(2);
  expect(scoped.categories.find((c) => c.slug === base.category)).toMatchObject(
    { count: 0, selected: true },
  );
  expect(scoped.colors).toEqual([]);
  const fixedCollection = (
    await facets({ scopeCollection: "new-in", collection: "essentials" })
  ).body.data;
  expect(fixedCollection.total).toBe(1);
  expect(
    fixedCollection.collections.find((c) => c.slug === "new-in").count,
  ).toBe(2);
  expect(
    (await list({ scopeCategory: "pants", color: "navy" })).body.pagination
      .total,
  ).toBe(0);
  expect(
    (await get("/api/categories/pants?category=" + base.category)).body.data
      .products,
  ).toEqual([]);
});
test("selected unavailable options remain removable at zero count with taxonomy metadata when known", async () => {
  await catalog();
  const { data } = (
    await facets({
      scopeCategory: "pants",
      color: "burgundy",
      size: "XXS",
      category: base.category,
      collection: "missing",
    })
  ).body;
  expect(data.total).toBe(0);
  expect(data.colors).toEqual([
    expect.objectContaining({
      slug: "burgundy",
      hex: null,
      count: 0,
      selected: true,
    }),
  ]);
  expect(data.sizes).toEqual([{ name: "XXS", count: 0, selected: true }]);
  expect(data.categories[0]).toMatchObject({
    slug: base.category,
    count: 0,
    selected: true,
    _id: expect.any(String),
  });
  expect(data.collections[0]).toMatchObject({
    slug: "missing",
    count: 0,
    selected: true,
    _id: null,
  });
  expect(data.priceRange).toEqual({ min: null, max: null });
});
test("availability and discounts self-exclude their own selections", async () => {
  await catalog();
  const available = (await facets({ inStock: "true", onSale: "true" })).body
    .data;
  expect(available.total).toBe(1);
  expect(available.availability).toEqual({ inStock: 1, outOfStock: 1 });
  expect(available.discounts).toEqual({ onSale: 1, regularPrice: 2 });
});
test("new colors appear automatically and archived colors disappear without modifying records", async () => {
  await catalog();
  const burgundy = await record({ color: "burgundy" });
  expect(
    (await facets({})).body.data.colors.find((c) => c.slug === "burgundy"),
  ).toMatchObject({ count: 1, hex: "#800020" });
  await call("delete", "/products/" + burgundy._id).expect(200);
  expect(
    (await facets({})).body.data.colors.some((c) => c.slug === "burgundy"),
  ).toBe(false);
  expect(
    (await facets({ color: "burgundy" })).body.data.colors.find(
      (c) => c.slug === "burgundy",
    ),
  ).toMatchObject({ count: 0, selected: true });
  expect(await Product.countDocuments()).toBe(5);
});
test("legacy color capitalization/whitespace normalize, metadata conflicts are reported deterministically without writes", async () => {
  const { a, d } = await catalog();
  await Product.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(d._id) },
    {
      $set: {
        defaultColor: " BLACK ",
        colorVariants: [
          {
            name: "Ink Black",
            slug: " Black ",
            hex: "#111111",
            images: base.images,
          },
        ],
      },
    },
  );
  const before = await Product.findById(d._id).lean();
  const { data } = (await facets({})).body;
  expect(data.colors.find((c) => c.slug === "black")).toMatchObject({
    count: 2,
    name: "Black",
    hex: "#000000",
    inconsistentMetadata: true,
  });
  expect(data.warnings).toContainEqual(
    expect.objectContaining({
      code: "COLOR_METADATA_CONFLICT",
      slug: "black",
      variants: expect.arrayContaining([
        { name: "Black", hex: "#000000" },
        { name: "Ink Black", hex: "#111111" },
      ]),
    }),
  );
  expect(
    (await list({ color: " BLACK " })).body.data.map((p) => p._id).sort(),
  ).toEqual([a._id, d._id].sort());
  expect(await Product.findById(d._id).lean()).toEqual(before);
});
test("color filtering never matches a sibling's color or a legacy alternative gallery", async () => {
  const created = await create({ stockQuantity: 10 }, 3);
  const grouped = await list({ color: "copper" }).expect(200);
  expect(grouped.body.data).toHaveLength(1);
  expect(grouped.body.data[0]._id).not.toBe(created._id);
  expect(grouped.body.data[0].defaultColor).toBe("copper");
  const { data } = (await facets({})).body;
  expect(data.colors.map((c) => c.count)).toEqual([1, 1, 1]);
});
test("sizes are extracted rather than hardcoded, deduplicated per product, and use aggregate stock consistently", async () => {
  const p = await record();
  await Product.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(p._id) },
    {
      $set: {
        sizes: [" m ", "M", "ONE   SIZE", "10", "2"],
        stockQuantity: 0,
        inStock: true,
      },
    },
  );
  const data = (await facets({})).body.data;
  expect(data.sizes.map((s) => s.name)).toEqual(["M", "2", "10", "ONE SIZE"]);
  expect(data.sizes.every((s) => s.count === 1)).toBe(true);
  expect((await list({ size: "m", inStock: "true" })).body.data).toEqual([]);
  expect(
    (await list({ size: "ONE SIZE", inStock: "false" })).body.pagination.total,
  ).toBe(1);
  expect(data.availability).toEqual({ inStock: 0, outOfStock: 1 });
});
test("facet extraction ignores pagination and sorting while validating their syntax", async () => {
  await catalog();
  const first = (await facets({})).body.data;
  expect(
    (await facets({ page: "99", limit: "1", sort: "oldest" })).body.data,
  ).toEqual(first);
  expect((await facets({ search: ".*" })).body.data).toMatchObject({
    total: 0,
    colors: [],
    sizes: [],
    priceRange: { min: null, max: null },
  });
  expect((await list({ search: "absent" })).body.pagination).toEqual({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });
});
test("Modiweek parent, day selection and fixed day scopes retain existing taxonomy conventions", async () => {
  if (!(await Collection.exists({ slug: "modiweek" })))
    await Collection.create({
      slug: "modiweek",
      name: "Modiweek",
      description: "Fixture",
      items: [
        { name: "Monday", slug: "monday", image: base.images[0] },
        { name: "Tuesday", slug: "tuesday", image: base.images[0] },
      ],
    });
  await record({ collections: ["modiweek"], modiweekDays: ["monday"] });
  await record({
    color: "white",
    collections: ["modiweek"],
    modiweekDays: ["tuesday"],
  });
  expect(
    (await list({ collection: "modiweek", day: "monday" })).body.pagination
      .total,
  ).toBe(1);
  expect(
    (
      await facets({ scopeCollection: "modiweek", day: "monday" })
    ).body.data.days.map((d) => [d.slug, d.count]),
  ).toEqual([
    ["monday", 1],
    ["tuesday", 1],
  ]);
  expect(
    (await facets({ scopeCollection: "modiweek", scopeDay: "monday" })).body
      .data.days,
  ).toEqual([
    expect.objectContaining({ name: "Monday", slug: "monday", count: 1 }),
  ]);
});
test("legacy missing discounts, disabled discounts, half-cent rounding and free products share central pricing", async () => {
  const legacy = await record({ price: 160 });
  await Product.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(legacy._id) },
    { $unset: { discountEnabled: "", discountPercentage: "" } },
  );
  await record({ price: 0.29, discountEnabled: true, discountPercentage: 50 });
  await record({ price: 100, discountEnabled: false, discountPercentage: 90 });
  await record({ price: 200, discountEnabled: true, discountPercentage: 100 });
  expect((await facets({})).body.data.priceRange).toEqual({ min: 0, max: 160 });
  expect(
    (await list({ minPrice: "0.15", maxPrice: "0.15" })).body.pagination.total,
  ).toBe(1);
  expect(
    (await list({ minPrice: "100", maxPrice: "100" })).body.pagination.total,
  ).toBe(1);
});
test.each([
  "page=0",
  "page=1.5",
  "limit=101",
  "limit=0",
  "sort=constructor",
  "sort=__proto__",
  "minPrice=1e2",
  "minPrice=-1",
  "minPrice=1.001",
  "maxPrice=Infinity",
  "minPrice=200&maxPrice=100",
  "inStock=yes",
  "onSale=1",
  "category=bad/slug",
  "collection=$ne",
  "color=black,,white",
  "size=M,",
  "scopeCategory=pants,tops",
  "unknown=1",
  "color=white&color=black",
  "search[$ne]=x",
  "category[$in]=pants",
  "size[$gt]=M",
  "color=",
])("both endpoints reject unsafe/invalid query %s", async (query) => {
  await get("/api/products?" + query).expect(400);
  await get("/api/products/filters?" + query).expect(400);
});
test("query limits reject excessive multi-values/search and literal search never evaluates regex", async () => {
  for (const query of [
    "color=" + Array(21).fill("black").join(","),
    "search=" + "x".repeat(201),
  ]) {
    await get("/api/products?" + query).expect(400);
    await get("/api/products/filters?" + query).expect(400);
  }
  await catalog();
  expect((await facets({ search: "(a+)+$" })).body.data.total).toBe(0);
});
test("duplicate legacy taxonomy references count a Product once per normalized option", async () => {
  const { a } = await catalog();
  await Product.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(a._id) },
    {
      $set: {
        category: " PANTS ",
        collections: [" Essentials ", "essentials", "new-in", "NEW-IN"],
      },
    },
  );
  expect(
    (await list({ category: "pants", collection: "essentials" })).body
      .pagination.total,
  ).toBe(2);
  const data = (await facets({ scopeCategory: "pants" })).body.data;
  expect(data.collections.find((c) => c.slug === "essentials").count).toBe(2);
  expect(data.collections.find((c) => c.slug === "new-in").count).toBe(1);
});
test("legacy products without colorVariants expose and filter only their first color", async () => {
  const p = await record();
  await Product.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(p._id) },
    {
      $unset: { colorVariants: "", defaultColor: "", productGroupId: "" },
      $set: {
        colors: ["Deep Navy", "White"],
        colorOptions: [
          { name: "Deep Navy", hex: "#142d4e" },
          { name: "White", hex: "#ffffff" },
        ],
      },
    },
  );
  const data = (await facets({})).body.data;
  expect(data.colors).toEqual([
    expect.objectContaining({
      name: "Deep Navy",
      slug: "deep-navy",
      hex: "#142D4E",
      count: 1,
    }),
  ]);
  expect((await list({ color: " Deep Navy " })).body.pagination.total).toBe(1);
  expect((await list({ color: "white" })).body.pagination.total).toBe(0);
});
