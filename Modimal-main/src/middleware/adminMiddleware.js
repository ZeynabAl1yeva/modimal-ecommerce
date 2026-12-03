import jwt from "jsonwebtoken";
import { timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";
import User from "../models/User.js";
import { ApiError } from "../utils/apiResponse.js";
import {
  adminCookieOptions,
  verifyPersistentSession,
} from "../services/adminSessions.js";
export const sessionCookie = "modimal_admin";
export const cookieOptions = adminCookieOptions;
export function adminOrigin(req, _res, next) {
  const allowed = (
    process.env.ADMIN_ORIGIN || "http://localhost:5173,http://localhost:5000"
  )
    .split(",")
    .map((s) => s.trim());
  const origin = req.get("origin");
  if (
    (origin && !allowed.includes(origin)) ||
    req.get("sec-fetch-site") === "cross-site"
  )
    throw new ApiError(403, "Admin origin is not allowed");
  next();
}
export async function requireAdmin(req, res, next) {
  let payload;
  try {
    payload = jwt.verify(req.cookies?.[sessionCookie], process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "modimal-api",
      audience: "modimal-admin",
    });
    if (
      typeof payload.sub !== "string" ||
      !mongoose.isObjectIdOrHexString(payload.sub)
    )
      throw new Error();
  } catch {
    throw new ApiError(401, "Admin session expired; please sign in");
  }
  const user = await User.findById(payload.sub).select("+adminSessionVersion");
  if (!user) throw new ApiError(401, "Admin session is invalid");
  if (user.isActive === false) throw new ApiError(401, "Account is inactive");
  if (user.role !== "admin")
    throw new ApiError(403, "Administrator access is required");
  if (payload.version !== (user.adminSessionVersion || 0))
    throw new ApiError(401, "Admin session has ended");
  req.persistentSession = await verifyPersistentSession(
    payload,
    req.cookies[sessionCookie],
    res,
  );
  req.admin = user;
  req.adminSession = payload;
  next();
}
export function csrf(req, _res, next) {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const sent = req.get("x-csrf-token"),
      expected = req.adminSession.csrf;
    if (
      typeof sent !== "string" ||
      !/^[a-f0-9]{64}$/.test(sent) ||
      typeof expected !== "string" ||
      sent.length !== expected.length ||
      !timingSafeEqual(Buffer.from(sent), Buffer.from(expected))
    )
      throw new ApiError(403, "Invalid CSRF token; reload and try again");
  }
  next();
}
