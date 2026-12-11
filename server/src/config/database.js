import mongoose from "mongoose";
import { configureDns } from "./dns.js";
import { ApiError } from "../utils/apiResponse.js";
import { databaseFailure } from "../utils/databaseErrors.js";
import { logEvent } from "../utils/logger.js";
mongoose.set("sanitizeFilter", true);
// Model schemas disable operation buffering; retain connection buffering for safe model initialization.
let lastProbeAt = 0,
  probeInFlight = null;
const observed = new WeakSet();
function observe(connection) {
  if (observed.has(connection)) return;
  observed.add(connection);
  for (const event of ["connected", "disconnected", "reconnected"])
    connection.on(event, () => {
      lastProbeAt = 0;
      logEvent(
        event === "disconnected" ? "warn" : "info",
        "database." + event,
        { readyState: connection.readyState },
      );
    });
  // Always handle the error event; log only sanitized metadata.
  connection.on("error", (error) => {
    lastProbeAt = 0;
    logEvent("error", "database.error", {
      code: databaseFailure(error) || "DB_ERROR",
      error,
      readyState: connection.readyState,
    });
  });
}
export async function connectDatabase(
  uri = process.env.MONGO_URI,
  { attempts = 1, retryDelayMS = 500 } = {},
) {
  if (!uri) throw new Error("MONGO_URI is required");
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 3)
    throw new Error("Database attempts must be between 1 and 3");
  configureDns();
  observe(mongoose.connection);
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        socketTimeoutMS: 15000,
        waitQueueTimeoutMS: 5000,
      });
      // A connected socket is not proof that authenticated database commands work.
      await mongoose.connection.db.command({ ping: 1 }, { maxTimeMS: 2000 });
      lastProbeAt = Date.now();
      return mongoose;
    } catch (error) {
      logEvent("error", "database.connect_failed", {
        attempt,
        code: databaseFailure(error) || "DB_CONNECT_FAILED",
        error,
      });
      await mongoose.disconnect();
      const reason = databaseFailure(error);
      if (
        attempt === attempts ||
        !reason ||
        reason === "DB_AUTHENTICATION_FAILED" ||
        reason === "DB_AUTHORIZATION_FAILED"
      )
        throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, retryDelayMS * attempt),
      );
    }
  }
}
export function databaseUnavailable() {
  const error = new ApiError(
    503,
    "The database is temporarily unavailable. Please try again shortly.",
  );
  error.code = "DB_UNAVAILABLE";
  return error;
}
export async function checkDatabaseReady({ force = false } = {}) {
  if (mongoose.connection.readyState !== 1) throw databaseUnavailable();
  if (!force && Date.now() - lastProbeAt < 1000) return;
  if (!probeInFlight) {
    probeInFlight = mongoose.connection.db
      .command({ ping: 1 }, { maxTimeMS: 2000 })
      .then(() => {
        lastProbeAt = Date.now();
      })
      .finally(() => {
        probeInFlight = null;
      });
  }
  await probeInFlight;
}

export function invalidateDatabaseReadiness() {
  lastProbeAt = 0;
}
