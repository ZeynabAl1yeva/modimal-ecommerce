import { videoUrlsSchema } from "./videoFields.js";
import { z } from "zod";
import { isMoneyValue } from "./pricing.js";
import { ApiError } from "./apiResponse.js";
export const slugify = (v) =>
  v
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const text = z.string().trim().min(1).max(5000);
const slug = z
  .string()
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const image = z
  .string()
  .regex(/^\/images\/[a-z0-9-]+\.(png|jpg|jpeg|webp|svg)$/)
  .or(z.literal(""));
const item = z
  .object({
    videos: videoUrlsSchema,
    name: text.max(120),
    slug,
    image: image.optional().default(""),
    headerImage: image.optional().default(""),
  })
  .strict();
export const taxonomySchema = z
  .object({
    videos: videoUrlsSchema,
    name: text.max(120),
    slug,
    description: text,
    image: image.optional().default(""),
    headerImage: image.optional(),
    items: z.array(item).max(31).optional(),
  })
  .strict();
export const colorVariantsSchema = z
  .array(
    z
      .object({
        name: text.max(60),
        slug,
        hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        productId: z
          .string()
          .regex(/^[a-f0-9]{24}$/i)
          .optional(),
        productSlug: slug.optional(),
        images: z
          .array(image)
          .min(1)
          .max(20)
          .refine(
            (a) => a.every(Boolean) && new Set(a).size === a.length,
            "Use unique, nonempty image URLs within each color",
          ),
      })
      .strict(),
  )
  .min(1)
  .max(50)
  .superRefine((variants, ctx) => {
    const slugs = new Set(),
      names = new Set();
    variants.forEach((v, i) => {
      if (slugs.has(v.slug))
        ctx.addIssue({
          code: "custom",
          path: [i, "slug"],
          message: "Color slugs must be unique",
        });
      if (names.has(v.name.toLowerCase()))
        ctx.addIssue({
          code: "custom",
          path: [i, "name"],
          message: "Color names must be unique",
        });
      slugs.add(v.slug);
      names.add(v.name.toLowerCase());
    });
  });
export const productSchema = z
  .object({
    id: z
      .string()
      .regex(/^MOD-\d{3,}$/)
      .optional(),
    videos: videoUrlsSchema,
    name: text.max(223),
    subtitle: z.string().max(200).optional(),
    slug,
    description: text,
    price: z
      .number()
      .finite()
      .min(0)
      .max(100000)
      .refine(isMoneyValue, "Price must have at most two decimals"),
    currency: z.literal("USD").default("USD"),
    discountEnabled: z.boolean().default(false),
    discountPercentage: z.number().finite().min(0).max(100).default(0),
    category: slug,
    collections: z.array(slug).min(1).max(50),
    modiweekDays: z.array(slug).max(31).default([]),
    images: z
      .array(image)
      .min(1)
      .max(20)
      .refine((a) => a.every(Boolean), "Choose at least one image"),
    colorVariants: colorVariantsSchema.optional(),
    defaultColor: slug.optional(),
    productImages: z.array(image).min(1).max(20).optional(),
    colors: z
      .array(
        z.union([
          z.string().trim().min(1).max(60),
          z
            .object({
              name: text.max(60),
              hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
            })
            .strict(),
        ]),
      )
      .min(1)
      .max(50),
    sizes: z.array(text.max(30)).min(1).max(30),
    inStock: z.boolean().default(true),
    stockQuantity: z.number().int().min(0).max(1000000),
    careInstructions: text,
    fitting: text,
    productDetailsDescription: z.string().max(5000).optional(),
    productDetails: z.array(text).min(1).max(30),
    shippingAndReturns: text,
    isBestSeller: z.boolean().default(false),
    isNew: z.boolean().default(false),
  })
  .strict();
export function parse(schema, body) {
  const r = schema.safeParse(body);
  if (!r.success)
    throw new ApiError(
      400,
      r.error.issues.map((i) => i.path.join(".") + ": " + i.message).join("; "),
    );
  return r.data;
}
export function queryPage(query, allowed = []) {
  for (const [k, v] of Object.entries(query))
    if (
      !["search", "page", "limit", ...allowed].includes(k) ||
      typeof v !== "string" ||
      v.length > 200
    )
      throw new ApiError(400, "Invalid query parameter: " + k);
  const page = Number(query.page || 1),
    limit = Number(query.limit || 20);
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 1000000 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    throw new ApiError(400, "Invalid pagination");
  return { page, limit, search: query.search?.trim() || "" };
}
export const literal = (s) =>
  new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
