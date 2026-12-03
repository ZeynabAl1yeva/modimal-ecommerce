// Isolated browser QA harness. Never connects to MONGO_URI or seeds Atlas.
import { MongoMemoryServer } from "mongodb-memory-server";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { createApp } from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";
import { seedData } from "../scripts/seed.js";
import User from "../src/models/User.js";
if (process.env.NODE_ENV !== "test")
  throw new Error("Only run this harness with NODE_ENV=test");
delete process.env.MONGO_URI;
process.env.JWT_SECRET = randomBytes(48).toString("hex");
process.env.ADMIN_ORIGIN = "http://localhost:5173";
process.env.TEST_SEED_DIR = resolve("tests/fixtures");
process.env.TEST_MEDIA_ROOT = resolve(".cache/qa-images");
process.env.MONGOMS_DOWNLOAD_DIR = resolve(".cache/mongodb");
process.env.TMP = resolve(".cache/qa-tmp");
process.env.TEMP = process.env.TMP;
mkdirSync(process.env.TMP, { recursive: true });
mkdirSync(process.env.TEST_MEDIA_ROOT, { recursive: true });
const mongo = await MongoMemoryServer.create({
  binary: { downloadDir: process.env.MONGOMS_DOWNLOAD_DIR },
  instance: { dbName: "modimal_browser_qa" },
});
await connectDatabase(mongo.getUri());
await seedData();
const email = "browser-qa@example.com",
  password = randomBytes(20).toString("hex");
await User.create({
  name: "Catalog QA",
  email,
  passwordHash: await bcrypt.hash(password, 4),
  role: "admin",
});
const server = createApp().listen(5001, "127.0.0.1", () =>
  console.log("Isolated QA backend on http://127.0.0.1:5001"),
);
writeFileSync(".cache/qa-session.json", JSON.stringify({ email, password }));
async function stop() {
  await new Promise((r) => server.close(r));
  await mongoose.disconnect();
  await mongo.stop();
  try {
    unlinkSync(".cache/qa-session.json");
  } catch {}
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
