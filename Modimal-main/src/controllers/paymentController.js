import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import Product from "../models/Product.js";
import { objectBody, fail } from "../utils/validation.js";
import { ApiError } from "../utils/apiResponse.js";
import { sellingPriceCents } from "../utils/pricing.js";
import { inventoryCheckout } from "../services/bundleCheckout.js";
import {
  isMongoProductId,
  isLegacyProductId,
} from "../utils/productIdentity.js";
export async function checkout(req, res) {
  if (
    req.body?.idempotencyKey !== undefined ||
    (Array.isArray(req.body?.items) &&
      req.body.items.some(
        (item) => item?.type !== undefined || item?.bundleId !== undefined,
      ))
  )
    return inventoryCheckout(req, res);
  objectBody(req.body, ["items", "paymentMethod"]);
  if (req.body.paymentMethod !== "demo")
    fail("paymentMethod must be demo; never submit card details");
  if (
    !Array.isArray(req.body.items) ||
    !req.body.items.length ||
    req.body.items.length > 100
  )
    fail("items must contain 1 to 100 entries");
  const items = req.body.items.map((item) => {
    objectBody(item, ["productId", "quantity"]);
    if (!isMongoProductId(item.productId) && !isLegacyProductId(item.productId))
      fail("productId must be a MongoDB _id or legacy MOD identifier");
    if (
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 100
    )
      fail("quantity must be an integer between 1 and 100");
    return {
      ...item,
      productId: isMongoProductId(item.productId)
        ? item.productId.toLowerCase()
        : item.productId,
    };
  });
  const mongoIds = [
    ...new Set(
      items
        .filter((i) => isMongoProductId(i.productId))
        .map((i) => i.productId),
    ),
  ];
  const legacyIds = [
    ...new Set(
      items
        .filter((i) => isLegacyProductId(i.productId))
        .map((i) => i.productId),
    ),
  ];
  const choices = [];
  if (mongoIds.length)
    choices.push({
      _id: mongoose.trusted({
        $in: mongoIds.map((id) => new mongoose.Types.ObjectId(id)),
      }),
    });
  if (legacyIds.length)
    choices.push({ id: mongoose.trusted({ $in: legacyIds }) });
  const products = await Product.find({ $or: choices }).lean();
  const aliases = new Map();
  for (const p of products) {
    aliases.set(String(p._id), p);
    if (isLegacyProductId(p.id)) aliases.set(p.id, p);
  }
  const quantities = new Map();
  for (const item of items) {
    const product = aliases.get(item.productId);
    if (!product)
      throw new ApiError(404, "One or more products were not found");
    const id = String(product._id);
    const count = (quantities.get(id) || 0) + item.quantity;
    if (count > 100) fail("Combined quantity exceeds 100 per product");
    quantities.set(id, count);
  }
  let cents = 0;
  for (const [id, quantity] of quantities) {
    const product = aliases.get(id);
    if (
      product.archivedAt ||
      !product.inStock ||
      product.stockQuantity < quantity
    )
      throw new ApiError(409, "Insufficient stock for " + id);
    cents += sellingPriceCents(product) * quantity;
  }
  res.json({
    success: true,
    paymentId: "DEMO-" + randomUUID(),
    status: "success",
    total: cents / 100,
    currency: "USD",
    message: "Demo payment completed successfully",
  });
}
