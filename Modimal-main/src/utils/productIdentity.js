import mongoose from "mongoose";
import { ApiError } from "./apiResponse.js";
export const isMongoProductId = (value) =>
  typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);
export const isLegacyProductId = (value) =>
  typeof value === "string" && /^MOD-\d{3,}$/.test(value);
export function productLookup(
  value,
  { allowSlug = false, slugOnly = false } = {},
) {
  if (slugOnly) {
    if (
      typeof value !== "string" ||
      value.length > 120 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
    )
      throw new ApiError(404, "Product not found");
    return { slug: value };
  }
  if (isMongoProductId(value))
    return { _id: new mongoose.Types.ObjectId(value) };
  if (isLegacyProductId(value)) return { id: value };
  if (
    allowSlug &&
    typeof value === "string" &&
    value.length <= 120 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) &&
    !["undefined", "null", "new"].includes(value)
  )
    return { slug: value };
  throw new ApiError(404, "Product not found");
}
