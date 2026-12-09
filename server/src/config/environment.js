import { maxVideoBytes, videoRoot } from "../services/videoService.js";
import { sessionPolicy } from "../services/adminSessions.js";
export function validateEnvironment({ database = true, auth = true } = {}) {
  maxVideoBytes();
  videoRoot();
  if (auth) sessionPolicy();
  if (
    database &&
    (!process.env.MONGO_URI ||
      !/^mongodb(\+srv)?:\/\//.test(process.env.MONGO_URI))
  )
    throw new Error(
      "Set MONGO_URI to a valid MongoDB connection string in .env",
    );
  if (
    auth &&
    (!process.env.JWT_SECRET ||
      process.env.JWT_SECRET.length < 32 ||
      process.env.JWT_SECRET.includes("replace_with"))
  )
    throw new Error(
      "Set JWT_SECRET to a random secret of at least 32 characters",
    );
  if (
    auth &&
    process.env.JWT_EXPIRES_IN &&
    !/^[1-9]\d*(ms|s|m|h|d|w|y)$/.test(process.env.JWT_EXPIRES_IN)
  )
    throw new Error("JWT_EXPIRES_IN must be a positive duration such as 7d");
}
