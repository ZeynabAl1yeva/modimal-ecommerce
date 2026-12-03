import { spawn } from "node:child_process";
import { createServer } from "node:net";
import {
  beforeAll,
  afterAll,
  afterEach,
  test,
  expect,
  jest,
} from "@jest/globals";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import jwt from "jsonwebtoken";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createApp } from "../src/app.js";
import { connectDatabase, checkDatabaseReady } from "../src/config/database.js";
import {
  databaseFailure,
  databaseErrorSummary,
} from "../src/utils/databaseErrors.js";
import User from "../src/models/User.js";
import Product from "../src/models/Product.js";
process.env.JWT_SECRET =
  "isolated-outage-test-secret-more-than-thirty-two-characters";
const cache = resolve(".cache/mongodb"),
  temp = resolve(".cache/tmp");
mkdirSync(temp, { recursive: true });
process.env.TMP = temp;
process.env.TEMP = temp;
let mongo, app, cookie;
const paths = [
  "/api/admin/dashboard/stats",
  "/api/admin/products?sort=newest&limit=5",
  "/api/admin/categories?limit=100&page=1",
  "/api/admin/collections?limit=100&page=1",
];
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { downloadDir: cache },
    instance: { dbName: "isolated_outage_test" },
  });
  await connectDatabase(mongo.getUri());
  await User.init();
  const user = await User.create({
    name: "Outage Test Admin",
    email: "outage@example.com",
    passwordHash: "not-a-login-credential",
    role: "admin",
  });
  const token = jwt.sign(
    { version: 0, csrf: "a".repeat(64) },
    process.env.JWT_SECRET,
    {
      subject: String(user._id),
      issuer: "modimal-api",
      audience: "modimal-admin",
      expiresIn: "1h",
    },
  );
  cookie = "modimal_admin=" + token;
  app = createApp();
});
afterEach(() => jest.restoreAllMocks());
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
test.each(paths)(
  "affected endpoint works with a ready database: %s",
  async (path) => {
    const r = await request(app).get(path).set("Cookie", cookie).expect(200);
    expect(r.body.success).toBe(true);
  },
);
test("health is liveness and readiness verifies an authenticated command", async () => {
  await request(app).get("/api/health").expect(200);
  const command = jest.spyOn(mongoose.connection.db, "command");
  await request(app).get("/api/ready").expect(200);
  expect(command).toHaveBeenCalledWith({ ping: 1 }, { maxTimeMS: 2000 });
});
test("database failure after readiness passes becomes 503 with safe logging", async () => {
  const error = new mongoose.mongo.MongoNetworkError(
    "TLSV1_ALERT_INTERNAL_ERROR mongodb+srv://secret-user:secret-password@private-host/database",
  );
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  jest
    .spyOn(User, "findById")
    .mockReturnValue({ select: () => Promise.reject(error) });
  const r = await request(app).get(paths[0]).set("Cookie", cookie).expect(503);
  expect(r.body.code).toBe("DB_UNAVAILABLE");
  expect(r.headers["retry-after"]).toBe("3");
  expect(r.body.requestId).toBe(r.headers["x-request-id"]);
  expect(JSON.stringify(r.body)).not.toMatch(
    /secret-password|private-host|TLSV1/,
  );
  const logged = log.mock.calls.map((c) => c.join("")).join("");
  expect(logged).toContain("TLSV1_ALERT_INTERNAL_ERROR");
  expect(logged).not.toContain("secret-password");
  expect(logged).not.toContain("private-host");
});
test("controller network errors also map to 503; programming failures remain 500", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  const query = jest
    .spyOn(Product, "countDocuments")
    .mockRejectedValue(new mongoose.mongo.MongoNetworkError("connection lost"));
  await request(app).get(paths[0]).set("Cookie", cookie).expect(503);
  query.mockRejectedValue(
    new TypeError("unexpected application bug with sensitive context"),
  );
  const r = await request(app).get(paths[0]).set("Cookie", cookie).expect(500);
  expect(r.body.code).toBe("INTERNAL_ERROR");
  expect(r.body.message).toBe("Internal server error");
});
test("readiness probe failure is not reported as ready", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest
    .spyOn(mongoose.connection.db, "command")
    .mockRejectedValue(new mongoose.mongo.MongoNetworkError("connection lost"));
  await request(app).get("/api/ready").expect(503);
});
test("startup retries are bounded and do not relax TLS", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  const connect = jest
    .spyOn(mongoose, "connect")
    .mockRejectedValue(
      new mongoose.mongo.MongoNetworkError("TLSV1_ALERT_INTERNAL_ERROR"),
    );
  jest.spyOn(mongoose, "disconnect").mockResolvedValue();
  await expect(
    connectDatabase("mongodb://127.0.0.1:1/not-used", {
      attempts: 3,
      retryDelayMS: 0,
    }),
  ).rejects.toThrow();
  expect(connect).toHaveBeenCalledTimes(3);
  for (const [, options] of connect.mock.calls) {
    expect(options.serverSelectionTimeoutMS).toBe(5000);
    expect(options).not.toHaveProperty("tlsAllowInvalidCertificates");
    expect(options).not.toHaveProperty("tlsInsecure");
  }
});
test("authentication failures are not retried as transient startup outages", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  const error = Object.assign(new Error("authentication failed"), {
    name: "MongoServerError",
    code: 18,
  });
  const connect = jest.spyOn(mongoose, "connect").mockRejectedValue(error);
  jest.spyOn(mongoose, "disconnect").mockResolvedValue();
  await expect(
    connectDatabase("mongodb://127.0.0.1:1/not-used", {
      attempts: 3,
      retryDelayMS: 0,
    }),
  ).rejects.toThrow();
  expect(connect).toHaveBeenCalledTimes(1);
});
test("readiness concurrent requests share one probe", async () => {
  // Force a fresh probe, then hold it while other checks join it.
  let release;
  const pending = new Promise((r) => {
    release = r;
  });
  const command = jest
    .spyOn(mongoose.connection.db, "command")
    .mockReturnValue(pending);
  const first = checkDatabaseReady({ force: true });
  const second = checkDatabaseReady({ force: true });
  expect(command).toHaveBeenCalledTimes(1);
  release({ ok: 1 });
  await Promise.all([first, second]);
});
test("disconnection fast-fails all affected endpoints, then recovery resumes without restarting Express", async () => {
  await mongoose.disconnect();
  const lookup = jest.spyOn(User, "findById");
  jest.spyOn(console, "error").mockImplementation(() => {});
  for (const path of paths) {
    const r = await request(app).get(path).set("Cookie", cookie).expect(503);
    expect(r.body.code).toBe("DB_UNAVAILABLE");
  }
  expect(lookup).not.toHaveBeenCalled();
  await request(app).get("/api/health").expect(200);
  await request(app).get("/api/ready").expect(503);
  await connectDatabase(mongo.getUri());
  await request(app).get("/api/ready").expect(200);
  await request(app).get(paths[0]).set("Cookie", cookie).expect(200);
});
test("only genuine availability errors are classified as outages", () => {
  expect(
    databaseFailure(
      new mongoose.mongo.MongoServerError({ message: "bad query", code: 2 }),
    ),
  ).toBeNull();
  expect(
    databaseFailure(
      new mongoose.mongo.MongoServerError({
        message: "duplicate",
        code: 11000,
      }),
    ),
  ).toBeNull();
  expect(
    databaseFailure(
      Object.assign(new Error("query buffering timed out"), {
        name: "MongooseError",
      }),
    ),
  ).toBe("DB_UNAVAILABLE");
  expect(
    databaseErrorSummary(new Error("password=private JWT_SECRET=hidden")),
  ).toEqual({ names: ["Error"], codes: [], signals: [] });
});

test("failed startup never accepts HTTP and exits after bounded connection attempts", async () => {
  const reservation = createServer();
  await new Promise((r) => reservation.listen(0, "127.0.0.1", r));
  const port = reservation.address().port;
  await new Promise((r) => reservation.close(r));
  const child = spawn(process.execPath, ["src/server.js"], {
    cwd: resolve("."),
    env: {
      ...process.env,
      MONGO_URI:
        "mongodb://fake-user:fake-password@127.0.0.1:1/isolated_startup",
      PORT: String(port),
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let stderr = "";
  child.stderr.on("data", (d) => {
    stderr += d;
  });
  const closed = new Promise((r) => child.once("close", r));
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("No connection failure logged")),
        10000,
      );
      child.stderr.on("data", () => {
        if (stderr.includes("database.connect_failed")) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.once("error", reject);
    });
    await expect(
      fetch("http://127.0.0.1:" + port + "/api/health"),
    ).rejects.toThrow();
    expect(await closed).toBe(1);
    expect(stderr.match(/database.connect_failed/g)).toHaveLength(3);
    expect(stderr).toContain("server.startup_failed");
    expect(stderr).not.toContain("fake-password");
  } finally {
    if (child.exitCode === null) child.kill();
  }
});
