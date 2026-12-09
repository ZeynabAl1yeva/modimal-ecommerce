import { videoUrlsSchema } from "../utils/videoFields.js";
import { ensureVideo } from "./videoService.js";
import mongoose from "mongoose";
import { z } from "zod";
import Bundle from "../models/Bundle.js";
import Product from "../models/Product.js";
import { ApiError } from "../utils/apiResponse.js";
import { parse, slugify } from "../utils/adminValidation.js";
import {
  calculatePricing,
  assertValidPricing,
  isMoneyValue,
  moneyCents,
  sellingPriceCents,
  pricingAggregationStages,
} from "../utils/pricing.js";
import { serializeProduct } from "../utils/productColors.js";
import { ensureImage } from "./mediaService.js";
import { withCatalogTransaction } from "./productGroups.js";
import { ensureBundleStorage } from "./bundleStorage.js";

export const objectId = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "A MongoDB ObjectId is required")
  .transform((v) => v.toLowerCase());
export const bundleIdsSchema = z
  .array(objectId)
  .max(100)
  .refine((v) => new Set(v).size === v.length, "Duplicate bundle selection");
const schema = z
  .object({
    videos: videoUrlsSchema,
    name: z.string().trim().min(1).max(223),
    subtitle: z.string().max(200).default(""),
    slug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(120),
    description: z.string().trim().min(1).max(5000),
    images: z
      .array(
        z.string().regex(/^\/images\/[a-z0-9-]+\.(svg|png|jpg|jpeg|webp)$/),
      )
      .max(20)
      .refine((v) => new Set(v).size === v.length, "Duplicate image")
      .default([]),
    products: z
      .array(
        z
          .object({
            productId: objectId,
            quantity: z.number().int().min(1).max(100).default(1),
          })
          .strict(),
      )
      .max(100)
      .default([]),
    price: z
      .number()
      .refine(
        isMoneyValue,
        "Enter a non-negative USD price with at most two decimals, maximum 100000",
      ),
    currency: z.literal("USD").default("USD"),
    discountEnabled: z.boolean().default(false),
    discountPercentage: z.number().finite().min(0).max(100).default(0),
    isActive: z.boolean().default(false),
  })
  .strict();
export async function bundleInput(body, old) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new ApiError(400, "Bundle object required");
  const existing = old
    ? Object.fromEntries(Object.keys(schema.shape).map((k) => [k, old[k]]))
    : {};
  if (old)
    existing.products = old.products.map((p) => ({
      productId: String(p.productId),
      quantity: p.quantity,
    }));
  const data = parse(schema, {
    ...existing,
    ...body,
    slug: body.slug ?? old?.slug ?? slugify(body.name || ""),
  });
  assertValidPricing(data);
  if (
    new Set(data.products.map((p) => p.productId)).size !== data.products.length
  )
    throw new ApiError(400, "Duplicate products; use quantity instead");
  if (data.isActive && (data.products.length < 2 || !data.images.length))
    throw new ApiError(
      400,
      "Published bundles require at least two distinct products and an image",
    );
  for (const video of data.videos) await ensureVideo(video);
  for (const image of data.images) await ensureImage(image);
  return data;
}
export async function validateMembers(items, session) {
  const ids = items.map((p) => p.productId);
  const products = await Product.find({ _id: mongoose.trusted({ $in: ids }) })
    .session(session)
    .lean();
  if (
    products.length !== ids.length ||
    products.some((p) => p.archivedAt || p.currency !== "USD")
  )
    throw new ApiError(400, "Choose existing, unarchived USD products");
  // Write the referenced rows so a concurrent archive or membership edit conflicts and retries.
  if (ids.length)
    await Product.collection.updateMany(
      { _id: { $in: products.map((p) => p._id) } },
      { $inc: { bundleRevision: 1 } },
      { session },
    );
}
export async function setProductBundles(productId, selected, session) {
  const ids = parse(bundleIdsSchema, selected);
  const targets = await Bundle.find({
    _id: mongoose.trusted({ $in: ids }),
  }).session(session);
  if (targets.length !== ids.length)
    throw new ApiError(400, "One or more selected bundles no longer exist");
  const current = await Bundle.find({
    "products.productId": productId,
  }).session(session);
  const selectedSet = new Set(ids);
  for (const bundle of current) {
    if (selectedSet.has(String(bundle._id))) continue;
    if (bundle.isActive && bundle.products.length <= 2)
      throw new ApiError(
        409,
        `Deactivate or update bundle "${bundle.name}" before removing this product: an active bundle needs two distinct products`,
      );
    bundle.products = bundle.products.filter(
      (p) => String(p.productId) !== String(productId),
    );
    await bundle.save({ session });
  }
  for (const bundle of targets) {
    if (
      !bundle.products.some((p) => String(p.productId) === String(productId))
    ) {
      bundle.products.push({ productId, quantity: 1 });
      await bundle.save({ session });
    }
  }
  await Product.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(productId) },
    { $inc: { bundleRevision: 1 } },
    { session },
  );
}
export async function assertNotBundled(id, session) {
  const bundles = await Bundle.find({ "products.productId": id })
    .select("name slug")
    .session(session)
    .lean();
  if (bundles.length)
    throw new ApiError(
      409,
      "Remove this product from these bundles before archiving: " +
        bundles.map((b) => `${b.name} (${b._id})`).join(", "),
    );
}
export function serializeBundle(bundle, includeProducts = false) {
  const memberMap = new Map(
    (bundle.memberDocuments || []).map((p) => [String(p._id), p]),
  );
  let availableQuantity = bundle.products.length >= 2 ? Infinity : 0,
    original = 0,
    current = 0;
  for (const item of bundle.products) {
    const p = memberMap.get(String(item.productId));
    if (p) {
      original += moneyCents(p.price) * item.quantity;
      current += sellingPriceCents(p) * item.quantity;
    }
    availableQuantity = Math.min(
      availableQuantity,
      !p || p.archivedAt || !p.inStock || p.currency !== bundle.currency
        ? 0
        : Math.floor(p.stockQuantity / item.quantity),
    );
  }
  if (!Number.isFinite(availableQuantity)) availableQuantity = 0;
  const pricing = calculatePricing(bundle);
  const result = {
    _id: String(bundle._id),
    name: bundle.name,
    subtitle: bundle.subtitle || "",
    slug: bundle.slug,
    description: bundle.description,
    images: bundle.images,
    videos: bundle.videos || [],
    price: bundle.price,
    currency: bundle.currency,
    ...pricing,
    individualOriginalPriceTotal: original / 100,
    individualFinalPriceTotal: current / 100,
    totalSavings: (current - sellingPriceCents(bundle)) / 100,
    isActive: bundle.isActive,
    productCount: bundle.products.length,
    inStock: availableQuantity > 0,
    availableQuantity,
    createdAt: bundle.createdAt,
    updatedAt: bundle.updatedAt,
  };
  if (includeProducts)
    result.products = bundle.products.map((item) => {
      const p = memberMap.get(String(item.productId));
      const compact = p && !p.archivedAt ? serializeProduct(p) : null;
      return {
        productId: String(item.productId),
        quantity: item.quantity,
        product: compact
          ? Object.fromEntries(
              [
                "_id",
                "name",
                "subtitle",
                "slug",
                "images",
                "videos",
                "colors",
                "colorOptions",
                "defaultColor",
                "sizes",
                "stockQuantity",
                "inStock",
                "price",
                "currency",
                "discountEnabled",
                "discountPercentage",
                "discountedPrice",
                "finalPrice",
                "discountAmount",
              ].map((key) => [key, compact[key]]),
            )
          : null,
      };
    });
  return result;
}
export const bundleLookup = (value) =>
  mongoose.isObjectIdOrHexString(value)
    ? { _id: new mongoose.Types.ObjectId(value) }
    : { slug: value };
const lookup = {
  $lookup: {
    from: "products",
    localField: "products.productId",
    foreignField: "_id",
    as: "memberDocuments",
  },
};
export async function bundleDetails(value, admin = false) {
  const [bundle] = await Bundle.aggregate([
    {
      $match: { ...bundleLookup(value), ...(admin ? {} : { isActive: true }) },
    },
    lookup,
  ]);
  if (!bundle) throw new ApiError(404, "Bundle not found");
  return serializeBundle(bundle, true);
}
export async function bundlesForProduct(id, admin = false) {
  const rows = await Bundle.aggregate([
    {
      $match: {
        "products.productId": new mongoose.Types.ObjectId(id),
        ...(admin ? {} : { isActive: true }),
      },
    },
    { $sort: { name: 1, _id: 1 } },
    lookup,
  ]);
  return rows.map((b) => serializeBundle(b));
}
export async function listBundles(query, admin = false) {
  for (const [k, v] of Object.entries(query))
    if (
      !["search", "page", "limit", "isActive", "inStock", "onSale"].includes(
        k,
      ) ||
      typeof v !== "string" ||
      !v.trim() ||
      v.length > 200
    )
      throw new ApiError(400, "Invalid query parameter: " + k);
  const integer = (key, defaultValue, max) => {
    if (query[key] === undefined) return defaultValue;
    if (!/^[1-9]\d*$/.test(query[key]) || Number(query[key]) > max)
      throw new ApiError(400, "Invalid " + key);
    return Number(query[key]);
  };
  const page = integer("page", 1, 1000000),
    limit = integer("limit", 12, 100),
    match = admin ? {} : { isActive: true };
  for (const key of ["isActive", "inStock", "onSale"])
    if (query[key] !== undefined && !["true", "false"].includes(query[key]))
      throw new ApiError(400, key + " must be true or false");
  if (!admin && query.isActive !== undefined)
    throw new ApiError(400, "isActive is an admin filter");
  if (admin && query.isActive !== undefined)
    match.isActive = query.isActive === "true";
  if (query.search) {
    const re = new RegExp(
      query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );
    match.$or = [{ name: re }, { description: re }];
  }
  const filters = {};
  if (query.onSale !== undefined) filters._validSale = query.onSale === "true";
  if (query.inStock !== undefined)
    filters._bundleInStock = query.inStock === "true";
  const [result] = await Bundle.aggregate([
    { $match: match },
    ...pricingAggregationStages(),
    lookup,
    {
      $set: {
        _bundleInStock: {
          $and: [
            { $gte: [{ $size: "$products" }, 2] },
            {
              $allElementsTrue: [
                {
                  $map: {
                    input: "$products",
                    as: "item",
                    in: {
                      $let: {
                        vars: {
                          p: {
                            $arrayElemAt: [
                              {
                                $filter: {
                                  input: "$memberDocuments",
                                  as: "p",
                                  cond: {
                                    $eq: ["$$p._id", "$$item.productId"],
                                  },
                                },
                              },
                              0,
                            ],
                          },
                        },
                        in: {
                          $and: [
                            {
                              $eq: [
                                { $ifNull: ["$$p.archivedAt", null] },
                                null,
                              ],
                            },
                            { $eq: ["$$p.inStock", true] },
                            { $eq: ["$$p.currency", "$currency"] },
                            {
                              $gte: [
                                { $ifNull: ["$$p.stockQuantity", 0] },
                                "$$item.quantity",
                              ],
                            },
                          ],
                        },
                      },
                    },
                  },
                },
              ],
            },
          ],
        },
      },
    },
    { $match: filters },
    {
      $facet: {
        data: [
          { $sort: { createdAt: -1, _id: 1 } },
          { $skip: (page - 1) * limit },
          { $limit: limit },
        ],
        total: [{ $count: "count" }],
      },
    },
  ]);
  const total = result.total[0]?.count || 0;
  return {
    data: result.data.map((b) => serializeBundle(b)),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
export async function saveBundle(id, input) {
  await ensureBundleStorage();
  return withCatalogTransaction(async (session) => {
    const old = id
      ? await Bundle.findOne(bundleLookup(id)).session(session)
      : null;
    if (id && !old) throw new ApiError(404, "Bundle not found");
    const data = await bundleInput(input, old?.toObject());
    await validateMembers(data.products, session);
    if (id) {
      old.set(data);
      await old.save({ session });
      return String(old._id);
    }
    const [created] = await Bundle.create([data], { session });
    return String(created._id);
  });
}
