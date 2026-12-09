import { ApiError } from "./apiResponse.js";
import { parse, colorVariantsSchema, slugify } from "./adminValidation.js";
import Product from "../models/Product.js";
import mongoose from "mongoose";
import { calculatePricing } from "./pricing.js";
export function ownColorVariant(product) {
  const variants = product.colorVariants?.length
    ? product.colorVariants
    : legacyColorVariants(product);
  const selected =
    variants.find((v) => v.slug === product.defaultColor) || variants[0];
  return {
    name: selected.name,
    slug: product.defaultColor || selected.slug,
    hex: selected.hex,
    videos: product.videos || [],
    images: legacyGallery(product),
    productId: String(product._id),
    productName: product.name,
    productSlug: product.slug,
    price: product.price,
    currency: product.currency || "USD",
    ...calculatePricing(product),
  };
}
export async function serializeProducts(values) {
  const products = values.map((p) =>
    typeof p.toObject === "function" ? p.toObject() : p,
  );
  const ids = [
    ...new Set(
      products
        .filter((p) => p.productGroupId)
        .map((p) => String(p.productGroupId)),
    ),
  ];
  const alternatives = new Map();
  if (ids.length) {
    const siblings = await Product.find({
      productGroupId: mongoose.trusted({
        $in: ids.map((id) => new mongoose.Types.ObjectId(id)),
      }),
      archivedAt: mongoose.trusted({ $exists: false }),
    })
      .select(
        "productGroupId name slug defaultColor images productImages colorOptions colors colorVariants videos price currency discountEnabled discountPercentage",
      )
      .sort({ _id: 1 })
      .lean();
    for (const p of siblings) {
      const key = String(p.productGroupId);
      if (!alternatives.has(key)) alternatives.set(key, []);
      alternatives.get(key).push(ownColorVariant(p));
    }
  }
  return products.map((p) =>
    serializeProduct(
      p,
      p.productGroupId
        ? alternatives.get(String(p.productGroupId)) || []
        : undefined,
    ),
  );
}
export function legacyGallery(product) {
  return product.images?.length
    ? [...product.images]
    : [...(product.productImages || [])];
}
export function legacyColorVariants(product) {
  const gallery = legacyGallery(product),
    used = new Set();
  const colors = product.colorOptions?.length
    ? product.colorOptions
    : product.colors?.length
      ? product.colors.map((name) => ({ name, hex: "#808080" }))
      : [{ name: "Default", hex: "#808080" }];
  return colors.map((color, i) => {
    const base = slugify(color.name) || "color-" + (i + 1);
    let slug = base,
      n = 2;
    while (used.has(slug)) slug = base + "-" + n++;
    used.add(slug);
    return {
      name: color.name,
      hex: color.hex || "#808080",
      slug,
      images: [...gallery],
    };
  });
}
export function serializeProduct(value, related) {
  const product =
    typeof value.toObject === "function" ? value.toObject() : value;
  const { creationKey, creationFingerprint, bundleRevision, ...safeProduct } =
    product;
  const colorVariants =
    related ??
    (product.colorVariants?.length
      ? product.colorVariants.map((v) => ({ ...v, images: [...v.images] }))
      : legacyColorVariants(product));
  const selected =
    colorVariants.find((v) => v.slug === product.defaultColor) ||
    colorVariants[0];
  const images = product.productGroupId
    ? legacyGallery(product)
    : selected?.images?.length
      ? [...selected.images]
      : legacyGallery(product);
  return {
    ...safeProduct,
    videos: product.videos || [],
    ...calculatePricing(product),
    ...(product.productGroupId
      ? {
          productGroupId: String(product.productGroupId),
          colorCount: colorVariants.length,
        }
      : {}),
    _id: String(product._id),
    colorVariants,
    defaultColor: product.defaultColor || selected?.slug,
    images,
    productImages: [...images],
  };
}
export function normalizeColorInput(body, existing, merged) {
  const writableVariants = (values) =>
    Array.isArray(values)
      ? values.map((v) => {
          if (!v || typeof v !== "object" || Array.isArray(v)) return v;
          const {
            videos,
            productName,
            price,
            currency,
            discountEnabled,
            discountPercentage,
            discountedPrice,
            finalPrice,
            discountAmount,
            ...writable
          } = v;
          return writable;
        })
      : values;
  let variants = writableVariants(
    body.colorVariants ?? existing?.colorVariants,
  );
  if (Object.hasOwn(body, "colorVariants"))
    variants = parse(colorVariantsSchema, writableVariants(body.colorVariants));
  if (variants?.length) {
    variants = parse(colorVariantsSchema, variants).map((v) => ({
      ...v,
      images: [...v.images],
    }));
    const selectedSlug =
      body.defaultColor ?? existing?.defaultColor ?? variants[0].slug;
    const selected = variants.find((v) => v.slug === selectedSlug);
    if (!selected)
      throw new ApiError(
        400,
        "defaultColor must reference an existing color variant slug",
      );
    if (!Object.hasOwn(body, "colorVariants")) {
      // Old image editors update the default gallery only; retain every other color gallery.
      if (Object.hasOwn(body, "images") || Object.hasOwn(body, "productImages"))
        selected.images = body.images ?? body.productImages;
      if (Object.hasOwn(body, "colors")) {
        const sent = body.colors;
        if (
          !Array.isArray(sent) ||
          JSON.stringify(
            sent.map((c) => (typeof c === "string" ? c : c?.name)),
          ) !== JSON.stringify(variants.map((v) => v.name))
        )
          throw new ApiError(
            409,
            "Edit colorVariants to change colors without losing their galleries",
          );
      }
      variants = parse(colorVariantsSchema, variants);
    }
    const chosen = variants.find((v) => v.slug === selectedSlug);
    return {
      ...merged,
      colorVariants: variants,
      defaultColor: selectedSlug,
      images: [...chosen.images],
      colors: variants.map((v) => ({ name: v.name, hex: v.hex })),
    };
  }
  if (Object.hasOwn(body, "defaultColor"))
    throw new ApiError(400, "defaultColor requires colorVariants");
  // Legacy requests remain supported, including productImages-only callers.
  const images = Object.hasOwn(body, "images")
    ? body.images
    : Object.hasOwn(body, "productImages")
      ? body.productImages
      : merged.images?.length
        ? merged.images
        : existing?.productImages;
  return { ...merged, images };
}
