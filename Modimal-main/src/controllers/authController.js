import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { ok, ApiError } from "../utils/apiResponse.js";
import { objectBody, text, email, password } from "../utils/validation.js";
const tokenFor = (user) =>
  jwt.sign({ version: user.adminSessionVersion || 0 }, process.env.JWT_SECRET, {
    subject: String(user._id),
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    algorithm: "HS256",
    issuer: "modimal-api",
    audience: "modimal-students",
  });
const safe = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});
export async function register(req, res) {
  objectBody(req.body, ["name", "email", "password"]);
  const name = text(req.body.name, "name", 2, 80),
    normalized = email(req.body.email),
    pass = password(req.body.password);
  if (await User.exists({ email: normalized }))
    throw new ApiError(409, "Email already registered");
  const user = await User.create({
    name,
    email: normalized,
    passwordHash: await bcrypt.hash(pass, 12),
  });
  return ok(res, { token: tokenFor(user), user: safe(user) }, 201);
}
export async function login(req, res) {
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
  if (!user || !valid || user.isActive === false)
    throw new ApiError(401, "Invalid email or password");
  return ok(res, { token: tokenFor(user), user: safe(user) });
}
export function me(req, res) {
  return ok(res, safe(req.user));
}
