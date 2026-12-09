import { ensureVideo } from "../services/videoService.js";
import { withVideoDefaults } from "../utils/videoFields.js";
import { productLookup } from "../utils/productIdentity.js";
import { assertOptionalLegacyId } from "../services/productIdentityIndexes.js";
import { assertValidPricing } from "../utils/pricing.js";
import Bundle from "../models/Bundle.js";
import { ensureBundleStorage } from "../services/bundleStorage.js";
import {
  bundleIdsSchema,
  setProductBundles,
  bundlesForProduct,
  assertNotBundled,
} from "../services/bundles.js";
import {
  createColorProducts,
  addColorProduct,
  archiveColor,
  baseName,
  withCatalogTransaction,
} from "../services/productGroups.js";
import {
  serializeProduct,
  serializeProducts,
  ownColorVariant,
  normalizeColorInput,
} from "../utils/productColors.js";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import Category from "../models/Category.js";
import Collection from "../models/Collection.js";
import User from "../models/User.js";
import { ok, ApiError } from "../utils/apiResponse.js";
import {
  parse,
  taxonomySchema,
  productSchema,
  colorVariantsSchema,
  slugify,
  queryPage,
  literal,
} from "../utils/adminValidation.js";
import { listProducts } from "../utils/productQuery.js";
import { ensureImage, listMedia } from "../services/mediaService.js";
const identifier = (id) => {
  if (!mongoose.isObjectIdOrHexString(id))
    throw new ApiError(404, "Record not found");
  return id;
};
const pick = (data, keys) =>
  Object.fromEntries(
    keys.filter((k) => data[k] !== undefined).map((k) => [k, data[k]]),
  );
const pagination = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});
export const getProducts = async (req, res) => {
  const { grouped, ...query } = req.query;
  if (grouped !== undefined && grouped !== "true")
    throw new ApiError(400, "grouped must be true");
  const { data, pagination } = await listProducts(query);
  return ok(res, data, 200, { pagination });
};
export async function getProduct(req, res) {
  const p = await Product.findOne(
    productLookup(req.params.id, { allowSlug: true }),
  ).lean();
  if (!p || p.archivedAt) throw new ApiError(404, "Product not found");
  return ok(res, {
    ...(await serializeProducts([p]))[0],
    bundles: await bundlesForProduct(p._id, true),
  });
}
async function productInput(body, existing) {
  if (!body || Array.isArray(body) || typeof body !== "object")
    throw new ApiError(400, "Product object required");
  const keys = Object.keys(productSchema.shape);
  const old = existing ? pick(existing, keys) : {};
  if (existing?.colorOptions?.length) old.colors = existing.colorOptions;
  if (existing && body.id !== undefined && body.id !== existing.id)
    throw new ApiError(409, "Product ID is immutable after creation");
  let merged = normalizeColorInput(body, existing, { ...old, ...body });
  delete merged.material;
  if (!existing && !merged.slug && typeof merged.name === "string")
    merged.slug = slugify(merged.name);
  let data = parse(productSchema, merged);
  assertValidPricing(data);
  delete data.material;
  if (!(await Category.exists({ slug: data.category })))
    throw new ApiError(400, "Choose an existing category");
  data.collections = [...new Set(data.collections)];
  data.modiweekDays = [...new Set(data.modiweekDays)];
  const all = await Collection.find().lean(),
    bySlug = new Map(all.map((c) => [c.slug, c]));
  const best = bySlug.has("best-sellers")
    ? "best-sellers"
    : bySlug.has("best-seller")
      ? "best-seller"
      : null;
  // Explicit flag wins. Otherwise membership wins when collections were edited.
  if (Object.hasOwn(body, "isBestSeller")) {
    if (data.isBestSeller) {
      if (!best)
        throw new ApiError(
          400,
          "Create a best-sellers collection before enabling Best seller",
        );
      data.collections = [...new Set([...data.collections, best])];
    } else
      data.collections = data.collections.filter(
        (c) => !["best-sellers", "best-seller"].includes(c),
      );
  } else if (Object.hasOwn(body, "collections"))
    data.isBestSeller = data.collections.some((c) =>
      ["best-sellers", "best-seller"].includes(c),
    );
  if (!data.collections.length)
    throw new ApiError(400, "Choose at least one collection");
  if (data.collections.some((c) => !bySlug.has(c)))
    throw new ApiError(400, "One or more collections do not exist");
  if (data.modiweekDays.length) {
    const mw = bySlug.get("modiweek");
    if (
      !data.collections.includes("modiweek") ||
      !mw ||
      data.modiweekDays.some((d) => !mw.items?.some((i) => i.slug === d))
    )
      throw new ApiError(
        400,
        "Modiweek days must exist and require the parent modiweek collection",
      );
  }
  for (const image of new Set([
    ...(data.images || []),
    ...(data.colorVariants || []).flatMap((v) => v.images),
  ]))
    await ensureImage(image);
  for (const video of data.videos) await ensureVideo(video);
  delete data.productImages;
  data.colorOptions = data.colors.map((c) =>
    typeof c === "string"
      ? {
          name: c,
          hex:
            existing?.colorOptions?.find((o) => o.name === c)?.hex || "#808080",
        }
      : c,
  );
  data.colors = data.colorOptions.map((c) => c.name);
  data.sizes = [...new Set(data.sizes)];
  if (
    new Set(data.colors.map((c) => c.toLowerCase())).size !== data.colors.length
  )
    throw new ApiError(400, "Color names must be unique");
  data.inStock = data.stockQuantity === 0 ? false : data.inStock;
  return data;
}
export async function createProduct(req, res) {
  const { creationKey, bundleIds, colorBundleMemberships, ...body } =
    req.body || {};
  const data = await productInput(body);
  const perColor = {};
  if (bundleIds !== undefined)
    perColor[data.defaultColor || ""] = parse(bundleIdsSchema, bundleIds);
  if (data.colorVariants?.length > 1 && bundleIds?.length)
    throw new ApiError(
      400,
      "Select bundle memberships separately for each color",
    );
  if (colorBundleMemberships !== undefined) {
    if (
      !colorBundleMemberships ||
      Array.isArray(colorBundleMemberships) ||
      typeof colorBundleMemberships !== "object"
    )
      throw new ApiError(400, "Per-color memberships must be an object");
    for (const [slug, ids] of Object.entries(colorBundleMemberships)) {
      if (!data.colorVariants?.some((v) => v.slug === slug))
        throw new ApiError(400, "Unknown color membership: " + slug);
      perColor[slug] = parse(bundleIdsSchema, ids);
    }
  }
  const hasMemberships = Object.values(perColor).some((ids) => ids.length);
  if (hasMemberships) await ensureBundleStorage();
  const afterCreate = hasMemberships
    ? async (records, session) => {
        for (const record of records)
          await setProductBundles(
            record._id,
            perColor[record.defaultColor] || [],
            session,
          );
      }
    : undefined;
  if (data.colorVariants?.length)
    return ok(
      res,
      await createColorProducts(data, {
        creationKey,
        afterCreate,
        fingerprintExtra: Object.keys(perColor).length ? perColor : undefined,
      }),
      201,
    );
  if (!data.id) await assertOptionalLegacyId(Product.collection);
  if (hasMemberships) {
    const p = await withCatalogTransaction(async (session) => {
      const [p] = await Product.create([data], { session });
      await setProductBundles(
        p._id,
        perColor[data.defaultColor || ""] || [],
        session,
      );
      return p;
    });
    return ok(res, serializeProduct(p), 201);
  }
  return ok(res, serializeProduct(await Product.create(data)), 201);
}
export async function updateProduct(req, res) {
  const hasMemberships = Object.hasOwn(req.body || {}, "bundleIds");
  if (hasMemberships) {
    parse(bundleIdsSchema, req.body.bundleIds);
    await ensureBundleStorage();
  }
  const persist = async (session) => {
    const old = await Product.findOne(
      productLookup(req.params.id, { allowSlug: true }),
    )
      .session(session)
      .lean();
    if (!old || old.archivedAt) throw new ApiError(404, "Product not found");
    const { confirmRemovedColors, bundleIds, ...body } = structuredClone(
      req.body || {},
    );
    let validationSource = old;
    if (old.productGroupId) {
      const { productId, productSlug, ...own } = ownColorVariant(old);
      validationSource = {
        ...old,
        colorVariants: [own],
        defaultColor: own.slug,
      };
      if (body.colorVariants && body.colorVariants.length !== 1)
        throw new ApiError(
          400,
          "Edit only this product's color. Use Add related color to create another product.",
        );
      if (
        body.colorVariants?.[0]?.productId &&
        body.colorVariants[0].productId !== String(old._id)
      )
        throw new ApiError(400, "This color ID belongs to another product");
    } else if (
      body.colorVariants?.length === 1 &&
      old.colorVariants?.length > 1
    ) {
      // A legacy edit must not discard unconverted galleries or generate siblings implicitly.
      const previousMain = old.defaultColor || old.colorVariants[0].slug;
      body.colorVariants = old.colorVariants.map((v) =>
        v.slug === previousMain ? body.colorVariants[0] : v,
      );
    }
    const data = await productInput(body, validationSource);
    if (old.productGroupId) {
      const { productId, productSlug, ...own } = data.colorVariants[0];
      data.colorVariants = [own];
      data.images = own.images;
      if (productSlug && !Object.hasOwn(body, "slug")) data.slug = productSlug;
    }
    const saved = await Product.findOneAndUpdate(
      { _id: old._id },
      { $set: data },
      { new: true, runValidators: true, session },
    );
    if (bundleIds !== undefined)
      await setProductBundles(old._id, bundleIds, session);
    return saved;
  };
  const saved = hasMemberships
    ? await withCatalogTransaction(persist)
    : await persist(null);
  return ok(res, (await serializeProducts([saved]))[0]);
}
export async function addProductColor(req, res) {
  const old = await Product.findOne(
    productLookup(req.params.id, { allowSlug: true }),
  ).lean();
  if (!old || old.archivedAt) throw new ApiError(404, "Product not found");
  const { creationKey, ...body } = req.body || {};
  const [variant] = parse(colorVariantsSchema, [body]);
  if (variant.productId)
    throw new ApiError(400, "New colors cannot reuse an existing product ID");
  for (const image of variant.images) await ensureImage(image);
  return ok(res, await addColorProduct(old, variant, { creationKey }), 201);
}
export async function deleteProduct(req, res) {
  const p = await Product.findOne(
    productLookup(req.params.id, { allowSlug: true }),
  );
  if (!p) throw new ApiError(404, "Product not found");
  if (await Bundle.exists({ "products.productId": p._id }))
    await assertNotBundled(p._id, null);
  // Standalone legacy catalogs retain their existing single-row archive behavior.
  // Replica-set deployments serialize against bundle membership writes on the same Product row.
  const hello = await mongoose.connection.db.command({ hello: 1 });
  if (hello.setName || hello.msg === "isdbgrid")
    await withCatalogTransaction(async (session) => {
      await assertNotBundled(p._id, session);
      await Product.updateOne(
        { _id: p._id },
        { $set: { archivedAt: new Date(), inStock: false } },
        { session },
      );
    });
  else if (p.productGroupId) await archiveColor(p.toObject());
  else
    await Product.updateOne(
      { _id: p._id },
      { $set: { archivedAt: new Date(), inStock: false } },
    );
  return ok(res, {
    message: "Color archived; product references and images retained",
  });
}
export async function duplicateProduct(req, res) {
  const old = await Product.findOne(
    productLookup(req.params.id, { allowSlug: true }),
  ).lean();
  if (!old || old.archivedAt) throw new ApiError(404, "Product not found");
  const data = pick(old, Object.keys(productSchema.shape));
  delete data.id;
  const { productId, productSlug, ...own } = ownColorVariant(old);
  data.name = baseName(old.name, [own]) + " (copy)";
  data.slug = old.slug + "-copy-" + Date.now();
  data.colorVariants = [{ ...own, productSlug: data.slug }];
  data.defaultColor = own.slug;
  data.stockQuantity = 0;
  data.inStock = false;
  return ok(res, await createColorProducts(await productInput(data)), 201);
}
export function taxonomy(kind) {
  const Model = kind === "categories" ? Category : Collection,
    field = kind === "categories" ? "category" : "collections";
  return {
    list: async (req, res) => {
      const { page, limit, search } = queryPage(req.query);
      const filter = search ? { name: literal(search) } : {};
      const [rows, total] = await Promise.all([
        Model.find(filter)
          .sort({ name: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        Model.countDocuments(filter),
      ]);
      const data = await Promise.all(
        rows.map(async (r) => ({
          ...withVideoDefaults(r),
          productsCount: await Product.countDocuments({ [field]: r.slug }),
        })),
      );
      return ok(res, data, 200, { pagination: pagination(page, limit, total) });
    },
    create: async (req, res) => {
      const input = { ...req.body };
      if (!input.slug && typeof input.name === "string")
        input.slug = slugify(input.name);
      const data = parse(taxonomySchema, input);
      if (
        kind === "categories" &&
        (data.headerImage !== undefined || data.items !== undefined)
      )
        throw new ApiError(
          400,
          "Categories do not support nested items or header images",
        );
      await validateTaxonomyImages(data);
      return ok(res, await Model.create(data), 201);
    },
    update: async (req, res) => {
      const old = await Model.findById(identifier(req.params.id)).lean();
      if (!old) throw new ApiError(404, "Record not found");
      const keys =
        kind === "categories"
          ? ["name", "slug", "description", "image", "videos"]
          : [
              "name",
              "slug",
              "description",
              "image",
              "headerImage",
              "items",
              "videos",
            ];
      const data = parse(taxonomySchema, { ...pick(old, keys), ...req.body });
      if (Object.keys(req.body).some((k) => !keys.includes(k)))
        throw new ApiError(400, "Unknown field");
      if (
        old.slug !== data.slug &&
        (await Product.exists({ [field]: old.slug }))
      )
        throw new ApiError(
          409,
          "Slug is assigned to products. Reassign those products before changing it",
        );
      if (kind === "collections") {
        const removed = (old.items || []).filter(
          (i) => !data.items?.some((n) => n.slug === i.slug),
        );
        if (
          old.slug === "modiweek" &&
          removed.length &&
          (await Product.exists({
            modiweekDays: mongoose.trusted({ $in: removed.map((i) => i.slug) }),
          }))
        )
          throw new ApiError(
            409,
            "A removed or renamed day is assigned to products. Reassign them first",
          );
      }
      await validateTaxonomyImages(data);
      return ok(
        res,
        await Model.findByIdAndUpdate(
          old._id,
          { $set: data },
          { new: true, runValidators: true },
        ),
      );
    },
    remove: async (req, res) => {
      const old = await Model.findById(identifier(req.params.id));
      if (!old) throw new ApiError(404, "Record not found");
      if (await Product.exists({ [field]: old.slug }))
        throw new ApiError(409, "Reassign or delete assigned products first");
      await Model.deleteOne({ _id: old._id });
      return ok(res, {
        message: "Record deleted; images retained in media library",
      });
    },
  };
}
async function validateTaxonomyImages(data) {
  for (const url of [
    ...(data.videos || []),
    ...(data.items || []).flatMap((item) => item.videos || []),
  ])
    await ensureVideo(url);
  const slugs = data.items?.map((i) => i.slug) || [];
  if (new Set(slugs).size !== slugs.length)
    throw new ApiError(400, "Nested item slugs must be unique");
  for (const image of [
    data.image,
    data.headerImage,
    ...(data.items || []).flatMap((i) => [i.image, i.headerImage]),
  ].filter(Boolean))
    await ensureImage(image);
}
export async function users(req, res) {
  const { page, limit, search } = queryPage(req.query);
  const filter = search
    ? { $or: [{ name: literal(search) }, { email: literal(search) }] }
    : {};
  const [data, total] = await Promise.all([
    User.find(filter)
      .select("name email role createdAt updatedAt")
      .sort({ createdAt: -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);
  return ok(
    res,
    data.map((u) => ({ ...u, role: u.role || "customer" })),
    200,
    { pagination: pagination(page, limit, total) },
  );
}
export async function dashboard(_req, res) {
  const active = { archivedAt: mongoose.trusted({ $exists: false }) };
  const [
    totalProducts,
    totalCategories,
    totalCollections,
    totalUsers,
    inStockProducts,
    outOfStockProducts,
    lowStockProducts,
    newProducts,
    bestSellerProducts,
    categoryDistribution,
  ] = await Promise.all([
    Product.countDocuments(active),
    Category.countDocuments(),
    Collection.countDocuments(),
    User.countDocuments(),
    Product.countDocuments({ ...active, inStock: true }),
    Product.countDocuments({ ...active, inStock: false }),
    Product.countDocuments({
      ...active,
      stockQuantity: mongoose.trusted({ $gt: 0, $lte: 5 }),
    }),
    Product.countDocuments({ ...active, isNew: true }),
    Product.countDocuments({ ...active, isBestSeller: true }),
    Product.aggregate([
      { $match: active },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);
  const cats = await Category.find().lean();
  return ok(res, {
    totalProducts,
    totalCategories,
    totalCollections,
    totalUsers,
    inStockProducts,
    outOfStockProducts,
    lowStockProducts,
    newProducts,
    bestSellerProducts,
    lowStockThreshold: 5,
    categoryDistribution: categoryDistribution.map((c) => ({
      name: cats.find((t) => t.slug === c._id)?.name || c._id,
      count: c.count,
    })),
    inventory: [
      { name: "Available", count: inStockProducts },
      { name: "Unavailable", count: outOfStockProducts },
    ],
  });
}
export async function media(req, res) {
  const { page, limit, search } = queryPage(req.query, ["type"]);
  const type = req.query.type || "all";
  if (!["all", "image", "video"].includes(type))
    throw new ApiError(400, "type must be all, image or video");
  const all = (await listMedia(type))
    .filter(
      (i) =>
        (i.originalFilename || i.filename)
          .toLowerCase()
          .includes(search.toLowerCase()) ||
        i.filename.toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return ok(res, all.slice((page - 1) * limit, page * limit), 200, {
    pagination: pagination(page, limit, all.length),
  });
}
