import mongoose from "mongoose";
import { createHash } from "node:crypto";
import Product from "../models/Product.js";
import { ApiError } from "../utils/apiResponse.js";
import {
  legacyColorVariants,
  serializeProducts,
  ownColorVariant,
} from "../utils/productColors.js";
import { assertOptionalLegacyId } from "./productIdentityIndexes.js";

export async function withCatalogTransaction(action, multiple = true) {
  if (!multiple) return action(null);
  const hello = await mongoose.connection.db.command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid")
    throw new ApiError(
      503,
      "This operation requires Atlas or a MongoDB replica set for atomic changes. No changes were made.",
    );
  await Product.init();
  return mongoose.connection.transaction(action);
}
export const variantsOf = (p) =>
  p.colorVariants?.length ? p.colorVariants : legacyColorVariants(p);
export function baseName(name, colors = []) {
  let result = name.trim(),
    changed = true;
  while (changed) {
    changed = false;
    for (const color of colors) {
      const suffix = " - " + color.name;
      if (result.toLowerCase().endsWith(suffix.toLowerCase())) {
        result = result.slice(0, -suffix.length).trim();
        changed = true;
      }
    }
  }
  if (!result) throw new ApiError(400, "A base product name is required");
  return result;
}
export function colorName(base, color) {
  const name = baseName(base, [color]) + " - " + color.name;
  if (name.length > 223)
    throw new ApiError(
      400,
      "Color-specific product name exceeds 223 characters",
    );
  return name;
}
export function colorSlug(base, color) {
  let value = base;
  while (value.endsWith("-" + color.slug))
    value = value.slice(0, -(color.slug.length + 1));
  const slug = value + "-" + color.slug;
  if (slug.length > 120)
    throw new ApiError(
      400,
      "Color-specific product slug exceeds 120 characters",
    );
  return slug;
}
export function baseSlug(value, colors) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const color of colors)
      if (
        value.length > color.slug.length + 1 &&
        value.endsWith("-" + color.slug)
      ) {
        value = value.slice(0, -(color.slug.length + 1));
        changed = true;
      }
  }
  return value;
}
const fingerprint = (data) =>
  createHash("sha256").update(JSON.stringify(data)).digest("hex");
async function priorCreation(creationKey, digest) {
  if (creationKey === undefined) return null;
  if (
    typeof creationKey !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
      creationKey,
    )
  )
    throw new ApiError(400, "Invalid product creation key");
  const prior = await Product.findOne({ creationKey })
    .select("+creationFingerprint")
    .lean();
  if (!prior) return null;
  if (prior.creationFingerprint !== digest)
    throw new ApiError(
      409,
      "Creation key was already used for different product data",
    );
  return (await serializeProducts([prior]))[0];
}
export function colorRecord(
  data,
  variant,
  { _id, productGroupId, base, slug, stockQuantity = 0, inStock = false },
) {
  const {
    id,
    _id: ignored,
    createdAt,
    updatedAt,
    creationKey,
    creationFingerprint,
    archivedAt,
    bundleRevision,
    productImages,
    material,
    ...copied
  } = data;
  const own = {
    name: variant.name,
    slug: variant.slug,
    hex: variant.hex,
    images: [...variant.images],
  };
  return {
    ...copied,
    _id,
    productGroupId,
    baseProductName: base,
    name: colorName(base, own),
    slug,
    defaultColor: own.slug,
    images: own.images,
    colors: [own.name],
    colorOptions: [{ name: own.name, hex: own.hex }],
    colorVariants: [own],
    stockQuantity,
    inStock: stockQuantity > 0 && inStock,
  };
}
export async function createColorProducts(
  data,
  { creationKey, afterCreate, fingerprintExtra } = {},
) {
  await Product.init();
  const variants = variantsOf(data),
    digest = fingerprint(
      fingerprintExtra === undefined
        ? data
        : { data, memberships: fingerprintExtra },
    );
  const prior = await priorCreation(creationKey, digest);
  if (prior) return prior;
  if (variants.some((v) => v.productId))
    throw new ApiError(400, "New colors cannot reuse existing product IDs");
  const groupId = new mongoose.Types.ObjectId(),
    base = baseName(data.name, variants),
    groupSlug = baseSlug(data.slug, variants);
  const defaultColor = data.defaultColor || variants[0].slug;
  const records = variants.map((v) => {
    const primary = v.slug === defaultColor;
    const _id = primary ? groupId : new mongoose.Types.ObjectId();
    const record = colorRecord(data, v, {
      _id,
      productGroupId: groupId,
      base,
      slug: v.productSlug || colorSlug(groupSlug, v),
      stockQuantity: primary ? data.stockQuantity : 0,
      inStock: primary && data.inStock,
    });
    record.groupSlug = groupSlug;
    if (primary) {
      if (data.id) record.id = data.id;
      if (creationKey) {
        record.creationKey = creationKey;
        record.creationFingerprint = digest;
      }
    }
    return record;
  });
  if (new Set(records.map((p) => p.slug)).size !== records.length)
    throw new ApiError(400, "Color product slugs must be unique");
  if (records.length > 1 || !data.id)
    await assertOptionalLegacyId(Product.collection);
  try {
    await withCatalogTransaction(
      async (session) => {
        await Product.create(
          records,
          session ? { session, ordered: true } : {},
        );
        if (afterCreate) await afterCreate(records, session);
      },
      records.length > 1 || Boolean(afterCreate),
    );
  } catch (error) {
    if (error.code === 11000 && creationKey) {
      const retry = await priorCreation(creationKey, digest);
      if (retry) return retry;
    }
    throw error;
  }
  return (await serializeProducts([await Product.findById(groupId).lean()]))[0];
}
export async function addColorProduct(source, variant, { creationKey } = {}) {
  if (!source.productGroupId)
    throw new ApiError(
      409,
      "Review and apply the legacy color migration before adding a family color",
    );
  await Product.init();
  const digest = fingerprint({ source: String(source._id), variant });
  const prior = await priorCreation(creationKey, digest);
  if (prior) return prior;
  await assertOptionalLegacyId(Product.collection);
  const base = baseName(source.name, [ownColorVariant(source)]);
  const record = colorRecord(source, variant, {
    _id: new mongoose.Types.ObjectId(),
    productGroupId: source.productGroupId,
    base,
    slug:
      variant.productSlug ||
      colorSlug(
        source.groupSlug || baseSlug(source.slug, [ownColorVariant(source)]),
        variant,
      ),
  });
  if (creationKey) {
    record.creationKey = creationKey;
    record.creationFingerprint = digest;
  }
  try {
    await Product.create(record);
  } catch (error) {
    if (error.code === 11000 && creationKey) {
      const retry = await priorCreation(creationKey, digest);
      if (retry) return retry;
    }
    throw error;
  }
  return (
    await serializeProducts([await Product.findById(record._id).lean()])
  )[0];
}
export async function archiveColor(product) {
  // Archival affects one document; alternatives are derived from active siblings at read time.
  await Product.updateOne(
    { _id: product._id },
    { $set: { archivedAt: new Date(), inStock: false } },
  );
}
