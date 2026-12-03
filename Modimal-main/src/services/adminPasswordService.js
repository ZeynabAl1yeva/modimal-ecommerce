import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { email, password } from "../utils/validation.js";
import { ApiError } from "../utils/apiResponse.js";

export async function resetAdminPassword(address, newPassword, confirmation) {
  const normalized = email(address);
  const pass = password(newPassword);
  if (pass !== confirmation) throw new ApiError(400, "Passwords do not match");
  const passwordHash = await bcrypt.hash(pass, 12);
  // One atomic update: no account creation, promotion, or read/write session race.
  const result = await User.updateOne(
    { email: normalized, role: "admin" },
    { $set: { passwordHash }, $inc: { adminSessionVersion: 1 } },
    { runValidators: true, upsert: false },
  );
  if (!result.matchedCount)
    throw new ApiError(
      404,
      "No existing administrator matches that email. No account was changed.",
    );
}
