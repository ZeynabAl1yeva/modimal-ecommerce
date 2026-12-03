import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";
import { ApiError } from "../utils/apiResponse.js";
export default async function authenticate(req, _res, next) {
  const match = /^Bearer ([^\s]+)$/i.exec(req.get("authorization") || "");
  if (!match) throw new ApiError(401, "A Bearer token is required");
  let payload;
  try {
    payload = jwt.verify(match[1], process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "modimal-api",
      audience: "modimal-students",
    });
    if (
      typeof payload.sub !== "string" ||
      !mongoose.isObjectIdOrHexString(payload.sub)
    )
      throw new Error();
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }
  const user = await User.findById(payload.sub).select("+adminSessionVersion");
  if (!user) throw new ApiError(401, "User no longer exists");
  if (user.isActive === false) throw new ApiError(401, "Account is inactive");
  // Missing version means the original pre-versioning token (version zero).
  if ((payload.version ?? 0) !== (user.adminSessionVersion || 0))
    throw new ApiError(401, "Session has ended; please sign in");
  req.user = user;
  next();
}
