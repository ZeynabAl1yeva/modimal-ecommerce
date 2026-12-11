import { logEvent } from "./utils/logger.js";
import { databaseFailure } from "./utils/databaseErrors.js";
import "dotenv/config";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/database.js";
import { validateEnvironment } from "./config/environment.js";
import { configureDns } from "./config/dns.js";
let server;
try {
  configureDns();
  validateEnvironment();
  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT must be an integer between 1 and 65535");
  await connectDatabase(undefined, { attempts: 3 });
  await new Promise((resolve, reject) => {
    server = createApp().listen(port, resolve);
    server.once("error", reject);
  });
  console.log("Modimal API: http://localhost:" + port + "/api/docs");
} catch (error) {
  logEvent("error", "server.startup_failed", {
    code: databaseFailure(error) || "STARTUP_FAILED",
    error,
  });
  console.error(
    error.code === "EADDRINUSE"
      ? "PORT is already in use; stop the other server or set a different PORT."
      : error.message.startsWith("Set ") ||
          error.message.startsWith("PORT") ||
          error.message.startsWith("DNS_SERVERS") ||
          error.message.startsWith("JWT_") ||
          error.message.startsWith("MAX_VIDEO_SIZE_MB") ||
          error.message.startsWith("Video storage")
        ? error.message
        : "Startup failed: database connection unavailable. See structured database diagnostics; run npm run db:diagnose.",
  );
  await mongoose.disconnect();
  process.exitCode = 1;
}
async function shutdown() {
  const timer = setTimeout(() => process.exit(1), 10000);
  timer.unref();
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  clearTimeout(timer);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
