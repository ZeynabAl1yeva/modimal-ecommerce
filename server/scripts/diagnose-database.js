// Read-only diagnostics. This command never imports models or writes to MongoDB.
import "dotenv/config";
import { configureDns } from "../src/config/dns.js";
import mongoose from "mongoose";
import tls from "node:tls";
import { resolveSrv } from "node:dns/promises";
import { databaseErrorSummary } from "../src/utils/databaseErrors.js";
try {
  configureDns();
} catch {
  process.exit(1);
}
const uri = process.env.MONGO_URI;
function report(value) {
  console.log(JSON.stringify(value));
}
if (!uri) {
  report({ stage: "configuration", status: "FAIL", code: "MONGO_URI_MISSING" });
  process.exit(1);
}
let parsed;
try {
  parsed = new URL(uri);
} catch {
  report({ stage: "configuration", status: "FAIL", code: "MONGO_URI_INVALID" });
  process.exit(1);
}
report({
  stage: "configuration",
  node: process.version,
  openssl: process.versions.openssl,
  mongoose: mongoose.version,
  explicitDatabase: parsed.pathname.length > 1,
  databaseSelection:
    parsed.pathname.length > 1
      ? "URI database"
      : "MongoDB default database: test",
});
const insecure = [
  "tlsAllowInvalidCertificates",
  "tlsAllowInvalidHostnames",
  "tlsInsecure",
];
if (
  insecure.some((k) => parsed.searchParams.get(k) === "true") ||
  parsed.searchParams.get("tls") === "false" ||
  parsed.searchParams.get("ssl") === "false"
) {
  report({
    stage: "configuration",
    status: "FAIL",
    code: "UNSAFE_TLS_CONFIGURATION",
  });
  process.exit(1);
}
if (process.argv.includes("--tls")) {
  if (parsed.protocol !== "mongodb+srv:") {
    report({
      stage: "tls",
      status: "SKIP",
      reason: "TLS shard diagnostic requires an SRV URI",
    });
  } else {
    try {
      const servers = await resolveSrv("_mongodb._tcp." + parsed.hostname);
      await Promise.all(
        servers.map(
          (server) =>
            new Promise((resolve) => {
              let completed = false;
              const finish = (value) => {
                if (completed) return;
                completed = true;
                if (value.status === "FAIL") process.exitCode = 1;
                report({ stage: "tls", host: server.name, ...value });
                socket.destroy();
                resolve();
              };
              const socket = tls.connect({
                host: server.name,
                port: server.port,
                servername: server.name,
                rejectUnauthorized: true,
              });
              socket.setTimeout(7000);
              socket.once("secureConnect", () =>
                finish({
                  status: "PASS",
                  authorized: socket.authorized,
                  protocol: socket.getProtocol(),
                }),
              );
              socket.once("error", (error) =>
                finish({ status: "FAIL", error: databaseErrorSummary(error) }),
              );
              socket.once("timeout", () =>
                finish({ status: "FAIL", code: "TLS_TIMEOUT" }),
              );
            }),
        ),
      );
    } catch (error) {
      process.exitCode = 1;
      report({
        stage: "dns",
        status: "FAIL",
        error: databaseErrorSummary(error),
      });
    }
  }
}
const client = new mongoose.mongo.MongoClient(uri, {
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 5000,
  socketTimeoutMS: 10000,
  waitQueueTimeoutMS: 5000,
});
try {
  await client.connect();
  await client.db().command({ ping: 1 }, { maxTimeMS: 2000 });
  report({ stage: "authenticated-ping", status: "PASS" });
  // Actual database reads verify selected database permissions without printing records.
  for (const name of ["products", "categories", "collections", "users"]) {
    await client
      .db()
      .collection(name)
      .findOne({}, { projection: { _id: 1 }, maxTimeMS: 3000 });
    report({ stage: "read", collection: name, status: "PASS" });
  }
} catch (error) {
  report({
    stage: "database",
    status: "FAIL",
    error: databaseErrorSummary(error),
  });
  process.exitCode = 1;
} finally {
  await client.close();
}
