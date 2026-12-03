import { ApiError } from "./apiResponse.js";
export const fail = (message) => {
  throw new ApiError(400, message);
};
export function objectBody(body, keys) {
  if (!body || Array.isArray(body) || typeof body !== "object")
    fail("A JSON object is required");
  if (Object.keys(body).some((k) => !keys.includes(k)))
    fail("Unknown request field");
}
export function text(value, name, min = 1, max = 120) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.length > max
  )
    fail(name + " is invalid");
  return value.trim();
}
export function email(value) {
  const v = text(value, "email", 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) fail("email is invalid");
  return v;
}
export function password(value, minimum = 8) {
  if (
    typeof value !== "string" ||
    value.length < minimum ||
    Buffer.byteLength(value, "utf8") > 72
  )
    fail(
      "password must contain at least " +
        minimum +
        " characters and at most 72 UTF-8 bytes",
    );
  return value;
}
