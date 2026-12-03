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
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import User from "../src/models/User.js";
import { createApp } from "../src/app.js";
import { resetAdminPassword } from "../src/services/adminPasswordService.js";
import { runResetPassword } from "../scripts/reset-admin-password.js";

const oldPassword = "Old-Test-Password-123";
const newPassword = "New-Test-Password-456";
process.env.JWT_SECRET =
  "isolated-password-reset-tests-with-more-than-32-characters";
process.env.ADMIN_ORIGIN = "http://localhost:5173";
process.env.TMP = resolve(".cache/tmp");
process.env.TEMP = process.env.TMP;
mkdirSync(process.env.TMP, { recursive: true });
let mongo, app, admin;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { downloadDir: resolve(".cache/mongodb") },
    instance: { dbName: "isolated_password_reset_tests" },
  });
  // Never connect using the developer's MONGO_URI.
  await mongoose.connect(mongo.getUri("isolated_password_reset_tests"));
  await User.init();
  app = createApp();
});
beforeEach(async () => {
  await User.deleteMany({}); // Disposable database created above only.
  const passwordHash = await bcrypt.hash(oldPassword, 4);
  [admin] = await User.create([
    {
      name: "Reset Admin",
      email: "reset@example.com",
      role: "admin",
      passwordHash,
    },
    {
      name: "Other Admin",
      email: "other@example.com",
      role: "admin",
      passwordHash,
    },
    {
      name: "Customer",
      email: "customer@example.com",
      role: "customer",
      passwordHash,
    },
  ]);
  // Simulate a legacy account and preserve even fields outside the current schema.
  await User.collection.updateOne(
    { _id: admin._id },
    {
      $unset: { adminSessionVersion: "" },
      $set: { permissions: ["catalog:read", "catalog:write"] },
    },
  );
});
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
const adminLogin = (email = "reset@example.com", password = oldPassword) =>
  request(app)
    .post("/api/admin/auth/login")
    .set("X-Admin-Request", "modimal-dashboard")
    .set("Origin", "http://localhost:5173")
    .send({ email, password });
const bearerLogin = (email = "reset@example.com", password = oldPassword) =>
  request(app).post("/api/auth/login").send({ email, password });
const cookieOf = (response) => response.headers["set-cookie"][0].split(";")[0];
const snapshot = () => User.collection.find({}).sort({ email: 1 }).toArray();

test("reset hashes with bcrypt 12, preserves records/permissions and revokes only the target's cookies and bearer tokens", async () => {
  const before = await snapshot();
  const indexes = await User.collection.listIndexes().toArray();
  const oldAdmin = await adminLogin().expect(200);
  const otherAdmin = await adminLogin("other@example.com").expect(200);
  const oldBearer = (await bearerLogin().expect(200)).body.data.token;
  const customerBearer = (await bearerLogin("customer@example.com").expect(200))
    .body.data.token;
  const legacyBearer = jwt.sign({}, process.env.JWT_SECRET, {
    subject: String(admin._id),
    issuer: "modimal-api",
    audience: "modimal-students",
    expiresIn: "1h",
  });
  await request(app)
    .get("/api/auth/me")
    .auth(legacyBearer, { type: "bearer" })
    .expect(200);
  await resetAdminPassword(" RESET@EXAMPLE.COM ", newPassword, newPassword);
  const after = await snapshot();
  expect(after).toHaveLength(before.length);
  const original = before.find((u) => String(u._id) === String(admin._id));
  const updated = after.find((u) => String(u._id) === String(admin._id));
  const {
    passwordHash: ignoredHash,
    updatedAt: ignoredTime,
    ...originalFields
  } = original;
  const { passwordHash, updatedAt, adminSessionVersion, ...updatedFields } =
    updated;
  expect(updatedFields).toEqual(originalFields);
  expect(adminSessionVersion).toBe(1);
  expect(bcrypt.getRounds(passwordHash)).toBe(12);
  expect(await bcrypt.compare(newPassword, passwordHash)).toBe(true);
  expect(await bcrypt.compare(oldPassword, passwordHash)).toBe(false);
  expect(after.filter((u) => String(u._id) !== String(admin._id))).toEqual(
    before.filter((u) => String(u._id) !== String(admin._id)),
  );
  expect(await User.collection.listIndexes().toArray()).toEqual(indexes);
  expect(JSON.stringify(after)).not.toContain(newPassword);
  await request(app)
    .get("/api/admin/auth/me")
    .set("Cookie", cookieOf(oldAdmin))
    .expect(401);
  for (const token of [oldBearer, legacyBearer])
    await request(app)
      .get("/api/auth/me")
      .auth(token, { type: "bearer" })
      .expect(401);
  await request(app)
    .get("/api/admin/auth/me")
    .set("Cookie", cookieOf(otherAdmin))
    .expect(200);
  await request(app)
    .get("/api/auth/me")
    .auth(customerBearer, { type: "bearer" })
    .expect(200);
  await adminLogin("reset@example.com", oldPassword).expect(401);
  const freshAdmin = await adminLogin("reset@example.com", newPassword).expect(
    200,
  );
  await request(app)
    .get("/api/admin/auth/me")
    .set("Cookie", cookieOf(freshAdmin))
    .expect(200);
  const freshBearer = (
    await bearerLogin("reset@example.com", newPassword).expect(200)
  ).body.data.token;
  await request(app)
    .get("/api/auth/me")
    .auth(freshBearer, { type: "bearer" })
    .expect(200);
});

test.each([
  ["missing@example.com", newPassword, newPassword, 404],
  ["customer@example.com", newPassword, newPassword, 404],
  ["invalid-email", newPassword, newPassword, 400],
  [{ $ne: null }, newPassword, newPassword, 400],
  ["reset@example.com", "short", "short", 400],
  ["reset@example.com", "x".repeat(73), "x".repeat(73), 400],
  ["reset@example.com", "🙂".repeat(19), "🙂".repeat(19), 400],
  ["reset@example.com", newPassword, "different", 400],
])(
  "invalid reset case %# leaves all records unchanged",
  async (email, pass, confirmation, status) => {
    const before = await snapshot();
    await expect(
      resetAdminPassword(email, pass, confirmation),
    ).rejects.toMatchObject({ status });
    expect(await snapshot()).toEqual(before);
  },
);

function cliOptions(extra = {}) {
  return {
    interactive: true,
    args: [],
    prompt: jest.fn().mockResolvedValue(" RESET@EXAMPLE.COM "),
    promptPassword: jest.fn().mockResolvedValue(newPassword),
    validateConfig: jest.fn(),
    connect: jest.fn(),
    disconnect: jest.fn(),
    reset: jest.fn(),
    log: jest.fn(),
    error: jest.fn(),
    ...extra,
  };
}
test("CLI requests two hidden passwords, normalizes email and never logs secrets", async () => {
  const options = cliOptions();
  expect(await runResetPassword(options)).toBe(0);
  expect(options.promptPassword).toHaveBeenCalledTimes(2);
  for (const [config] of options.promptPassword.mock.calls) {
    expect(config.mask).toBe(false);
    expect(config.toggleMask).toBe(false);
  }
  expect(options.reset).toHaveBeenCalledWith(
    "reset@example.com",
    newPassword,
    newPassword,
  );
  expect(options.disconnect).toHaveBeenCalledTimes(1);
  expect(
    JSON.stringify([...options.log.mock.calls, ...options.error.mock.calls]),
  ).not.toContain(newPassword);
});
test.each([
  { interactive: false },
  { args: ["--password=do-not-accept-secrets"] },
  { prompt: jest.fn().mockResolvedValue("invalid") },
  { promptPassword: jest.fn().mockResolvedValue("short") },
  {
    promptPassword: jest
      .fn()
      .mockResolvedValueOnce(newPassword)
      .mockResolvedValueOnce("mismatch"),
  },
  {
    prompt: jest.fn().mockRejectedValue(
      Object.assign(new Error("sensitive prompt failure"), {
        name: "ExitPromptError",
      }),
    ),
  },
])(
  "CLI validation/cancellation case %# does not connect or write",
  async (extra) => {
    const options = cliOptions(extra);
    expect(await runResetPassword(options)).toBe(1);
    expect(options.connect).not.toHaveBeenCalled();
    expect(options.reset).not.toHaveBeenCalled();
    expect(options.disconnect).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(options.error.mock.calls)).not.toContain(
      "sensitive prompt failure",
    );
  },
);
test("CLI suppresses raw database errors and always disconnects", async () => {
  const options = cliOptions({
    reset: jest
      .fn()
      .mockRejectedValue(
        new Error("sensitive database details " + newPassword),
      ),
  });
  expect(await runResetPassword(options)).toBe(1);
  expect(options.log).not.toHaveBeenCalled();
  expect(JSON.stringify(options.error.mock.calls)).not.toContain(newPassword);
  expect(JSON.stringify(options.error.mock.calls)).not.toContain(
    "sensitive database details",
  );
  expect(options.disconnect).toHaveBeenCalledTimes(1);
});
test("actual CLI refuses piped input before any database connection", async () => {
  const failure = await promisify(execFile)(
    process.execPath,
    ["scripts/reset-admin-password.js"],
    {
      env: {
        ...process.env,
        MONGO_URI: "mongodb://127.0.0.1:1/never_connect",
        DOTENV_CONFIG_QUIET: "true",
      },
      timeout: 10000,
    },
  ).catch((e) => e);
  expect(failure.code).toBe(1);
  expect(failure.stderr).toContain("interactive terminal");
  expect(failure.stdout).not.toContain("database.connected");
});
