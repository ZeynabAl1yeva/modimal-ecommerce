import {
  beforeAll,
  beforeEach,
  afterAll,
  test,
  expect,
  jest,
} from "@jest/globals";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";
import { sessionPolicy } from "../src/services/adminSessions.js";
import { resetAdminPassword } from "../src/services/adminPasswordService.js";
import User from "../src/models/User.js";
import AdminSession from "../src/models/AdminSession.js";
import Product from "../src/models/Product.js";
import { createColorProducts } from "../src/services/productGroups.js";
process.env.JWT_SECRET =
  "persistent-session-isolated-tests-secret-at-least-32-chars";
process.env.TMP = resolve(".cache/tmp");
process.env.TEMP = process.env.TMP;
mkdirSync(process.env.TMP, { recursive: true });
let mongo, app, user;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { downloadDir: resolve(".cache/mongodb") },
    instance: { dbName: "isolated_persistent_auth" },
  });
  await connectDatabase(mongo.getUri("isolated_persistent_auth"));
  await Promise.all([User.init(), AdminSession.init()]);
});
beforeEach(async () => {
  await User.deleteMany({});
  await AdminSession.deleteMany({});
  user = await User.create({
    name: "Persistent Admin",
    email: "persistent@example.com",
    role: "admin",
    passwordHash: await bcrypt.hash("OriginalPassword123", 4),
  });
  app = createApp();
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
const login = () =>
  request(app)
    .post("/api/admin/auth/login")
    .set("X-Admin-Request", "modimal-dashboard")
    .send({ email: user.email, password: "OriginalPassword123" });
const cookie = (r) => r.headers["set-cookie"][0].split(";")[0];
const me = (c) => request(app).get("/api/admin/auth/me").set("Cookie", c);
test("session survives reconnect and a new backend app using the same signing secret", async () => {
  const r = await login().expect(200);
  expect(r.headers["set-cookie"][0]).toMatch(/Expires=/);
  expect(r.headers["set-cookie"][0]).toMatch(/HttpOnly/);
  const token = jwt.decode(cookie(r).split("=")[1]);
  expect(await AdminSession.exists({ _id: token.sid })).not.toBeNull();
  await mongoose.disconnect();
  await connectDatabase(mongo.getUri("isolated_persistent_auth"));
  app = createApp();
  const restored = await me(cookie(r)).expect(200);
  expect(restored.body.data.csrfToken).toBe(r.body.data.csrfToken);
  expect(restored.body.data.user.email).toBe(user.email);
  expect(JSON.stringify(restored.body)).not.toContain(token.sid);
});
test("rolling renewal extends idle expiration but never crosses the absolute deadline", async () => {
  const r = await login().expect(200);
  const sid = jwt.decode(cookie(r).split("=")[1]).sid;
  const absolute = new Date(Date.now() + 60000);
  await AdminSession.updateOne(
    { _id: sid },
    {
      $set: {
        expiresAt: new Date(Date.now() + 10000),
        absoluteExpiresAt: absolute,
      },
    },
  );
  const renewed = await me(cookie(r)).expect(200);
  expect(renewed.body.data.expiresAt).toBe(absolute.getTime());
  expect(renewed.headers["set-cookie"][0]).toMatch(/Max-Age=59/);
  expect(renewed.body.data.csrfToken).toBe(r.body.data.csrfToken);
});
test("expired or deleted persistent sessions are rejected even with a valid signature", async () => {
  const r = await login().expect(200);
  const sid = jwt.decode(cookie(r).split("=")[1]).sid;
  await AdminSession.updateOne(
    { _id: sid },
    { $set: { expiresAt: new Date(Date.now() - 1000) } },
  );
  await me(cookie(r)).expect(401);
  await AdminSession.deleteMany({});
  await me(cookie(r)).expect(401);
});
test("temporary session-store failure returns 503 without clearing the cookie and recovery works", async () => {
  const r = await login().expect(200);
  const spy = jest.spyOn(AdminSession, "findOne").mockRejectedValueOnce(
    Object.assign(new Error("isolated network failure"), {
      name: "MongoNetworkError",
    }),
  );
  const unavailable = await me(cookie(r)).expect(503);
  expect(unavailable.headers["set-cookie"]).toBeUndefined();
  spy.mockRestore();
  await me(cookie(r)).expect(200);
});
test("logout deletes server sessions and password reset invalidates previous sessions", async () => {
  const r = await login().expect(200);
  await request(app)
    .post("/api/admin/auth/logout")
    .set("Cookie", cookie(r))
    .set("X-CSRF-Token", r.body.data.csrfToken)
    .send({})
    .expect(200);
  expect(await AdminSession.countDocuments({ userId: user._id })).toBe(0);
  await me(cookie(r)).expect(401);
  const fresh = await login().expect(200);
  await resetAdminPassword(
    user.email,
    "ReplacementPassword123",
    "ReplacementPassword123",
  );
  await me(cookie(fresh)).expect(401);
});
test("deactivation revokes sessions permanently even after reactivation", async () => {
  const r = await login().expect(200);
  await User.updateOne({ _id: user._id }, { $set: { isActive: false } });
  await me(cookie(r)).expect(401);
  await login().expect(401);
  await User.updateOne({ _id: user._id }, { $set: { isActive: true } });
  await me(cookie(r)).expect(401);
});
test("saving deactivation increments a hidden existing session version without overwriting it", async () => {
  await User.updateOne({ _id: user._id }, { $set: { adminSessionVersion: 4 } });
  const r = await login().expect(200);
  const account = await User.findById(user._id);
  expect(account.adminSessionVersion).toBeUndefined();
  account.isActive = false;
  await account.save();
  expect(
    (await User.findById(user._id).select("+adminSessionVersion"))
      .adminSessionVersion,
  ).toBe(5);
  await User.updateOne({ _id: user._id }, { $set: { isActive: true } });
  await me(cookie(r)).expect(401);
});

test("production lifetimes are independent and cookies require HTTPS", async () => {
  const previous = process.env.NODE_ENV;
  const development = await login().expect(200);
  try {
    process.env.NODE_ENV = "production";
    await me(cookie(development)).expect(401);
    expect(sessionPolicy().lifetime).toBe(7 * 86400000);
    const r = await login().expect(200);
    expect(r.headers["set-cookie"][0]).toContain("Secure");
    expect(r.body.data.expiresAt - Date.now()).toBeLessThanOrEqual(
      7 * 86400000,
    );
  } finally {
    process.env.NODE_ENV = previous;
  }
});

test("standalone MongoDB rejects multi-document generation without partial writes", async () => {
  const before = await Product.countDocuments();
  const variant = (slug) => ({
    name: slug,
    slug,
    hex: "#000000",
    images: ["/images/test.webp"],
  });
  await expect(
    createColorProducts({
      name: "Transaction Test",
      slug: "transaction-test",
      defaultColor: "black",
      colorVariants: [variant("black"), variant("cream")],
    }),
  ).rejects.toMatchObject({ status: 503 });
  expect(await Product.countDocuments()).toBe(before);
});
