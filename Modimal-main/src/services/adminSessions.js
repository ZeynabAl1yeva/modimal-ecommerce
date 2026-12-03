import jwt from "jsonwebtoken";
import { randomBytes, createHash } from "node:crypto";
import AdminSession from "../models/AdminSession.js";
import { ApiError } from "../utils/apiResponse.js";
const day = 86400000;
const sessionContext = () =>
  process.env.NODE_ENV === "production" ? "production" : "development";
export function sessionPolicy() {
  const production = process.env.NODE_ENV === "production";
  const read = (name, fallback) => {
    const value = Number(process.env[name] ?? fallback);
    if (!Number.isFinite(value) || value < 1 / 1440 || value > 3650)
      throw new Error("Invalid admin session lifetime: " + name);
    return value * day;
  };
  const lifetime = read(
    production ? "ADMIN_SESSION_PRODUCTION_DAYS" : "ADMIN_SESSION_DAYS",
    production ? 7 : 365,
  );
  const absolute = read(
    production
      ? "ADMIN_SESSION_PRODUCTION_ABSOLUTE_DAYS"
      : "ADMIN_SESSION_ABSOLUTE_DAYS",
    production ? 30 : 730,
  );
  if (absolute < lifetime)
    throw new Error("Admin absolute lifetime must cover session lifetime");
  return { lifetime, absolute };
}
export const adminCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api/admin",
});
export function issueSessionCookie(res, session, csrf) {
  const expires = new Date(session.expiresAt);
  const token = jwt.sign(
    {
      sid: session._id,
      version: session.version,
      csrf,
      exp: Math.floor(expires.getTime() / 1000),
    },
    process.env.JWT_SECRET,
    {
      subject: String(session.userId),
      issuer: "modimal-api",
      audience: "modimal-admin",
      algorithm: "HS256",
    },
  );
  res.cookie("modimal_admin", token, {
    ...adminCookieOptions(),
    expires,
    maxAge: Math.max(0, expires.getTime() - Date.now()),
  });
}
export async function createAdminSession(user) {
  const { lifetime, absolute } = sessionPolicy();
  return AdminSession.create({
    _id: randomBytes(32).toString("hex"),
    userId: user._id,
    version: user.adminSessionVersion || 0,
    context: sessionContext(),
    expiresAt: new Date(Date.now() + lifetime),
    absoluteExpiresAt: new Date(Date.now() + absolute),
  });
}
export async function verifyPersistentSession(payload, rawToken, res) {
  let sid = payload.sid;
  if (!sid) {
    // Existing signed 30-minute cookies may finish their original lifetime, without extension.
    sid = createHash("sha256").update(rawToken).digest("hex");
    await AdminSession.updateOne(
      { _id: sid },
      {
        $setOnInsert: {
          userId: payload.sub,
          version: payload.version,
          context: sessionContext(),
          expiresAt: new Date(payload.exp * 1000),
          absoluteExpiresAt: new Date(payload.exp * 1000),
        },
      },
      { upsert: true },
    );
  }
  if (typeof sid !== "string" || !/^[a-f0-9]{64}$/.test(sid))
    throw new ApiError(401, "Admin session is invalid");
  let session = await AdminSession.findOne({
    _id: sid,
    userId: payload.sub,
    version: payload.version,
    context: sessionContext(),
  });
  if (
    !session ||
    session.expiresAt <= new Date() ||
    session.absoluteExpiresAt <= new Date()
  )
    throw new ApiError(401, "Admin session has expired");
  const { lifetime } = sessionPolicy();
  if (
    session.expiresAt.getTime() - Date.now() < lifetime / 2 &&
    session.expiresAt < session.absoluteExpiresAt
  ) {
    const next = new Date(
      Math.min(Date.now() + lifetime, session.absoluteExpiresAt.getTime()),
    );
    session =
      (await AdminSession.findOneAndUpdate(
        { _id: sid, expiresAt: session.expiresAt },
        { $max: { expiresAt: next } },
        { new: true },
      )) || (await AdminSession.findById(sid));
    if (!session) throw new ApiError(401, "Admin session was revoked");
  }
  // Reissue the signed cookie so concurrent requests converge on the persisted expiry.
  issueSessionCookie(res, session, payload.csrf);
  return session;
}
