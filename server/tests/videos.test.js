import MediaAsset from "../src/models/MediaAsset.js";
import Bundle from "../src/models/Bundle.js";
import { readdir, rm, mkdir } from "node:fs/promises";
import { sep } from "node:path";
import {
  beforeAll,
  beforeEach,
  afterAll,
  test,
  expect,
  jest,
} from "@jest/globals";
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
process.env.TEST_VIDEO_ROOT = resolve(".cache/isolated-video-files");
process.env.TEST_MEDIA_ROOT = resolve(".cache/isolated-video-images");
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
    replSet: { count: 1, dbName: "isolated_video_tests" },
  });
  await connectDatabase(mongo.getUri("isolated_video_tests"));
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
  if (mongoose.connection.name !== "isolated_video_tests")
    throw new Error("Unsafe test database");
  await Product.deleteMany({});
  await Bundle.deleteMany({});
  await MediaAsset.deleteMany({});
  delete process.env.MAX_VIDEO_SIZE_MB;
  for (const dir of [
    process.env.TEST_VIDEO_ROOT,
    process.env.TEST_MEDIA_ROOT,
  ]) {
    if (!dir.startsWith(resolve(".cache") + sep))
      throw new Error("Unsafe media directory");
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
  }
});
afterAll(async () => {
  for (const dir of [process.env.TEST_VIDEO_ROOT, process.env.TEST_MEDIA_ROOT])
    if (dir.startsWith(resolve(".cache") + sep))
      await rm(dir, { recursive: true, force: true });
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

const fixture = readFileSync("tests/fixtures/browser-video.mp4");
const upload = (
  published = true,
  buffer = fixture,
  filename = "original-lookbook.mp4",
  mime = "video/mp4",
) =>
  call("post", "/uploads/videos")
    .field("hint", "summer")
    .field("isPublished", String(published))
    .attach("videos", buffer, { filename, contentType: mime });
const video = async (published = true) =>
  (await upload(published).expect(201)).body.data[0];
const binary = (res, callback) => {
  const chunks = [];
  res.on("data", (chunk) => chunks.push(chunk));
  res.on("end", () => callback(null, Buffer.concat(chunks)));
};
async function assertNoFiles() {
  expect(await MediaAsset.countDocuments()).toBe(0);
  expect(
    (await readdir(process.env.TEST_VIDEO_ROOT)).filter((n) =>
      n.endsWith(".mp4"),
    ),
  ).toEqual([]);
  expect(
    await readdir(process.env.TEST_VIDEO_ROOT + "/.tmp").catch(() => []),
  ).toEqual([]);
}
test("valid H.264/AAC MP4 uploads with persistent metadata, safe names and explicit publication", async () => {
  const uploaded = await video();
  expect(uploaded).toMatchObject({
    originalFilename: "original-lookbook.mp4",
    mediaType: "video",
    mimeType: "video/mp4",
    size: fixture.length,
    isPublished: true,
    width: 320,
    height: 240,
    codecs: ["avc1.64000d", "mp4a.40.2"],
    status: "ready",
  });
  expect(uploaded.duration).toBeGreaterThan(2);
  expect(uploaded.id).toMatch(/^upload-summer-[a-f0-9-]{36}\.mp4$/);
  expect(uploaded.url).toBe("/videos/" + uploaded.id);
  expect(uploaded).not.toHaveProperty("path");
  expect((await MediaAsset.findById(uploaded.id)).originalFilename).toBe(
    uploaded.originalFilename,
  );
  expect(await readdir(process.env.TEST_VIDEO_ROOT + "/.tmp")).toEqual([]);
});
test("public stream uses video/mp4, range headers, nosniff, permitted CORS and exact file bytes", async () => {
  const uploaded = await video();
  const full = await request(app)
    .get(uploaded.url)
    .set("Origin", "http://localhost:5500")
    .buffer(true)
    .parse(binary)
    .expect(200);
  expect(full.headers["content-type"]).toMatch(/^video\/mp4/);
  expect(full.headers["accept-ranges"]).toBe("bytes");
  expect(full.headers["x-content-type-options"]).toBe("nosniff");
  expect(full.headers["access-control-allow-origin"]).toBe(
    "http://localhost:5500",
  );
  expect(full.body).toEqual(fixture);
  const range = await request(app)
    .get(uploaded.url)
    .set("Range", "bytes=10-29")
    .buffer(true)
    .parse(binary)
    .expect(206);
  expect(range.headers["content-range"]).toBe(`bytes 10-29/${fixture.length}`);
  expect(range.body).toEqual(fixture.subarray(10, 30));
  const suffix = await request(app)
    .get(uploaded.url)
    .set("Range", "bytes=-16")
    .buffer(true)
    .parse(binary)
    .expect(206);
  expect(suffix.body).toEqual(fixture.subarray(-16));
  const head = await request(app).head(uploaded.url).expect(200);
  expect(Number(head.headers["content-length"])).toBe(fixture.length);
  expect(head.text).toBeUndefined();
});
test.each([
  "bytes=999999999-",
  "bytes=12-2",
  "bytes=-0",
  "bytes=-",
  "bytes=0-1,4-5",
  "nonsense",
])("invalid range %s returns 416", async (range) => {
  const uploaded = await video();
  const response = await request(app)
    .get(uploaded.url)
    .set("Range", range)
    .expect(416);
  expect(response.headers["content-range"]).toBe(`bytes */${fixture.length}`);
});
test("private videos cannot be fetched publicly but authorized preview supports seeking and publication", async () => {
  const uploaded = await video(false);
  await request(app).get(uploaded.url).expect(404);
  await request(app).get(uploaded.previewUrl).expect(401);
  await call("get", "/uploads/" + uploaded.id + "/preview")
    .set("Range", "bytes=0-15")
    .expect(206);
  await call("patch", "/uploads/" + uploaded.id, { isPublished: true }).expect(
    200,
  );
  await request(app).head(uploaded.url).expect(200);
  await call("patch", "/uploads/" + uploaded.id, { isPublished: false }).expect(
    200,
  );
  await request(app).head(uploaded.url).expect(404);
});
test.each([
  ["video.mp4", "application/octet-stream"],
  ["video.exe", "video/mp4"],
  ["video.mov", "video/mp4"],
])(
  "extension/MIME mismatch %s %s is rejected before storage",
  async (name, mime) => {
    await upload(true, fixture, name, mime).expect(400);
    await assertNoFiles();
  },
);
test.each([
  Buffer.from("MZ executable disguised as MP4"),
  Buffer.from("<script>alert(1)</script>"),
  fixture.subarray(0, fixture.length - 10),
])("invalid/truncated bytes are rejected", async (buffer) => {
  await upload(true, buffer).expect(400);
  await assertNoFiles();
});
test("sample corruption, spoofed box sizes and suspicious trailing executable bytes are rejected", async () => {
  const corrupt = Buffer.from(fixture);
  const mdat = corrupt.indexOf(Buffer.from("mdat"));
  corrupt.writeUInt32BE(0xffffffff, mdat + 4);
  await upload(true, corrupt).expect(400);
  await assertNoFiles();
  const broken = Buffer.from(fixture);
  broken.writeUInt32BE(0xffffffff, 0);
  await upload(true, broken).expect(400);
  await assertNoFiles();
  await upload(true, Buffer.concat([fixture, Buffer.from("MZbadexe")])).expect(
    400,
  );
  await assertNoFiles();
});
test("configured file limit returns 413 and removes partial uploads", async () => {
  process.env.MAX_VIDEO_SIZE_MB = "1";
  expect((await call("get", "/uploads/config")).body.data.maxVideoSizeMB).toBe(
    1,
  );
  await upload(
    true,
    Buffer.concat([fixture, Buffer.alloc(1024 * 1024)]),
  ).expect(413);
  await assertNoFiles();
});
test("a failing multipart batch rolls back every staged file and metadata record", async () => {
  await call("post", "/uploads/videos")
    .field("isPublished", "true")
    .attach("videos", fixture, {
      filename: "good.mp4",
      contentType: "video/mp4",
    })
    .attach("videos", Buffer.from("bad"), {
      filename: "bad.mp4",
      contentType: "video/mp4",
    })
    .expect(400);
  await assertNoFiles();
  await upload("invalid").expect(400);
  await assertNoFiles();
  await call("post", "/uploads/videos")
    .field("unexpected", "value")
    .attach("videos", fixture, {
      filename: "good.mp4",
      contentType: "video/mp4",
    })
    .expect(400);
  await assertNoFiles();
});
test("upload/delete/publication retain administrator, role and CSRF checks", async () => {
  await request(app)
    .post("/api/admin/uploads/videos")
    .attach("videos", fixture, {
      filename: "test.mp4",
      contentType: "video/mp4",
    })
    .expect(401);
  await request(app)
    .post("/api/admin/uploads/videos")
    .set("Cookie", cookie)
    .attach("videos", fixture, {
      filename: "test.mp4",
      contentType: "video/mp4",
    })
    .expect(403);
  const uploaded = await video();
  await request(app)
    .delete("/api/admin/uploads/" + uploaded.id)
    .expect(401);
  await request(app)
    .patch("/api/admin/uploads/" + uploaded.id)
    .set("Cookie", cookie)
    .send({ isPublished: false })
    .expect(403);
});
test("library can search original filenames and filter video/image/all media", async () => {
  const uploaded = await video(false);
  const result = await call(
    "get",
    "/uploads?type=video&search=lookbook",
  ).expect(200);
  expect(result.body.data[0]).toMatchObject({
    id: uploaded.id,
    originalFilename: "original-lookbook.mp4",
    isPublished: false,
    referenced: false,
  });
  expect((await call("get", "/uploads?type=image")).body.data).toEqual([]);
  expect((await call("get", "/uploads?type=all")).body.pagination.total).toBe(
    1,
  );
  await call("get", "/uploads?type=unknown").expect(400);
});
test("product videos are optional, ordered, independent of images and rejected unless published and managed", async () => {
  const a = await video(),
    b = await video(),
    privateVideo = await video(false);
  const p = await create({ videos: [a.url, b.url] });
  expect(p.videos).toEqual([a.url, b.url]);
  expect(p.images).toEqual(colors[0].images);
  const edited = (
    await call("patch", "/products/" + p._id, {
      videos: [b.url, a.url],
    }).expect(200)
  ).body.data;
  expect(edited.videos).toEqual([b.url, a.url]);
  expect(edited.images).toEqual(p.images);
  await call("patch", "/products/" + p._id, {
    videos: [privateVideo.url],
  }).expect(400);
  await call("patch", "/products/" + p._id, {
    videos: ["https://example.com/test.mp4"],
  }).expect(400);
  await call("patch", "/products/" + p._id, { videos: [a.url, a.url] }).expect(
    400,
  );
  await call("patch", "/products/" + p._id, { images: [a.url] }).expect(400);
  const fresh = await create();
  expect(fresh.videos).toEqual([]);
  await Product.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(fresh._id) },
    { $unset: { videos: "" } },
  );
  expect(
    (await request(app).get("/api/products/" + fresh._id)).body.data.videos,
  ).toEqual([]);
});
test("color edits, duplication, add-color and related summaries preserve independent videos", async () => {
  const a = await video(),
    b = await video();
  const p = await create({ videos: [a.url] }, 2);
  const sibling = p.colorVariants.find((v) => v.productId !== p._id);
  await call("patch", "/products/" + p._id, { videos: [b.url] }).expect(200);
  expect((await Product.findById(sibling.productId)).videos).toEqual([a.url]);
  const detail = (await request(app).get("/api/products/" + p._id)).body.data;
  expect(
    detail.colorVariants.find((v) => v.productId === sibling.productId).videos,
  ).toEqual([a.url]);
  const duplicate = (
    await call("post", "/products/" + p._id + "/duplicate").expect(201)
  ).body.data;
  expect(duplicate.videos).toEqual([b.url]);
  const added = (
    await call("post", "/products/" + p._id + "/colors", {
      name: "Green",
      slug: "green",
      hex: "#00FF00",
      images: base.images,
    }).expect(201)
  ).body.data;
  expect(added.videos).toEqual([b.url]);
  await call("patch", "/products/" + p._id, { videos: [] }).expect(200);
  expect((await Product.findById(duplicate._id)).videos).toEqual([b.url]);
});
test("public product lists/category/collection and bundle nested products include videos without recursion", async () => {
  const a = await video(),
    p = await create({ videos: [a.url] }),
    q = await create();
  for (const path of [
    "/api/products",
    "/api/categories/" + base.category,
    "/api/collections/essentials",
  ]) {
    const response = await request(app).get(path).expect(200);
    const products = Array.isArray(response.body.data)
      ? response.body.data
      : response.body.data.products;
    expect(products.find((product) => product._id === p._id).videos).toEqual([
      a.url,
    ]);
  }
  await Bundle.createIndexes();
  const bundle = (
    await call("post", "/bundles", {
      name: "Video Set",
      slug: "video-set",
      description: "Test",
      images: base.images,
      videos: [a.url],
      products: [
        { productId: p._id, quantity: 1 },
        { productId: q._id, quantity: 1 },
      ],
      price: 200,
      isActive: true,
    }).expect(201)
  ).body.data;
  const detail = (await request(app).get("/api/bundles/" + bundle._id)).body
    .data;
  expect(detail.videos).toEqual([a.url]);
  expect(detail.products[0].product.videos).toEqual([a.url]);
  expect(detail.products[0].product.bundles).toBeUndefined();
});
test("referenced videos cannot be deleted or unpublished, including archived Product references", async () => {
  const a = await video(),
    p = await create({ videos: [a.url] });
  await call("delete", "/uploads/" + a.id).expect(409);
  await call("patch", "/uploads/" + a.id, { isPublished: false }).expect(409);
  await call("delete", "/products/" + p._id).expect(200);
  await call("delete", "/uploads/" + a.id).expect(409);
  await Product.deleteOne({ _id: p._id });
  await call("delete", "/uploads/" + a.id).expect(200);
  await request(app).get(a.url).expect(404);
  expect(await MediaAsset.findById(a.id)).toBeNull();
});
test("category, collection and nested-day videos are manageable and protected as references", async () => {
  const a = await video();
  const category = await Category.findOne({ slug: base.category });
  await call("patch", "/categories/" + category._id, {
    videos: [a.url],
  }).expect(200);
  expect(
    (await request(app).get("/api/categories/" + base.category)).body.data
      .category.videos,
  ).toEqual([a.url]);
  await call("delete", "/uploads/" + a.id).expect(409);
  await call("patch", "/categories/" + category._id, { videos: [] }).expect(
    200,
  );
  const collection = (
    await call("post", "/collections", {
      name: "Video Days",
      slug: "video-days",
      description: "Test",
      image: "",
      videos: [a.url],
      items: [{ name: "Day", slug: "day", videos: [a.url] }],
    }).expect(201)
  ).body.data;
  expect(
    (await request(app).get("/api/collections/video-days")).body.data.collection
      .items[0].videos,
  ).toEqual([a.url]);
  await call("delete", "/uploads/" + a.id).expect(409);
  await call("delete", "/collections/" + collection._id).expect(200);
  await call("delete", "/uploads/" + a.id).expect(200);
});
test("public paths reject private temporary files, traversal, missing files and unregistered disk files", async () => {
  await request(app)
    .get("/videos/upload-no-record-00000000-0000-0000-0000-000000000000.mp4")
    .expect(404);
  await request(app).get("/videos/.tmp/file.part").expect(404);
  await request(app).get("/videos/%2e%2e%2f.env").expect(404);
  await call("delete", "/uploads/not-managed.mp4").expect(400);
  const a = await video();
  await rm(process.env.TEST_VIDEO_ROOT + "/" + a.id);
  await request(app).get(a.url).expect(404);
});
test("stored video remains readable by a newly created app and original Unicode filename is preserved", async () => {
  const uploaded = (await upload(true, fixture, "yay-çəkiliş.mp4").expect(201))
    .body.data[0];
  expect(uploaded.originalFilename).toBe("yay-çəkiliş.mp4");
  await request(createApp())
    .get(uploaded.url)
    .set("Range", "bytes=0-7")
    .expect(206);
});
test("unsupported MP4 codec and excessive multipart file counts are rejected without residue", async () => {
  const unsupported = Buffer.from(fixture),
    index = unsupported.indexOf(Buffer.from("avc1"), 128);
  unsupported.write("hev1", index, "ascii");
  await upload(true, unsupported).expect(400);
  await assertNoFiles();
  const callBatch = call("post", "/uploads/videos");
  for (let i = 0; i < 5; i++)
    callBatch.attach("videos", fixture, {
      filename: `test${i}.mp4`,
      contentType: "video/mp4",
    });
  await callBatch.expect(400);
  await assertNoFiles();
});
test("metadata write failure rolls back newly copied files and staged uploads", async () => {
  const mock = jest
    .spyOn(MediaAsset, "insertMany")
    .mockRejectedValueOnce(new Error("private database detail"));
  try {
    const response = await upload().expect(500);
    expect(response.body.message).toBe("Internal server error");
    await assertNoFiles();
  } finally {
    mock.mockRestore();
  }
});
