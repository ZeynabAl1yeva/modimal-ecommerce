import mongoose from "mongoose";
import { ApiError } from "./apiResponse.js";

export const isMoneyValue = (v) =>
  typeof v === "number" &&
  Number.isFinite(v) &&
  v >= 0 &&
  v <= 100000 &&
  Math.abs(v * 100 - Math.round(v * 100)) < 1e-7;
export function pricingIssue({
  price,
  discountEnabled = false,
  discountPercentage = 0,
}) {
  if (!isMoneyValue(price))
    return {
      field: "price",
      message:
        "Original price must be a non-negative amount with at most two decimal places (maximum 100000 USD)",
    };
  if (typeof discountEnabled !== "boolean")
    return {
      field: "discountEnabled",
      message: "Discount enabled must be a boolean",
    };
  if (
    typeof discountPercentage !== "number" ||
    !Number.isFinite(discountPercentage) ||
    discountPercentage < 0 ||
    discountPercentage > 100
  )
    return {
      field: "discountPercentage",
      message: "Discount percentage must be a finite number between 0 and 100",
    };
  if (discountEnabled && discountPercentage <= 0)
    return {
      field: "discountPercentage",
      message: "An enabled discount must be greater than 0% and at most 100%",
    };
  return null;
}
export function assertValidPricing(product) {
  const issue = pricingIssue(product);
  if (issue) throw new ApiError(400, issue.message);
}
// Convert the number's decimal representation (including exponent notation) to an exact fraction.
function ratio(value) {
  const [coefficient, exponent = "0"] = String(value).toLowerCase().split("e");
  const [whole, fraction = ""] = coefficient.split(".");
  const scale = fraction.length - Number(exponent);
  const n = BigInt(whole + fraction);
  return scale < 0
    ? [n * 10n ** BigInt(-scale), 1n]
    : [n, 10n ** BigInt(scale)];
}
const halfUp = (n, d) => (2n * n + d) / (2n * d);
export function moneyCents(value) {
  if (!isMoneyValue(value)) throw new ApiError(400, "Invalid original price");
  const [n, d] = ratio(value);
  return Number(halfUp(n * 100n, d));
}
function amounts(product) {
  assertValidPricing(product);
  const discountEnabled = product.discountEnabled ?? false;
  const discountPercentage = product.discountPercentage ?? 0;
  const originalCents = moneyCents(product.price);
  let finalCents = originalCents;
  if (discountEnabled) {
    const [n, d] = ratio(discountPercentage);
    finalCents = Number(
      halfUp(BigInt(originalCents) * (100n * d - n), 100n * d),
    );
  }
  return { discountEnabled, discountPercentage, originalCents, finalCents };
}
export function calculatePricing(product) {
  const { discountEnabled, discountPercentage, originalCents, finalCents } =
    amounts(product);
  return {
    discountEnabled,
    discountPercentage,
    discountedPrice: discountEnabled ? finalCents / 100 : null,
    finalPrice: finalCents / 100,
    discountAmount: (originalCents - finalCents) / 100,
  };
}
export const sellingPriceCents = (product) => amounts(product).finalCents;

// Decimal128 arithmetic, rounded half-up in integer cents, mirrors the utility before pagination.
export function pricingAggregationStages() {
  const decimal = (n) => mongoose.Types.Decimal128.fromString(n);
  const decimalField = (field, fallback = 0) => ({
    $convert: {
      input: { $toString: { $ifNull: [field, fallback] } },
      to: "decimal",
      onError: decimal("0"),
    },
  });
  const rounded = (expression) => ({
    $floor: { $add: [expression, decimal("0.5")] },
  });
  return [
    {
      $set: {
        _validSale: {
          $and: [
            { $eq: [{ $ifNull: ["$discountEnabled", false] }, true] },
            { $isNumber: "$discountPercentage" },
            { $gt: ["$discountPercentage", 0] },
            { $lte: ["$discountPercentage", 100] },
          ],
        },
        _originalCents: rounded({
          $multiply: [decimalField("$price"), decimal("100")],
        }),
      },
    },
    {
      $set: {
        _sellingPriceCents: {
          $cond: [
            "$_validSale",
            rounded({
              $divide: [
                {
                  $multiply: [
                    "$_originalCents",
                    {
                      $subtract: [
                        decimal("100"),
                        decimalField("$discountPercentage"),
                      ],
                    },
                  ],
                },
                decimal("100"),
              ],
            }),
            "$_originalCents",
          ],
        },
      },
    },
  ];
}
