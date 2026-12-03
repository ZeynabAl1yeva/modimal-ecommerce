import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { beforeAll, afterAll, test, expect, describe } from "@jest/globals";
import mongoose from "mongoose";
import request from "supertest";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { MongoMemoryServer } from "mongodb-memory-server";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createApp } from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";
import { validateEnvironment } from "../src/config/environment.js";
import Product from "../src/models/Product.js";
import Category from "../src/models/Category.js";
import Collection from "../src/models/Collection.js";
import User from "../src/models/User.js";
import { seedData, readSeedData, validateSeedData } from "../scripts/seed.js";
let mongo, app, token, seed;
process.env.JWT_SECRET = "isolated-test-only-secret-which-is-at-least-32-chars";
process.env.CLIENT_URL = "http://localhost:5500";
process.env.JWT_EXPIRES_IN = "7d";
process.env.TEST_SEED_DIR = resolve("tests/fixtures");
const cache = resolve(".cache/mongodb"),
  temp = resolve(".cache/tmp");
mkdirSync(cache, { recursive: true });
mkdirSync(temp, { recursive: true });
process.env.TMP = temp;
process.env.TEMP = temp;
process.env.MONGOMS_DOWNLOAD_DIR = cache;
process.env.MONGOMS_PREFER_GLOBAL_PATH = "false";
beforeAll(async () => {
  // Never use MONGO_URI: all test writes target a private disposable MongoDB process.
  mongo = await MongoMemoryServer.create({
    binary: { downloadDir: cache },
    instance: { dbName: "modimal_integration_test" },
  });
  await connectDatabase(mongo.getUri());
  await Promise.all([
    Product.init(),
    Category.init(),
    Collection.init(),
    User.init(),
  ]);
  seed = await readSeedData();
  await seedData(seed);
  const user = await User.create({
    name: "Test Student",
    email: "student@example.com",
    passwordHash: await bcrypt.hash("SecurePassword123", 4),
  });
  token = jwt.sign({}, process.env.JWT_SECRET, {
    subject: String(user._id),
    issuer: "modimal-api",
    audience: "modimal-students",
    expiresIn: "1h",
  });
  app = createApp();
});
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
const get = (url) => request(app).get(url);
const pay = (body) =>
  request(app)
    .post("/api/payment/checkout")
    .auth(token, { type: "bearer" })
    .send(body);
const cart = (id = "MOD-001", quantity = 2) => ({
  items: [{ productId: id, quantity }],
  paymentMethod: "demo",
});
describe("catalog", () => {
  test("default product listing and pagination", async () => {
    const r = await get("/api/products").expect(200);
    expect(r.body.data).toHaveLength(12);
    expect(r.body.pagination).toEqual({
      page: 1,
      limit: 12,
      total: 16,
      totalPages: 2,
      hasNextPage: true,
      hasPrevPage: false,
    });
  });
  test("custom ID returns complete embedded details", async () => {
    const r = await get("/api/products/MOD-001").expect(200);
    const { material, ...expected } = seed.products[0];
    expect(r.body.data).toMatchObject(expected);
    expect(r.body.data.material).toBeUndefined();
  });
  test("every demo image is usable", async () => {
    for (const p of seed.products)
      for (const image of p.images)
        await get(image)
          .expect(200)
          .expect("Content-Type", /image\/svg\+xml/);
  });
  test("unknown ID returns 404", async () => {
    await get("/api/products/MOD-999").expect(404);
  });
  test.each([
    ["category=TOPS", 4],
    ["collection=summer-edit", 8],
    ["color=WHITE", 4],
    ["size=m", 16],
    ["minPrice=100", 6],
    ["maxPrice=40", 1],
    ["inStock=false", 1],
    ["search=wrap", 2],
  ])("filter %s", async (q, n) => {
    const r = await get("/api/products?" + q).expect(200);
    expect(r.body.pagination.total).toBe(n);
  });
  test("combined filters", async () => {
    const r = await get(
      "/api/products?category=tops&collection=best-sellers&color=white&size=M&minPrice=60&maxPrice=70&sort=price_asc&page=1&limit=5&inStock=true&search=wrap",
    ).expect(200);
    expect(r.body.data.map((p) => p.id)).toEqual(["MOD-001"]);
  });
  test.each(["price_asc", "price_desc", "name_asc", "name_desc", "newest"])(
    "sort %s",
    async (sort) => {
      const r = await get("/api/products?limit=100&sort=" + sort).expect(200);
      const d = r.body.data;
      for (let i = 1; i < d.length; i++) {
        if (sort.startsWith("price"))
          expect(
            (d[i].price - d[i - 1].price) * (sort.endsWith("asc") ? 1 : -1),
          ).toBeGreaterThanOrEqual(0);
        if (sort.startsWith("name"))
          expect(
            Math.sign(
              d[i].name.localeCompare(d[i - 1].name, "en", {
                sensitivity: "base",
              }),
            ) * (sort.endsWith("asc") ? 1 : -1),
          ).toBeGreaterThanOrEqual(0);
        if (sort === "newest")
          expect(Date.parse(d[i - 1].createdAt)).toBeGreaterThanOrEqual(
            Date.parse(d[i].createdAt),
          );
      }
    },
  );
  test("pagination does not overlap and supports empty pages", async () => {
    const a = await get("/api/products?page=1&limit=3&sort=price_asc"),
      b = await get("/api/products?page=2&limit=3&sort=price_asc");
    expect(
      a.body.data.some((p) => b.body.data.some((q) => p.id === q.id)),
    ).toBe(false);
    const r = await get("/api/products?page=100").expect(200);
    expect(r.body.data).toEqual([]);
  });
  test("empty results have zero total pages", async () => {
    const r = await get("/api/products?search=absentgarment").expect(200);
    expect(r.body.pagination.totalPages).toBe(0);
  });
  test("regex input is searched literally", async () => {
    const r = await get(
      "/api/products?search=" + encodeURIComponent(".*"),
    ).expect(200);
    expect(r.body.data).toEqual([]);
  });
  test.each([
    "page=0",
    "page=1.5",
    "page=99999999999999999999",
    "limit=101",
    "limit=-1",
    "inStock=yes",
    "minPrice=-1",
    "minPrice=1e3",
    "minPrice=1.001",
    "minPrice=100&maxPrice=10",
    "sort=__proto__",
    "sort=constructor",
    "unknown=1",
    "color=",
    "color=white&color=black",
    "price[$gt]=1",
    "search[$ne]=x",
  ])("invalid query %s", async (q) => {
    await get("/api/products?" + q).expect(400);
  });
  test.each([
    ["categories", "category", "tops", 4],
    ["collections", "collection", "summer-edit", 8],
  ])("%s endpoints and pagination", async (plural, singular, slug, n) => {
    const all = await get("/api/" + plural).expect(200);
    expect(all.body.data.length).toBeGreaterThan(0);
    const r = await get("/api/" + plural + "/" + slug + "?limit=100").expect(
      200,
    );
    expect(r.body.data[singular].slug).toBe(slug);
    expect(r.body.data.products).toHaveLength(n);
    const f = await get(
      "/api/" + plural + "/" + slug + "?color=white&sort=price_desc&limit=1",
    ).expect(200);
    expect(f.body.data.products.length).toBeLessThanOrEqual(1);
    await get("/api/" + plural + "/missing").expect(404);
    await get("/api/" + plural + "/" + slug + "?limit=101").expect(400);
  });
  test("category cannot escape scope", async () => {
    const r = await get("/api/categories/tops?category=dresses").expect(200);
    expect(r.body.data.products).toEqual([]);
  });
});
describe("authentication", () => {
  test("registers normalized email with hash and safe response", async () => {
    const r = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Jane Doe",
        email: " JANE@Example.com ",
        password: "SecurePassword123",
      })
      .expect(201);
    expect(r.body.data.user.email).toBe("jane@example.com");
    expect(r.body.data.user.passwordHash).toBeUndefined();
    const u = await User.findOne({ email: "jane@example.com" }).select(
      "+passwordHash",
    );
    expect(await bcrypt.compare("SecurePassword123", u.passwordHash)).toBe(
      true,
    );
    await get("/api/auth/me")
      .auth(r.body.data.token, { type: "bearer" })
      .expect(200);
  });
  test("duplicate normalized email returns 409", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({
        name: "Duplicate",
        email: "STUDENT@example.com",
        password: "SecurePassword123",
      })
      .expect(409);
  });
  test("login normalizes email and returns safe user", async () => {
    const r = await request(app)
      .post("/api/auth/login")
      .send({ email: " STUDENT@example.com ", password: "SecurePassword123" })
      .expect(200);
    expect(r.body.data.token).toBeTruthy();
    expect(JSON.stringify(r.body)).not.toContain("passwordHash");
  });
  test.each(["student@example.com", "unknown@example.com"])(
    "invalid credentials %s",
    async (email) => {
      await request(app)
        .post("/api/auth/login")
        .send({ email, password: "wrongpassword" })
        .expect(401);
    },
  );
  test.each([
    { name: "J", email: "j@example.com", password: "SecurePassword123" },
    { name: "Jane", email: "bad", password: "SecurePassword123" },
    { name: "Jane", email: "j@example.com", password: "short" },
    { name: "Jane", email: { $ne: null }, password: "SecurePassword123" },
    { name: "Jane", email: "j@example.com", password: "a".repeat(73) },
  ])("invalid registration %#", async (body) => {
    await request(app).post("/api/auth/register").send(body).expect(400);
  });
  test("requires valid JWT on both protected routes", async () => {
    await get("/api/auth/me").expect(401);
    await get("/api/auth/me").auth("garbage", { type: "bearer" }).expect(401);
    await request(app).post("/api/payment/checkout").send(cart()).expect(401);
  });
  test.each([
    "expired",
    "wrong-secret",
    "wrong-audience",
    "wrong-issuer",
    "unknown-user",
  ])("rejects %s token", async (kind) => {
    const u = await User.findOne({ email: "student@example.com" });
    const bad = jwt.sign(
      {},
      kind === "wrong-secret" ? "other-secret" : process.env.JWT_SECRET,
      {
        subject:
          kind === "unknown-user"
            ? String(new mongoose.Types.ObjectId())
            : String(u._id),
        issuer: kind === "wrong-issuer" ? "other" : "modimal-api",
        audience: kind === "wrong-audience" ? "other" : "modimal-students",
        expiresIn: kind === "expired" ? -1 : 3600,
      },
    );
    await get("/api/auth/me").auth(bad, { type: "bearer" }).expect(401);
  });
  test("current user is safe", async () => {
    const r = await get("/api/auth/me")
      .auth(token, { type: "bearer" })
      .expect(200);
    expect(r.body.data.email).toBe("student@example.com");
    expect(JSON.stringify(r.body)).not.toContain("passwordHash");
  });
});
describe("checkout simulation", () => {
  test("server total and unique IDs without writes or stock changes", async () => {
    const before = await Product.findOne({ id: "MOD-001" }).lean();
    const a = await pay(cart()).expect(200),
      b = await pay(cart()).expect(200);
    expect(a.body.total).toBe(130);
    expect(a.body.paymentId).not.toBe(b.body.paymentId);
    expect((await Product.findOne({ id: "MOD-001" })).stockQuantity).toBe(
      before.stockQuantity,
    );
    expect(
      (await mongoose.connection.db.listCollections().toArray())
        .map((c) => c.name)
        .sort(),
    ).toEqual([
      "adminsessions",
      "categories",
      "collections",
      "products",
      "users",
    ]);
  });
  test("duplicate lines aggregate before stock validation", async () => {
    await pay({
      items: [
        { productId: "MOD-001", quantity: 6 },
        { productId: "MOD-001", quantity: 6 },
      ],
      paymentMethod: "demo",
    }).expect(409);
    const r = await pay({
      items: [
        { productId: "MOD-001", quantity: 1 },
        { productId: "MOD-001", quantity: 1 },
      ],
      paymentMethod: "demo",
    }).expect(200);
    expect(r.body.total).toBe(130);
  });
  test("rounds fractional dollar totals using integer cents", async () => {
    await Product.updateOne({ id: "MOD-001" }, { $set: { price: 19.99 } });
    try {
      const r = await pay(cart("MOD-001", 3)).expect(200);
      expect(r.body.total).toBe(59.97);
    } finally {
      await Product.updateOne({ id: "MOD-001" }, { $set: { price: 65 } });
    }
  });
  test("missing product 404", async () => {
    await pay(cart("MOD-999")).expect(404);
  });
  test("out of stock and insufficient stock 409", async () => {
    await pay(cart("MOD-016")).expect(409);
    await pay(cart("MOD-001", 11)).expect(409);
  });
  test.each([
    {},
    { items: [], paymentMethod: "demo" },
    { items: [{ productId: "MOD-001", quantity: 0 }], paymentMethod: "demo" },
    { items: [{ productId: "MOD-001", quantity: 1.5 }], paymentMethod: "demo" },
    { items: [{ productId: "MOD-001", quantity: "2" }], paymentMethod: "demo" },
    {
      items: [{ productId: { $ne: null }, quantity: 1 }],
      paymentMethod: "demo",
    },
    {
      items: [{ productId: "MOD-001", quantity: 1, price: 1 }],
      paymentMethod: "demo",
    },
    { items: [{ productId: "MOD-001", quantity: 1 }], paymentMethod: "visa" },
    {
      items: [{ productId: "MOD-001", quantity: 1 }],
      paymentMethod: "demo",
      cardNumber: "do-not-submit",
    },
    { items: [{ productId: "MOD-001", quantity: 101 }], paymentMethod: "demo" },
  ])("invalid checkout %#", async (body) => {
    await pay(body).expect(400);
  });
});
describe("seed safety", () => {
  test("actual seed CLI reruns successfully on isolated MongoDB", async () => {
    const run = promisify(execFile);
    for (let i = 0; i < 2; i++) {
      const { stdout } = await run(process.execPath, ["scripts/seed.js"], {
        cwd: resolve("."),
        env: { ...process.env, MONGO_URI: mongo.getUri() },
      });
      expect(stdout).toContain("Seed completed:");
      expect(stdout).toContain("unchanged");
    }
    expect(await Product.countDocuments()).toBe(16);
    expect(
      await Product.countDocuments({
        material: mongoose.trusted({ $exists: true }),
      }),
    ).toBe(0);
  });

  test("idempotent upserts preserve users, unrelated records, IDs and timestamps", async () => {
    await Product.create({
      ...seed.products[0],
      id: "MOD-900",
      slug: "unrelated-product",
    });
    const before = await Product.findOne({ id: "MOD-001" }).lean(),
      users = await User.countDocuments();
    const a = await seedData(seed),
      b = await seedData(seed);
    expect(a.products.unchanged).toBe(16);
    expect(b.products.inserted).toBe(0);
    expect(await Product.countDocuments()).toBe(17);
    expect(await User.countDocuments()).toBe(users);
    const after = await Product.findOne({ id: "MOD-001" }).lean();
    expect(after._id).toEqual(before._id);
    expect(after.updatedAt).toEqual(before.updatedAt);
    await Product.deleteOne({ id: "MOD-900" });
  });
  test("invalid references and duplicate IDs fail before writes", async () => {
    const bad = structuredClone(seed);
    bad.products[0].category = "missing";
    await expect(seedData(bad)).rejects.toThrow("reference");
    const dup = structuredClone(seed);
    dup.products.push(dup.products[0]);
    await expect(validateSeedData(dup)).rejects.toThrow("Duplicate");
    expect(await Product.countDocuments()).toBe(16);
  });
  test("seed imports ignore Material without removing an existing legacy value", async () => {
    // Only the private MongoMemoryServer database created by this suite is used.
    const original = await Product.findOne({ id: "MOD-001" }).lean();
    await Product.collection.updateOne(
      { _id: original._id },
      { $set: { material: "Stored legacy information" } },
    );
    try {
      const before = await Product.findById(original._id).lean();
      const incoming = structuredClone(seed);
      incoming.products[0].material = "Do not overwrite old information";
      expect((await seedData(incoming)).products.unchanged).toBe(16);
      const after = await Product.findById(original._id).lean();
      expect(after.material).toBe("Stored legacy information");
      expect(after.updatedAt).toEqual(before.updatedAt);
      expect(after.productDetailsDescription).toEqual(
        before.productDetailsDescription,
      );
      expect(after.productDetails).toEqual(before.productDetails);
    } finally {
      await Product.collection.updateOne(
        { _id: original._id },
        original.material === undefined
          ? { $unset: { material: "" } }
          : { $set: { material: original.material } },
      );
    }
  });

  test("updates seeded data", async () => {
    const changed = structuredClone(seed);
    changed.products[0].price = 66;
    expect((await seedData(changed)).products.updated).toBe(1);
    await seedData(seed);
  });
});
describe("server entry point", () => {
  test("actual server starts, serves HTTP and uses the configured database", async () => {
    const reservation = createServer();
    await new Promise((r) => reservation.listen(0, "127.0.0.1", r));
    const port = reservation.address().port;
    await new Promise((r) => reservation.close(r));
    const child = spawn(process.execPath, ["src/server.js"], {
      cwd: resolve("."),
      env: { ...process.env, PORT: String(port), MONGO_URI: mongo.getUri() },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    const closed = new Promise((r) => child.once("close", r));
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error("Server startup timed out")),
          15000,
        );
        child.once("error", (e) => {
          clearTimeout(timer);
          reject(e);
        });
        child.once("exit", () => {
          clearTimeout(timer);
          reject(new Error("Server exited before startup"));
        });
        child.stdout.on("data", (d) => {
          if (String(d).includes("Modimal API:")) {
            clearTimeout(timer);
            resolve();
          }
        });
      });
      const base = "http://127.0.0.1:" + port;
      const r = await fetch(base + "/api/products/MOD-001");
      expect(r.status).toBe(200);
      expect((await r.json()).data.id).toBe("MOD-001");
      expect((await fetch(base + "/api/docs/")).status).toBe(200);
    } finally {
      child.kill();
      await closed;
    }
  });
  test("missing configuration fails early with no credentials in output", async () => {
    await expect(
      promisify(execFile)(process.execPath, ["src/server.js"], {
        env: { ...process.env, MONGO_URI: "" },
      }),
    ).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("Set MONGO_URI"),
    });
  });
});
describe("security and docs", () => {
  test("Swagger and consistent 404", async () => {
    await get("/api/docs/").expect(200);
    const r = await get("/missing").expect(404);
    expect(r.body.success).toBe(false);
  });
  test("CORS allow and reject", async () => {
    const r = await get("/api/products")
      .set("Origin", "http://localhost:5500")
      .expect(200);
    expect(r.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5500",
    );
    await get("/api/products")
      .set("Origin", "https://untrusted.example")
      .expect(403);
  });
  test("public images permit embedding from a separate frontend origin", async () => {
    const r = await get(seed.products[0].images[0]).expect(200);
    expect(r.headers["cross-origin-resource-policy"]).toBe("cross-origin");
  });
  test("security headers and malformed JSON", async () => {
    const r = await get("/api/health").expect(200);
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
    await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{")
      .expect(400);
  });
  test("missing startup secret is clear", () => {
    const old = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "short";
    expect(() => validateEnvironment({ database: false })).toThrow(
      "JWT_SECRET",
    );
    process.env.JWT_SECRET = old;
  });
  test("authentication rate limiting", async () => {
    const isolated = createApp();
    let last;
    for (let i = 0; i < 31; i++)
      last = await request(isolated).post("/api/auth/login").send({});
    expect(last.status).toBe(429);
    expect(last.body.success).toBe(false);
  });
});
