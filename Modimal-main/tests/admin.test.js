import { beforeAll, afterAll, test, expect, describe } from "@jest/globals";
import mongoose from "mongoose";
import request from "supertest";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import sharp from "sharp";
import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";
import User from "../src/models/User.js";
import Product from "../src/models/Product.js";
import Category from "../src/models/Category.js";
import Collection from "../src/models/Collection.js";
process.env.JWT_SECRET =
  "admin-isolated-test-secret-with-more-than-thirty-two-chars";
process.env.ADMIN_ORIGIN = "http://localhost:5173";
process.env.TEST_MEDIA_ROOT = resolve(".cache/admin-media-tests");
process.env.MONGOMS_DOWNLOAD_DIR = resolve(".cache/mongodb");
process.env.TMP = resolve(".cache/tmp");
process.env.TEMP = process.env.TMP;
mkdirSync(process.env.TEST_MEDIA_ROOT, { recursive: true });
mkdirSync(process.env.TMP, { recursive: true });
let mongo,
  app,
  cookie,
  csrf,
  admin,
  customer,
  category,
  collection,
  modiweek,
  image,
  product,
  png;
const call = (method, url, body) => {
  let r = request(app)
    [method]("/api/admin" + url)
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrf)
    .set("Origin", "http://localhost:5173");
  return body === undefined ? r : r.send(body);
};
const login = () =>
  request(app)
    .post("/api/admin/auth/login")
    .set("X-Admin-Request", "modimal-dashboard")
    .set("Origin", "http://localhost:5173")
    .send({ email: "admin@example.com", password: "SecurePassword123" });
const data = () => ({
  name: "Admin-created Top",
  subtitle: "Versatile Wrap Blouse",
  slug: "admin-top",
  description: "A complete product used only by automated tests.",
  price: 19.99,
  currency: "USD",
  category: "test-category",
  collections: ["essentials"],
  modiweekDays: [],
  images: [image],
  colors: [{ name: "Sage", hex: "#8A9A80" }],
  sizes: ["S", "M"],
  stockQuantity: 8,
  inStock: true,
  material: "Cotton",
  careInstructions: "Gentle wash",
  fitting: "Relaxed",
  productDetailsDescription:
    "Product-specific construction.\nFinished with reinforced seams.",
  productDetails: ["Test detail"],
  shippingAndReturns: "Test policy",
  isBestSeller: false,
  isNew: true,
});
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { downloadDir: process.env.MONGOMS_DOWNLOAD_DIR },
    instance: { dbName: "admin_integration_test" },
  });
  await connectDatabase(mongo.getUri());
  await Promise.all([
    User.init(),
    Product.init(),
    Category.init(),
    Collection.init(),
  ]);
  admin = await User.create({
    name: "Test Admin",
    email: "admin@example.com",
    passwordHash: await bcrypt.hash("SecurePassword123", 4),
    role: "admin",
  });
  customer = await User.create({
    name: "Test Customer",
    email: "customer@example.com",
    passwordHash: await bcrypt.hash("SecurePassword123", 4),
  });
  app = createApp();
  png = await sharp({
    create: { width: 16, height: 16, channels: 3, background: "#8A9A80" },
  })
    .png()
    .toBuffer();
  const r = await login().expect(200);
  cookie = r.headers["set-cookie"][0].split(";")[0];
  csrf = r.body.data.csrfToken;
});
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  const target = resolve(process.env.TEST_MEDIA_ROOT);
  if (target.startsWith(resolve(".cache") + requireSeparator()))
    rmSync(target, { recursive: true, force: true });
});
function requireSeparator() {
  return process.platform === "win32" ? "\\" : "/";
}
describe("admin sessions and authorization", () => {
  test("cookie is HttpOnly, Strict, persistent and token never returned to JavaScript", async () => {
    const r = await login().expect(200);
    expect(r.headers["set-cookie"][0]).toMatch(/HttpOnly/);
    expect(r.headers["set-cookie"][0]).toMatch(/SameSite=Strict/);
    expect(r.headers["set-cookie"][0]).toMatch(/Max-Age=3153\d+/);
    expect(r.body.data.token).toBeUndefined();
    expect(JSON.stringify(r.body)).not.toContain("passwordHash");
  });
  test("current admin returns CSRF and safe profile", async () => {
    const r = await call("get", "/auth/me").expect(200);
    expect(r.body.data.user.role).toBe("admin");
    expect(r.body.data.csrfToken).toBe(csrf);
  });
  test("anonymous access fails", async () => {
    await request(app).get("/api/admin/products").expect(401);
  });
  test("customer login rejected", async () => {
    await request(app)
      .post("/api/admin/auth/login")
      .set("X-Admin-Request", "modimal-dashboard")
      .send({ email: "customer@example.com", password: "SecurePassword123" })
      .expect(401);
  });
  test("public customer token cannot access admin routes", async () => {
    const r = await request(app)
      .post("/api/auth/login")
      .send({ email: "customer@example.com", password: "SecurePassword123" })
      .expect(200);
    await request(app)
      .get("/api/admin/users")
      .auth(r.body.data.token, { type: "bearer" })
      .expect(401);
    await request(app)
      .get("/api/admin/users")
      .set("Cookie", "modimal_admin=" + r.body.data.token)
      .expect(401);
  });
  test("role is enforced against current database user", async () => {
    const token = jwt.sign({ version: 0, csrf: "x" }, process.env.JWT_SECRET, {
      subject: String(customer._id),
      issuer: "modimal-api",
      audience: "modimal-admin",
      expiresIn: "1h",
    });
    await request(app)
      .get("/api/admin/users")
      .set("Cookie", "modimal_admin=" + token)
      .expect(403);
  });
  test("registration cannot escalate role", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({
        name: "Escalator",
        email: "escalate@example.com",
        password: "SecurePassword123",
        role: "admin",
      })
      .expect(400);
    expect(await User.exists({ email: "escalate@example.com" })).toBeNull();
  });
  test("login custom header and admin origin are required", async () => {
    await request(app)
      .post("/api/admin/auth/login")
      .send({ email: "admin@example.com", password: "SecurePassword123" })
      .expect(403);
    await request(app)
      .get("/api/admin/auth/me")
      .set("Cookie", cookie)
      .set("Origin", "http://localhost:5500")
      .expect(403);
  });
  test("writes require bound CSRF token", async () => {
    await request(app)
      .post("/api/admin/categories")
      .set("Cookie", cookie)
      .send({ name: "Unsafe" })
      .expect(403);
    await call("post", "/categories", {})
      .set("X-CSRF-Token", "a".repeat(64))
      .expect(403);
  });
  test("expired admin token is rejected", async () => {
    const token = jwt.sign({ version: 0, csrf: "x" }, process.env.JWT_SECRET, {
      subject: String(admin._id),
      issuer: "modimal-api",
      audience: "modimal-admin",
      expiresIn: -1,
    });
    await request(app)
      .get("/api/admin/users")
      .set("Cookie", "modimal_admin=" + token)
      .expect(401);
  });
});
describe("taxonomy CRUD and nested collections", () => {
  test("category create automatically creates slug", async () => {
    const r = await call("post", "/categories", {
      name: "Test Category",
      description: "Test category",
    }).expect(201);
    category = r.body.data;
    expect(category.slug).toBe("test-category");
  });
  test("duplicate slug rejected", async () => {
    await call("post", "/categories", {
      name: "Duplicate",
      slug: "test-category",
      description: "Test",
    }).expect(409);
  });
  test("category edit and search", async () => {
    await call("patch", "/categories/" + category._id, {
      description: "Updated category",
    }).expect(200);
    const r = await call("get", "/categories?search=Test&limit=1").expect(200);
    expect(r.body.data[0].productsCount).toBe(0);
    expect(r.body.pagination.total).toBe(1);
  });
  test("collection create and header fields", async () => {
    const r = await call("post", "/collections", {
      name: "Essentials",
      slug: "essentials",
      description: "Test collection",
      items: [],
    }).expect(201);
    collection = r.body.data;
    await call("post", "/collections", {
      name: "Best Sellers",
      slug: "best-sellers",
      description: "Test best sellers",
    }).expect(201);
  });
  test("create Modiweek nested days", async () => {
    const r = await call("post", "/collections", {
      name: "Modiweek",
      slug: "modiweek",
      description: "Days",
      items: [
        { name: "Sunday", slug: "sunday", image: "", headerImage: "" },
        { name: "Monday", slug: "monday", image: "", headerImage: "" },
      ],
    }).expect(201);
    modiweek = r.body.data;
    expect(modiweek.items).toHaveLength(2);
  });
  test("nested days reorder and unique slugs", async () => {
    const reversed = [...modiweek.items].reverse();
    const r = await call("patch", "/collections/" + modiweek._id, {
      items: reversed,
    }).expect(200);
    expect(r.body.data.items[0].slug).toBe("monday");
    await call("patch", "/collections/" + modiweek._id, {
      items: [reversed[0], reversed[0]],
    }).expect(400);
  });
  test("delete unassigned category safely", async () => {
    const r = await call("post", "/categories", {
      name: "Temporary",
      description: "Temporary",
    }).expect(201);
    await call("delete", "/categories/" + r.body.data._id).expect(200);
  });
});
describe("secure media", () => {
  test("uploads actual PNG with collision-safe filename", async () => {
    const r = await call("post", "/uploads")
      .field("hint", "sunday")
      .attach("images", png, {
        filename: "sunday.png",
        contentType: "image/png",
      })
      .expect(201);
    image = r.body.data[0].url;
    expect(image).toMatch(/^\/images\/upload-sunday-[a-f0-9-]+\.png$/);
    await request(app).get(image).expect(200);
  });
  test.each(["svg", "html", "text"])(
    "rejects spoofed %s content",
    async (kind) => {
      await call("post", "/uploads")
        .attach(
          "images",
          Buffer.from(
            kind === "svg"
              ? '<svg xmlns="http://www.w3.org/2000/svg"/>'
              : "not an image",
          ),
          { filename: "fake.png", contentType: "image/png" },
        )
        .expect(400);
    },
  );
  test("rejects oversized files", async () => {
    await call("post", "/uploads")
      .attach("images", Buffer.alloc(5 * 1024 * 1024 + 1), {
        filename: "large.png",
        contentType: "image/png",
      })
      .expect(400);
  });
  test("cannot delete unmanaged files or traverse directories", async () => {
    await call("delete", "/uploads/linen-wrap-top-front.svg").expect(400);
    await call(
      "delete",
      "/uploads/" + encodeURIComponent("../package.json"),
    ).expect(400);
  });
  test("lists uploaded metadata", async () => {
    const r = await call("get", "/uploads?search=sunday").expect(200);
    expect(r.body.data[0].url).toBe(image);
    expect(r.body.data[0].referenced).toBe(false);
  });
});
describe("product management and public compatibility", () => {
  test("creates a MongoDB identifier without generating a custom ID", async () => {
    const r = await call("post", "/products", data()).expect(201);
    product = r.body.data;
    expect(product._id).toMatch(/^[a-f0-9]{24}$/);
    expect(product.id).toBeUndefined();
    expect(product.colors).toEqual(["Sage"]);
    expect(product.colorOptions[0].hex).toBe("#8A9A80");
    const p = await request(app)
      .get("/api/products/" + product._id)
      .expect(200);
    expect(p.body.data.images).toEqual([image]);
    expect(product.subtitle).toBe(data().subtitle);
    expect(p.body.data.subtitle).toBe(data().subtitle);
    expect(product.productDetailsDescription).toBe(
      data().productDetailsDescription,
    );
    expect(p.body.data.productDetailsDescription).toBe(
      data().productDetailsDescription,
    );
    expect(p.body.data.productDetails).toEqual(["Test detail"]);
  });
  test("subtitle is returned by public and admin listing and detail APIs", async () => {
    const detail = await call("get", "/products/" + product._id).expect(200);
    expect(detail.body.data.subtitle).toBe(data().subtitle);
    const adminList = await call("get", "/products").expect(200);
    const publicList = await request(app).get("/api/products").expect(200);
    for (const r of [adminList, publicList]) {
      expect(r.body.data.find((p) => p._id === product._id).subtitle).toBe(
        data().subtitle,
      );
    }
  });
  test("subtitle edits, omitted updates and clearing preserve both description fields", async () => {
    const unchanged = {
      description: data().description,
      productDetailsDescription: data().productDetailsDescription,
      productDetails: data().productDetails,
    };
    let r = await call("patch", "/products/" + product._id, {
      subtitle: "Everyday Linen Wrap",
    }).expect(200);
    expect(r.body.data.subtitle).toBe("Everyday Linen Wrap");
    expect(r.body.data).toMatchObject(unchanged);
    r = await call("patch", "/products/" + product._id, {
      name: product.name,
    }).expect(200);
    expect(r.body.data.subtitle).toBe("Everyday Linen Wrap");
    const detail = await request(app)
      .get("/api/products/" + product._id)
      .expect(200);
    expect(detail.body.data.subtitle).toBe("Everyday Linen Wrap");
    r = await call("patch", "/products/" + product._id, {
      subtitle: "",
    }).expect(200);
    expect(r.body.data.subtitle).toBe("");
    expect(r.body.data).toMatchObject(unchanged);
  });
  test("legacy product requests do not require a subtitle", async () => {
    const body = { ...data(), slug: "without-subtitle" };
    delete body.subtitle;
    const r = await call("post", "/products", body).expect(201);
    expect(r.body.data.description).toBe(body.description);
    expect(r.body.data.productDetailsDescription).toBe(
      body.productDetailsDescription,
    );
    await call("delete", "/products/" + r.body.data._id).expect(200);
  });
  test.each([null, 123, [], "x".repeat(201)])(
    "rejects invalid subtitle %#",
    async (subtitle) => {
      await call("patch", "/products/" + product._id, { subtitle }).expect(400);
    },
  );
  test("optional product details description can be edited, preserved and cleared independently", async () => {
    const description = "A new product-specific paragraph.\nA second line.";
    let r = await call("patch", "/products/" + product._id, {
      productDetailsDescription: description,
    }).expect(200);
    expect(r.body.data.productDetailsDescription).toBe(description);
    const unchanged = {
      productDetails: ["Test detail"],
      careInstructions: "Gentle wash",
      fitting: "Relaxed",
      shippingAndReturns: "Test policy",
    };
    expect(r.body.data).toMatchObject(unchanged);
    r = await call("patch", "/products/" + product._id, {
      name: product.name,
    }).expect(200);
    expect(r.body.data.productDetailsDescription).toBe(description);
    const detail = await call("get", "/products/" + product._id).expect(200);
    expect(detail.body.data.productDetailsDescription).toBe(description);
    const publicDetail = await request(app)
      .get("/api/products/" + product._id)
      .expect(200);
    expect(publicDetail.body.data.productDetailsDescription).toBe(description);
    r = await call("patch", "/products/" + product._id, {
      productDetailsDescription: "",
    }).expect(200);
    expect(r.body.data.productDetailsDescription).toBe("");
    expect(r.body.data).toMatchObject(unchanged);
  });
  test("products can still be created without the optional description", async () => {
    const body = { ...data(), slug: "without-details-description" };
    delete body.productDetailsDescription;
    const r = await call("post", "/products", body).expect(201);
    expect(r.body.data.productDetails).toEqual(body.productDetails);
    await call("delete", "/products/" + r.body.data._id).expect(200);
  });
  test.each([null, 42, [], "x".repeat(5001)])(
    "rejects invalid optional product description %#",
    async (value) => {
      await call("patch", "/products/" + product._id, {
        productDetailsDescription: value,
      }).expect(400);
    },
  );
  test("admin list and details", async () => {
    await call("get", "/products/" + product._id).expect(200);
    const r = await call(
      "get",
      "/products?category=test-category&color=sage&size=M&sort=price_desc&limit=1",
    ).expect(200);
    expect(r.body.data[0]._id).toBe(product._id);
  });
  test("cannot change stable ID or create duplicate slug", async () => {
    await call("patch", "/products/" + product._id, { id: "MOD-555" }).expect(
      409,
    );
    await call("post", "/products", data()).expect(409);
  });
  test("validates relationships, quantities and colors", async () => {
    for (const change of [
      { category: "missing" },
      { collections: ["missing"] },
      { stockQuantity: -1 },
      { stockQuantity: 1.5 },
      { colors: [{ name: "Bad", hex: "red" }] },
      { images: ["/images/missing.png"] },
      { price: 1.001 },
    ])
      await call("patch", "/products/" + product._id, change).expect(400);
  });
  test("requires Modiweek parent and valid day references", async () => {
    await call("patch", "/products/" + product._id, {
      modiweekDays: ["sunday"],
    }).expect(400);
    await call("patch", "/products/" + product._id, {
      collections: ["essentials", "modiweek"],
      modiweekDays: ["unknown"],
    }).expect(400);
    await call("patch", "/products/" + product._id, {
      collections: ["essentials", "modiweek"],
      modiweekDays: ["sunday"],
    }).expect(200);
  });
  test("public filters Modiweek day and parent together", async () => {
    let r = await request(app)
      .get("/api/products?collection=modiweek&day=SUNDAY")
      .expect(200);
    expect(r.body.data[0]._id).toBe(product._id);
    r = await request(app)
      .get("/api/products?collection=modiweek&day=monday")
      .expect(200);
    expect(r.body.data).toEqual([]);
  });
  test("assigned taxonomy slugs and day deletions are protected", async () => {
    await call("delete", "/categories/" + category._id).expect(409);
    await call("patch", "/categories/" + category._id, {
      slug: "renamed",
    }).expect(409);
    await call("delete", "/collections/" + collection._id).expect(409);
    await call("patch", "/collections/" + collection._id, {
      slug: "renamed",
    }).expect(409);
    await call("patch", "/collections/" + modiweek._id, {
      items: [{ name: "Monday", slug: "monday", image: "", headerImage: "" }],
    }).expect(409);
  });
  test("can update and reorder assigned day metadata without losing products", async () => {
    const r = await call("patch", "/collections/" + modiweek._id, {
      items: [
        { name: "Sunday Edit", slug: "sunday", image, headerImage: image },
        { name: "Monday", slug: "monday", image: "", headerImage: "" },
      ],
      image,
      headerImage: image,
    }).expect(200);
    expect(r.body.data.items[0].name).toBe("Sunday Edit");
    await request(app).get("/api/collections/modiweek").expect(200);
  });
  test("stock zero forces unavailable, best seller flag synchronizes membership", async () => {
    let r = await call("patch", "/products/" + product._id, {
      stockQuantity: 0,
      inStock: true,
      isBestSeller: true,
    }).expect(200);
    expect(r.body.data.inStock).toBe(false);
    expect(r.body.data.collections).toContain("best-sellers");
    r = await call("patch", "/products/" + product._id, {
      isBestSeller: false,
    }).expect(200);
    expect(r.body.data.collections).not.toContain("best-sellers");
    await call("patch", "/products/" + product._id, {
      stockQuantity: 8,
      inStock: true,
    }).expect(200);
  });
  test("collection edits also synchronize best seller flag", async () => {
    const r = await call("patch", "/products/" + product._id, {
      collections: ["essentials", "modiweek", "best-sellers"],
    }).expect(200);
    expect(r.body.data.isBestSeller).toBe(true);
  });
  test("cannot delete referenced media from any record type", async () => {
    await call("delete", "/uploads/" + image.split("/").pop()).expect(409);
    await call("patch", "/categories/" + category._id, { image }).expect(200);
  });
  test("duplicates a full product with new stable ID and slug", async () => {
    const r = await call(
      "post",
      "/products/" + product._id + "/duplicate",
      {},
    ).expect(201);
    expect(r.body.data._id).not.toBe(product._id);
    expect(r.body.data.images).toEqual([image]);
    expect(r.body.data.productDetailsDescription).toBe("");
    expect(r.body.data.subtitle).toBe("");
    await call("delete", "/products/" + r.body.data._id).expect(200);
  });
  test("stats and users contain real counts and safe information", async () => {
    const r = await call("get", "/dashboard/stats").expect(200);
    expect(r.body.data.totalProducts).toBe(
      await Product.countDocuments({
        archivedAt: mongoose.trusted({ $exists: false }),
      }),
    );
    expect(r.body.data.categoryDistribution[0].count).toBe(1);
    const users = await call("get", "/users?search=example.com").expect(200);
    expect(users.body.data).toHaveLength(2);
    expect(JSON.stringify(users.body)).not.toContain("passwordHash");
    expect(JSON.stringify(users.body)).not.toContain("adminSessionVersion");
  });
  test("deletion is reflected in public API, safe media deletion follows unassignment", async () => {
    await call("delete", "/products/" + product._id).expect(200);
    await request(app)
      .get("/api/products/" + product._id)
      .expect(404);
    await call("patch", "/categories/" + category._id, { image: "" }).expect(
      200,
    );
    await call("patch", "/collections/" + modiweek._id, {
      image: "",
      headerImage: "",
    }).expect(200);
    await call("delete", "/uploads/" + image.split("/").pop()).expect(409);
    await call("delete", "/collections/" + modiweek._id).expect(409);
  });
});
describe("session revocation and rate limiting", () => {
  test("logout invalidates copied cookies server-side", async () => {
    await call("post", "/auth/logout", {}).expect(200);
    await call("get", "/auth/me").expect(401);
  });
  test("admin login rate limit", async () => {
    let last;
    for (let i = 0; i < 21; i++)
      last = await request(app)
        .post("/api/admin/auth/login")
        .set("X-Admin-Request", "modimal-dashboard")
        .send({});
    expect(last.status).toBe(429);
  });
});
