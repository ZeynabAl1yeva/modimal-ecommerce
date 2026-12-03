import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import User from "../models/User.js";
import { email, password, objectBody } from "../utils/validation.js";
import { ok, ApiError } from "../utils/apiResponse.js";
import { sessionCookie, cookieOptions } from "../middleware/adminMiddleware.js";
import {
  createAdminSession,
  issueSessionCookie,
} from "../services/adminSessions.js";
import AdminSession from "../models/AdminSession.js";
export const safeAdmin = (u) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
});
export async function adminLogin(req, res) {
  objectBody(req.body, ["email", "password"]);
  const normalized = email(req.body.email),
    pass = password(req.body.password, 1);
  const user = await User.findOne({ email: normalized }).select(
    "+passwordHash +adminSessionVersion",
  );
  const valid = await bcrypt.compare(
    pass,
    user?.passwordHash ??
      "$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW",
  );
  if (!user || !valid || user.role !== "admin" || user.isActive === false)
    throw new ApiError(401, "Invalid administrator credentials");
  const csrfToken = randomBytes(32).toString("hex");
  const session = await createAdminSession(user);
  issueSessionCookie(res, session, csrfToken);
  res.set("Cache-Control", "no-store");
  return ok(res, {
    user: safeAdmin(user),
    csrfToken,
    expiresAt: session.expiresAt.getTime(),
  });
}
export function adminMe(req, res) {
  res.set("Cache-Control", "no-store");
  return ok(res, {
    user: safeAdmin(req.admin),
    csrfToken: req.adminSession.csrf,
    expiresAt: req.persistentSession.expiresAt.getTime(),
  });
}
export async function adminLogout(req, res) {
  // Revoke all existing admin cookies for this user, including copied cookies.
  await User.updateOne(
    { _id: req.admin._id },
    { $inc: { adminSessionVersion: 1 } },
  );
  await AdminSession.deleteMany({ userId: req.admin._id });
  res.clearCookie(sessionCookie, cookieOptions());
  return ok(res, { message: "Signed out of all admin sessions" });
}
