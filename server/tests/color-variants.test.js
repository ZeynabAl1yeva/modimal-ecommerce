import {
  beforeAll,
  beforeEach,
  afterAll,
  test,
  expect,
  jest,
} from "@jest/globals";
import mongoose from "mongoose";
import request from "supertest";
import jwt from "jsonwebtoken";
import sharp from "sharp";
import { readFileSync, mkdirSync, rmSync } from "node:fs";
import { resolve, sep } from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { migrateColorProducts } from "../src/services/colorProductMigration.js";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createApp } from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";
import Product from "../src/models/Product.js";
import Category from "../src/models/Category.js";
import Collection from "../src/models/Collection.js";
import User from "../src/models/User.js";
const base = JSON.parse(
  readFileSync("tests/fixtures/products.json", "utf8"),
)[0];
const [a, b] = base.images;
process.env.JWT_SECRET =
  "isolated-color-gallery-tests-only-secret-over-32-characters";
process.env.TEST_MEDIA_ROOT = resolve(".cache/color-gallery-tests");
process.env.TMP = resolve(".cache/tmp");
process.env.TEMP = process.env.TMP;
mkdirSync(process.env.TMP, { recursive: true });
let mongo, app, cookie;
const csrf = "a".repeat(64);
const variants = () => [
  { name: "White", slug: "white", hex: "#FFFFFF", images: [a, b] },
  { name: "Dusty Blue", slug: "dusty-blue", hex: "#557799", images: [b] },
];
const payload = () => {
  const { images, colors, ...data } = base;
  return {
    ...data,
    isBestSeller: false,
    collections: ["essentials"],
    colorVariants: variants(),
    defaultColor: "dusty-blue",
  };
};
const call = (method, path, body) => {
  const r = request(app)
    [method]("/api/admin" + path)
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrf);
  return body === undefined ? r : r.send(body);
};
const create = async (body = payload()) =>
  (await call("post", "/products", body).expect(201)).body.data;
beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create({
    binary: { downloadDir: resolve(".cache/mongodb") },
    replSet: { count: 1, dbName: "isolated_color_gallery_tests" },
  });
  await connectDatabase(mongo.getUri("isolated_color_gallery_tests"));
  await Promise.all([
    Product.init(),
    Category.init(),
    Collection.init(),
    User.init(),
  ]);
  await Category.create({
    name: "Tops",
    slug: base.category,
    description: "Isolated test",
  });
  await Collection.create({
    name: "Essentials",
    slug: "essentials",
    description: "Isolated test",
  });
  const user = await User.create({
    name: "Gallery Test Admin",
    email: "gallery@example.com",
    passwordHash: "not-a-login-password",
    role: "admin",
  });
  cookie =
    "modimal_admin=" +
    jwt.sign({ csrf, version: 0 }, process.env.JWT_SECRET, {
      subject: String(user._id),
      issuer: "modimal-api",
      audience: "modimal-admin",
      expiresIn: "1h",
    });
  app = createApp();
});
beforeEach(async () => {
  if (mongoose.connection.name !== "isolated_color_gallery_tests")
    throw new Error("Unsafe test database");
  await Product.deleteMany({});
});
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  const folder = resolve(process.env.TEST_MEDIA_ROOT);
  if (folder.startsWith(resolve(".cache") + sep))
    rmSync(folder, { recursive: true, force: true });
});

test.each([1, 3, 5])(
  "creates exactly %i independent color documents with initial copies and distinct identities",
  async (count) => {
    const colors = Array.from({ length: count }, (_, i) => ({
      name: "Color " + i,
      slug: "color-" + i,
      hex: "#445566",
      images: i % 2 ? [b] : [a, b],
    }));
    const input = {
      ...payload(),
      name: "Zulu Wrap Dress",
      slug: "zulu-wrap-dress",
      subtitle: "A versatile wrap dress",
      productDetailsDescription: "Independent construction details",
      modiweekDays: [],
      colorVariants: colors,
      defaultColor: colors[0].slug,
    };
    const p = await create(input);
    const records = await Product.find().lean();
    expect(records).toHaveLength(count);
    expect(new Set(records.map((d) => String(d._id))).size).toBe(count);
    expect(new Set(records.map((d) => d.slug)).size).toBe(count);
    expect(records.reduce((n, d) => n + d.stockQuantity, 0)).toBe(
      base.stockQuantity,
    );
    for (const d of records) {
      const color = colors.find((v) => v.slug === d.defaultColor);
      expect(d.name).toBe("Zulu Wrap Dress - " + color.name);
      expect(d.slug).toBe("zulu-wrap-dress-" + color.slug);
      expect(d.images).toEqual(color.images);
      for (const key of [
        "description",
        "price",
        "currency",
        "category",
        "sizes",
        "careInstructions",
        "fitting",
        "shippingAndReturns",
        "productDetails",
        "subtitle",
        "productDetailsDescription",
        "modiweekDays",
        "collections",
      ])
        expect(d[key]).toEqual(input[key]);
      expect(d.colorVariants).toHaveLength(1);
      expect(d.material).toBeUndefined();
      const r = await request(app)
        .get("/api/products/" + d._id)
        .expect(200);
      expect(r.body.data.colorVariants).toHaveLength(count);
      expect(r.body.data.images).toEqual(color.images);
      expect(r.body.data.productImages).toEqual(color.images);
      for (const v of r.body.data.colorVariants) {
        expect(v.productId).toMatch(/^[a-f0-9]{24}$/);
        expect(v.productName).toBe(
          records.find((d) => String(d._id) === v.productId).name,
        );
        await request(app)
          .get("/api/products/slug/" + v.productSlug)
          .expect(200);
      }
    }
    for (const path of [
      "/api/products",
      "/api/admin/products",
      "/api/admin/products?grouped=true",
    ]) {
      const r = path.includes("/admin/")
        ? await call("get", path.replace("/api/admin", "")).expect(200)
        : await request(app).get(path).expect(200);
      expect(r.body.data).toHaveLength(count);
      expect(r.body.pagination.total).toBe(count);
    }
  },
);

test("main-color filtering, pagination, price and search operate on individual products", async () => {
  const p = await create();
  for (const color of ["Dusty Blue", "DUSTY-BLUE"]) {
    const r = await request(app)
      .get("/api/products")
      .query({ color, search: "linen", minPrice: 1 })
      .expect(200);
    expect(r.body.data).toHaveLength(1);
    expect(r.body.data[0].defaultColor).toBe("dusty-blue");
  }
  const page = await call(
    "get",
    "/products?limit=1&page=2&sort=name_asc",
  ).expect(200);
  expect(page.body.data).toHaveLength(1);
  expect(page.body.pagination.total).toBe(2);
});

test("every editable business field changes only the selected document, including timestamps", async () => {
  await Category.create({
    name: "Other",
    slug: "other-category",
    description: "Test",
  });
  await Collection.create({
    name: "Other",
    slug: "other-collection",
    description: "Test",
  });
  const p = await create();
  const sibling = p.colorVariants.find((v) => v.productId !== p._id);
  const before = await Product.findById(sibling.productId).lean();
  const patch = {
    name: "Independently edited name",
    subtitle: "Independent subtitle",
    description: "Independent description",
    price: 166,
    category: "other-category",
    collections: ["other-collection"],
    sizes: ["XL"],
    stockQuantity: 7,
    inStock: true,
    careInstructions: "Dry clean",
    fitting: "Fitted",
    shippingAndReturns: "Independent policy",
    productDetailsDescription: "Independent detail text",
    productDetails: ["Independent detail entry"],
    isNew: false,
  };
  const r = await call("patch", "/products/" + p._id, patch).expect(200);
  for (const [field, value] of Object.entries(patch))
    expect(r.body.data[field]).toEqual(value);
  expect(await Product.findById(sibling.productId).lean()).toEqual(before);
  const list = await call(
    "get",
    "/products?category=other-category&collection=other-collection",
  ).expect(200);
  expect(list.body.data.map((d) => d._id)).toEqual([p._id]);
});

test("gallery, color and URL changes are derived in alternatives without rewriting siblings", async () => {
  const p = await create(),
    sibling = p.colorVariants.find((v) => v.productId !== p._id);
  const before = await Product.findById(sibling.productId).lean();
  await call("patch", "/products/" + p._id, {
    colorVariants: [
      {
        name: "Navy",
        slug: "navy",
        hex: "#001144",
        images: [a, b],
        productId: p._id,
      },
    ],
    defaultColor: "navy",
    slug: "linen-navy",
  }).expect(200);
  expect(await Product.findById(sibling.productId).lean()).toEqual(before);
  const r = await request(app)
    .get("/api/products/" + sibling.productId)
    .expect(200);
  expect(
    r.body.data.colorVariants.find((v) => v.productId === p._id),
  ).toMatchObject({
    name: "Navy",
    slug: "navy",
    productSlug: "linen-navy",
    images: [a, b],
  });
  expect(r.body.data.images).toEqual(before.images);
});

test("editing cannot add siblings, overwrite another color or implicitly convert a legacy product", async () => {
  const p = await create(),
    before = await Product.find().sort({ _id: 1 }).lean();
  await call("patch", "/products/" + p._id, {
    colorVariants: variants(),
  }).expect(400);
  await call("patch", "/products/" + p._id, {
    colorVariants: [
      {
        ...variants()[0],
        productId: p.colorVariants.find((v) => v.productId !== p._id).productId,
      },
    ],
    defaultColor: "white",
  }).expect(400);
  expect(await Product.find().sort({ _id: 1 }).lean()).toEqual(before);
  await Product.deleteMany({});
  const legacy = await Product.create({
    ...base,
    colorVariants: variants(),
    defaultColor: "dusty-blue",
    collections: ["essentials"],
    isBestSeller: false,
  });
  await call("patch", "/products/" + legacy._id, {
    description: "Only this legacy record",
  }).expect(200);
  expect(await Product.countDocuments()).toBe(1);
  expect((await Product.findById(legacy._id)).colorVariants).toHaveLength(2);
});

test("explicit add-color creates one new document, is retry-safe and does not change existing records", async () => {
  const p = await create(),
    before = await Product.find().sort({ _id: 1 }).lean();
  const body = {
    name: "Copper",
    slug: "copper",
    hex: "#B87333",
    images: [a],
    creationKey: randomUUID(),
  };
  const r = await call("post", "/products/" + p._id + "/colors", body).expect(
    201,
  );
  expect(r.body.data.name).toBe(base.name + " - Copper");
  expect(r.body.data.stockQuantity).toBe(0);
  expect(
    await Product.find({
      _id: mongoose.trusted({ $in: before.map((d) => d._id) }),
    })
      .sort({ _id: 1 })
      .lean(),
  ).toEqual(before);
  expect(
    (await call("post", "/products/" + p._id + "/colors", body).expect(201))
      .body.data._id,
  ).toBe(r.body.data._id);
  expect(await Product.countDocuments()).toBe(3);
  const related = await request(app)
    .get("/api/products/" + p._id)
    .expect(200);
  expect(related.body.data.colorVariants).toHaveLength(3);
});

test("duplicate copies only the selected product, strips duplicate suffixes and starts at zero stock", async () => {
  const p = await create({
    ...payload(),
    name: base.name + " - Dusty Blue - Dusty Blue",
  });
  expect(p.name).toBe(base.name + " - Dusty Blue");
  const before = await Product.find().sort({ _id: 1 }).lean();
  const r = await call("post", "/products/" + p._id + "/duplicate", {}).expect(
    201,
  );
  expect(r.body.data.name).toBe(base.name + " (copy) - Dusty Blue");
  expect(r.body.data.colorVariants).toHaveLength(1);
  expect(r.body.data.productGroupId).not.toBe(p.productGroupId);
  expect(r.body.data.stockQuantity).toBe(0);
  expect(await Product.countDocuments()).toBe(3);
  expect(
    await Product.find({
      _id: mongoose.trusted({ $in: before.map((d) => d._id) }),
    })
      .sort({ _id: 1 })
      .lean(),
  ).toEqual(before);
});

test("archive removes one alternative without deleting records or modifying the remaining products", async () => {
  const p = await create(),
    sibling = p.colorVariants.find((v) => v.productId !== p._id);
  const before = await Product.findById(sibling.productId).lean();
  await call("delete", "/products/" + p._id).expect(200);
  expect(await Product.countDocuments()).toBe(2);
  expect(await Product.findById(sibling.productId).lean()).toEqual(before);
  await request(app)
    .get("/api/products/" + p._id)
    .expect(404);
  const r = await request(app)
    .get("/api/products/" + sibling.productId)
    .expect(200);
  expect(r.body.data.colorVariants.map((v) => v.productId)).toEqual([
    sibling.productId,
  ]);
});

test("repeated creation does not duplicate documents, and a collision rolls back the whole batch", async () => {
  const data = { ...payload(), creationKey: randomUUID() },
    p = await create(data);
  expect((await create(data))._id).toBe(p._id);
  await call("post", "/products", { ...data, price: 199 }).expect(409);
  expect(await Product.countDocuments()).toBe(2);
  await Product.deleteMany({});
  await Product.create({
    ...base,
    slug: "collision",
    collections: ["essentials"],
  });
  const { id, ...withoutId } = payload();
  await call("post", "/products", {
    ...withoutId,
    colorVariants: variants().map((v, i) => ({
      ...v,
      productSlug: i ? "collision" : "new-first",
    })),
  }).expect(409);
  expect(await Product.countDocuments()).toBe(1);
  expect(await Product.exists({ slug: "new-first" })).toBeNull();
});

test("migration dry-run and CLI are read-only, preserve original IDs/stock/images, and apply is idempotent", async () => {
  const original = await Product.create({
    ...base,
    colorVariants: variants(),
    defaultColor: "dusty-blue",
    collections: ["essentials"],
    isBestSeller: false,
  });
  const before = await Product.find().lean(),
    indexes = await Product.collection.listIndexes().toArray();
  const plan = await migrateColorProducts();
  expect(plan.productsToCreate).toBe(1);
  const cli = await promisify(execFile)(
    process.execPath,
    ["scripts/migrate-color-products.js", "--dry-run"],
    {
      env: {
        ...process.env,
        MONGO_URI: mongo.getUri("isolated_color_gallery_tests"),
        DOTENV_CONFIG_QUIET: "true",
      },
      timeout: 15000,
    },
  );
  expect(cli.stdout).toContain('"apply": false');
  expect(await Product.find().lean()).toEqual(before);
  expect(await Product.collection.listIndexes().toArray()).toEqual(indexes);
  await migrateColorProducts({ apply: true });
  const preserved = await Product.findById(original._id).lean();
  expect(preserved.id).toBe(base.id);
  expect(preserved.slug).toBe(base.slug);
  expect(preserved.stockQuantity).toBe(base.stockQuantity);
  expect(preserved.name).toBe(base.name + " - Dusty Blue");
  expect(await Product.countDocuments()).toBe(2);
  const after = await Product.find().sort({ _id: 1 }).lean();
  expect((await migrateColorProducts({ apply: true })).groups).toBe(0);
  expect(await Product.find().sort({ _id: 1 }).lean()).toEqual(after);
});

test("migration recognizes already-created siblings and preserves independent edits rather than creating duplicates", async () => {
  const groupId = new mongoose.Types.ObjectId();
  const colors = variants();
  const records = colors.map((v, i) => {
    const { id, ...data } = base;
    return {
      ...data,
      _id: i ? new mongoose.Types.ObjectId() : groupId,
      productGroupId: groupId,
      groupSlug: "linen-family",
      name: i ? "Custom Copper edit" : "Custom Navy edit",
      slug: "existing-" + v.slug,
      defaultColor: v.slug,
      images: v.images,
      colorVariants: colors,
      colors: [v.name],
      colorOptions: [{ name: v.name, hex: v.hex }],
      price: i ? 49 : 199,
      description: i
        ? "Second independent description"
        : "First independent description",
      stockQuantity: i ? 3 : 7,
      inStock: true,
    };
  });
  await Product.create(records);
  const before = await Product.find().sort({ _id: 1 }).lean();
  expect((await migrateColorProducts()).productsToCreate).toBe(0);
  await migrateColorProducts({ apply: true });
  const after = await Product.find().sort({ _id: 1 }).lean();
  for (let i = 0; i < before.length; i++)
    for (const field of [
      "_id",
      "name",
      "slug",
      "price",
      "description",
      "stockQuantity",
      "material",
      "sizes",
      "collections",
      "createdAt",
    ])
      expect(after[i][field]).toEqual(before[i][field]);
  expect(await Product.countDocuments()).toBe(2);
  expect((await migrateColorProducts({ apply: true })).groups).toBe(0);
});

test("legacy reads and edits preserve unconverted galleries without generating documents", async () => {
  await Product.create({
    ...base,
    collections: ["essentials"],
    isBestSeller: false,
  });
  const before = await Product.findOne().lean();
  const r = await request(app)
    .get("/api/products/" + base.id)
    .expect(200);
  expect(r.body.data.colorVariants).toHaveLength(base.colors.length);
  expect(await Product.findOne().lean()).toEqual(before);
  const updated = await call("patch", "/products/" + base.id, {
    name: "Independent legacy name",
  }).expect(200);
  expect(updated.body.data.name).toBe("Independent legacy name");
  expect(await Product.countDocuments()).toBe(1);
});

test("supports 50 colors with ordered galleries", async () => {
  const colors = Array.from({ length: 50 }, (_, i) => ({
    name: "Color " + i,
    slug: "color-" + i,
    hex: "#445566",
    images: [b, a],
  }));
  const p = await create({
    ...payload(),
    colorVariants: colors,
    defaultColor: "color-49",
  });
  expect(await Product.countDocuments()).toBe(50);
  expect(p.colorVariants).toHaveLength(50);
  expect(
    p.colorVariants.every(
      (v) => JSON.stringify(v.images) === JSON.stringify([b, a]),
    ),
  ).toBe(true);
});

test.each([
  ["duplicate slug", [...variants(), { ...variants()[0], name: "Other" }]],
  [
    "duplicate name",
    [...variants(), { ...variants()[0], slug: "other", name: "WHITE" }],
  ],
  ["invalid slug", [{ ...variants()[0], slug: "Bad Slug" }]],
  ["bad hex", [{ ...variants()[0], hex: "white" }]],
  ["empty gallery", [{ ...variants()[0], images: [] }]],
  ["duplicate images", [{ ...variants()[0], images: [a, a] }]],
  [
    "external image",
    [{ ...variants()[0], images: ["https://example.com/a.png"] }],
  ],
  ["traversal", [{ ...variants()[0], images: ["/images/../secret.png"] }]],
  ["missing file", [{ ...variants()[0], images: ["/images/no-file.png"] }]],
  ["empty colors", []],
  ["unknown fields", [{ ...variants()[0], stockQuantity: 10 }]],
])("rejects %s before creating products", async (_label, colorVariants) => {
  await call("post", "/products", {
    ...payload(),
    colorVariants,
    defaultColor: "white",
  }).expect(400);
  expect(await Product.countDocuments()).toBe(0);
});

test("invalid main colors and oversized galleries are rejected without writes", async () => {
  await call("post", "/products", {
    ...payload(),
    defaultColor: "missing",
  }).expect(400);
  await call("post", "/products", {
    ...payload(),
    colorVariants: [
      {
        ...variants()[0],
        images: Array.from(
          { length: 21 },
          (_, i) => "/images/image-" + i + ".png",
        ),
      },
    ],
    defaultColor: "white",
  }).expect(400);
  expect(await Product.countDocuments()).toBe(0);
  const duplicate = new Product({
    ...base,
    colorVariants: [variants()[0], variants()[0]],
    defaultColor: "white",
  });
  await expect(duplicate.validate()).rejects.toThrow();
});

test("historical productImages-only records are readable without implicit conversion or lost URLs", async () => {
  const { images, ...legacy } = base;
  await Product.collection.insertOne({ ...legacy, productImages: [a, b] });
  const before = await Product.findOne().lean();
  const r = await request(app)
    .get("/api/products/" + base.id)
    .expect(200);
  expect(r.body.data.images).toEqual([a, b]);
  expect(r.body.data.productImages).toEqual([a, b]);
  expect(await Product.findOne().lean()).toEqual(before);
});

test("the family/color index rejects a conflicting rename atomically", async () => {
  const p = await create(),
    before = await Product.find().sort({ _id: 1 }).lean();
  await call("patch", "/products/" + p._id, {
    colorVariants: [variants()[0]],
    defaultColor: "white",
    price: 999,
  }).expect(409);
  expect(await Product.find().sort({ _id: 1 }).lean()).toEqual(before);
});

test("related response uses actual product names and one batched sibling query", async () => {
  const p = await create();
  const sibling = p.colorVariants.find((v) => v.productId !== p._id);
  await call("patch", "/products/" + sibling.productId, {
    name: "An independently edited sibling name",
  }).expect(200);
  const spy = jest.spyOn(Product, "find");
  try {
    const r = await call("get", "/products").expect(200);
    expect(spy).toHaveBeenCalledTimes(2); // One page query plus one batched sibling query.
    const related = r.body.data
      .find((d) => d._id === p._id)
      .colorVariants.find((v) => v.productId === sibling.productId);
    expect(related.productName).toBe("An independently edited sibling name");
    expect(related.images).toEqual(sibling.images);
    expect(related.hex).toBe(sibling.hex);
  } finally {
    spy.mockRestore();
  }
});

test("Material is absent on new products, ignored on writes and never copied by duplicate/add-color", async () => {
  const { material, ...body } = payload();
  body.productDetailsDescription =
    "Detailed construction.\nA separate paragraph.";
  const p = await create(body);
  expect(
    (await Product.find().lean()).every((d) => d.material === undefined),
  ).toBe(true);
  expect(p.productDetailsDescription).toBe(body.productDetailsDescription);
  expect(p.productDetails).toEqual(body.productDetails);
  // Simulate a historical stored value only inside this disposable test database.
  await Product.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(p._id) },
    { $set: { material: "Unique legacy fibre information" } },
  );
  const r = await call("patch", "/products/" + p._id, {
    subtitle: "Updated without Material",
    material: "Must never replace legacy text",
  }).expect(200);
  expect(r.body.data.material).toBe("Unique legacy fibre information");
  expect(r.body.data.productDetailsDescription).toBe(
    body.productDetailsDescription,
  );
  expect(r.body.data.productDetails).toEqual(body.productDetails);
  const publicRead = await request(app)
    .get("/api/products/" + p._id)
    .expect(200);
  expect(publicRead.body.data.material).toBe("Unique legacy fibre information");
  const duplicate = await call(
    "post",
    "/products/" + p._id + "/duplicate",
    {},
  ).expect(201);
  expect(duplicate.body.data.material).toBeUndefined();
  expect(
    (await Product.findById(duplicate.body.data._id).lean()).material,
  ).toBeUndefined();
  expect(duplicate.body.data.productDetailsDescription).toBe(
    body.productDetailsDescription,
  );
  expect(duplicate.body.data.productDetails).toEqual(body.productDetails);
  const added = await call("post", "/products/" + p._id + "/colors", {
    name: "Olive",
    slug: "olive",
    hex: "#556633",
    images: [a],
  }).expect(201);
  expect(added.body.data.material).toBeUndefined();
  expect(
    (await Product.findById(added.body.data._id).lean()).material,
  ).toBeUndefined();
  expect((await Product.findById(p._id).lean()).material).toBe(
    "Unique legacy fibre information",
  );
});

test("read-only related productName can round-trip without renaming or rewriting sibling data", async () => {
  const p = await create();
  const own = p.colorVariants.find((v) => v.productId === p._id);
  const sibling = p.colorVariants.find((v) => v.productId !== p._id);
  const before = await Product.findById(sibling.productId).lean();
  const r = await call("patch", "/products/" + p._id, {
    colorVariants: [{ ...own, productName: "Ignored display-only name" }],
  }).expect(200);
  expect(r.body.data.name).toBe(p.name);
  expect(
    r.body.data.colorVariants.find((v) => v.productId === p._id).productName,
  ).toBe(p.name);
  expect(await Product.findById(sibling.productId).lean()).toEqual(before);
});

test("legacy API create accepts but does not persist retired Material", async () => {
  const { colorVariants, defaultColor, ...body } = payload();
  const p = await create({
    ...body,
    images: [a],
    colors: ["White"],
    material: "Ignored legacy input",
  });
  expect(p.material).toBeUndefined();
  expect((await Product.findById(p._id).lean()).material).toBeUndefined();
});

test("media protection includes non-main and archived color galleries", async () => {
  const png = await sharp({
    create: { width: 12, height: 12, channels: 3, background: "#557799" },
  })
    .png()
    .toBuffer();
  const uploaded = await call("post", "/uploads")
    .attach("images", png, {
      filename: "gallery.png",
      contentType: "image/png",
    })
    .expect(201);
  const file = uploaded.body.data[0],
    colors = variants();
  colors[0].images = [file.url];
  const p = await create({ ...payload(), colorVariants: colors });
  await call("delete", "/uploads/" + file.id).expect(409);
  const target = p.colorVariants.find((v) => v.slug === "white");
  await call("delete", "/products/" + target.productId).expect(200);
  await call("delete", "/uploads/" + file.id).expect(409);
  await request(app).get(file.url).expect(200);
});
