import mongoose from "mongoose";
import { createHash, randomUUID } from "node:crypto";
import Bundle from "../models/Bundle.js";
import Product from "../models/Product.js";
import CheckoutReceipt from "../models/CheckoutReceipt.js";
import { objectBody, fail } from "../utils/validation.js";
import { ApiError } from "../utils/apiResponse.js";
import { calculatePricing, sellingPriceCents } from "../utils/pricing.js";
import { withCatalogTransaction } from "./productGroups.js";
import { ensureBundleStorage } from "./bundleStorage.js";
import { isMongoProductId } from "../utils/productIdentity.js";

export async function inventoryCheckout(req, res) {
  objectBody(req.body, ["items", "paymentMethod", "idempotencyKey"]);
  if (req.body.paymentMethod !== "demo")
    fail("paymentMethod must be demo; never submit card details");
  if (
    typeof req.body.idempotencyKey !== "string" ||
    !/^[a-zA-Z0-9-]{16,100}$/.test(req.body.idempotencyKey)
  )
    fail(
      "An idempotencyKey of 16 to 100 letters, numbers or hyphens is required for inventory checkout",
    );
  if (
    !Array.isArray(req.body.items) ||
    !req.body.items.length ||
    req.body.items.length > 100
  )
    fail("items must contain 1 to 100 entries");
  const items = req.body.items.map((item) => {
    objectBody(item, [
      "type",
      "productId",
      "bundleId",
      "quantity",
      "size",
      "sizes",
    ]);
    if (!["product", "bundle"].includes(item.type))
      fail("type must be product or bundle");
    const id = item.type === "product" ? item.productId : item.bundleId;
    if (!isMongoProductId(id))
      fail("A valid MongoDB item identifier is required");
    if (
      (item.type === "product" &&
        (item.bundleId !== undefined || item.sizes !== undefined)) ||
      (item.type === "bundle" &&
        (item.productId !== undefined || item.size !== undefined))
    )
      fail("Unexpected fields for cart item type");
    if (
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 100
    )
      fail("quantity must be an integer between 1 and 100");
    if (
      item.size !== undefined &&
      (typeof item.size !== "string" || item.size.length > 60)
    )
      fail("Invalid size");
    if (
      item.sizes !== undefined &&
      (!item.sizes ||
        typeof item.sizes !== "object" ||
        Array.isArray(item.sizes) ||
        Object.keys(item.sizes).some(
          (k) =>
            !isMongoProductId(k) ||
            typeof item.sizes[k] !== "string" ||
            item.sizes[k].length > 60,
        ))
    )
      fail("Invalid bundle size selections");
    return {
      ...item,
      [item.type === "product" ? "productId" : "bundleId"]: id.toLowerCase(),
    };
  });
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(items))
    .digest("hex");
  await ensureBundleStorage(true);
  const priorResult = (receipt) => {
    if (receipt.fingerprint !== fingerprint)
      throw new ApiError(
        409,
        "Idempotency key already used for a different checkout",
      );
    return receipt.result;
  };
  const prior = await CheckoutReceipt.findOne({
    userId: req.user._id,
    key: req.body.idempotencyKey,
  }).lean();
  if (prior) return res.json(priorResult(prior));
  let result;
  try {
    result = await withCatalogTransaction(async (session) => {
      const existing = await CheckoutReceipt.findOne({
        userId: req.user._id,
        key: req.body.idempotencyKey,
      })
        .session(session)
        .lean();
      if (existing) return priorResult(existing);
      const bundleIds = items
        .filter((i) => i.type === "bundle")
        .map((i) => i.bundleId);
      const bundles = await Bundle.find({
        _id: mongoose.trusted({ $in: bundleIds }),
      })
        .session(session)
        .lean();
      const byBundle = new Map(bundles.map((b) => [String(b._id), b]));
      const ids = [
        ...items.filter((i) => i.type === "product").map((i) => i.productId),
        ...bundles.flatMap((b) => b.products.map((p) => p.productId)),
      ];
      const products = await Product.find({
        _id: mongoose.trusted({ $in: ids }),
      })
        .session(session)
        .lean();
      const byProduct = new Map(products.map((p) => [String(p._id), p]));
      const required = new Map(),
        snapshots = [];
      const reserve = (id, quantity, size) => {
        const p = byProduct.get(String(id));
        if (!p || p.archivedAt || !p.inStock || p.currency !== "USD")
          throw new ApiError(409, "A required product is unavailable: " + id);
        if (size !== undefined && !p.sizes?.includes(size))
          fail("Selected size is not offered for " + p.name);
        required.set(String(id), (required.get(String(id)) || 0) + quantity);
        return p;
      };
      let cents = 0;
      for (const item of items) {
        if (item.type === "product") {
          const p = reserve(item.productId, item.quantity, item.size);
          cents += sellingPriceCents(p) * item.quantity;
          snapshots.push({
            type: "product",
            productId: String(p._id),
            name: p.name,
            price: p.price,
            ...calculatePricing(p),
            quantity: item.quantity,
            ...(item.size ? { size: item.size } : {}),
          });
        } else {
          const b = byBundle.get(item.bundleId);
          if (!b || !b.isActive || b.products.length < 2)
            throw new ApiError(
              409,
              "Bundle is inactive or unavailable: " + item.bundleId,
            );
          if (
            item.sizes &&
            Object.keys(item.sizes).some(
              (id) => !b.products.some((p) => String(p.productId) === id),
            )
          )
            fail("Size selection references a product outside the bundle");
          const members = b.products.map((member) => {
            const p = reserve(
              member.productId,
              member.quantity * item.quantity,
              item.sizes?.[String(member.productId)],
            );
            return {
              productId: String(p._id),
              name: p.name,
              quantity: member.quantity,
              ...(item.sizes?.[String(p._id)]
                ? { size: item.sizes[String(p._id)] }
                : {}),
            };
          });
          // Lock bundle configuration against concurrent deactivation, deletion or repricing.
          await Bundle.collection.updateOne(
            { _id: b._id },
            { $inc: { checkoutRevision: 1 } },
            { session },
          );
          cents += sellingPriceCents(b) * item.quantity;
          snapshots.push({
            type: "bundle",
            bundleId: String(b._id),
            name: b.name,
            price: b.price,
            ...calculatePricing(b),
            quantity: item.quantity,
            products: members,
          });
        }
      }
      for (const [id, quantity] of required) {
        const changed = await Product.updateOne(
          {
            _id: id,
            archivedAt: mongoose.trusted({ $exists: false }),
            inStock: true,
            stockQuantity: mongoose.trusted({ $gte: quantity }),
          },
          { $inc: { stockQuantity: -quantity } },
          { session },
        );
        if (!changed.modifiedCount)
          throw new ApiError(409, "Insufficient stock for " + id);
        await Product.updateOne(
          { _id: id, stockQuantity: 0 },
          { $set: { inStock: false } },
          { session },
        );
      }
      const response = {
        success: true,
        paymentId: "DEMO-" + randomUUID(),
        status: "success",
        total: cents / 100,
        currency: "USD",
        message: "Demo payment completed successfully",
      };
      await CheckoutReceipt.create(
        [
          {
            userId: req.user._id,
            key: req.body.idempotencyKey,
            fingerprint,
            result: response,
            snapshots,
          },
        ],
        { session },
      );
      return response;
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const receipt = await CheckoutReceipt.findOne({
      userId: req.user._id,
      key: req.body.idempotencyKey,
    }).lean();
    if (!receipt) throw error;
    result = priorResult(receipt);
  }
  return res.json(result);
}
