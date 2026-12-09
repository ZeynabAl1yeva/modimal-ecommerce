import { z } from "zod";
import type { Product } from "../types";
export const slugify = (v: string) =>
  v
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const required = z.string().trim().min(1, "This field is required");
export const editorSchema = z
  .object({
    videos: z
      .array(z.string().regex(/^\/videos\/upload-[a-z0-9-]+\.mp4$/))
      .max(20)
      .refine((v) => new Set(v).size === v.length, "Remove duplicate videos"),
    name: required.max(223),
    subtitle: z.string().max(200).optional(),
    slug: required.regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Use lowercase letters, numbers and hyphens",
    ),
    description: required,
    price: z
      .number()
      .min(0)
      .max(100000)
      .refine(
        (n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-7,
        "Use at most 2 decimal places",
      ),
    currency: z.literal("USD"),
    discountEnabled: z.boolean(),
    discountPercentage: z
      .number()
      .finite()
      .min(0, "Use a percentage from 0 to 100")
      .max(100, "Discount cannot exceed 100%"),
    category: required,
    collections: z.array(z.string()).min(1, "Choose at least one collection"),
    modiweekDays: z.array(z.string()),
    colorVariants: z
      .array(
        z.object({
          name: required.max(60),
          productId: z
            .string()
            .regex(/^[a-f0-9]{24}$/i)
            .optional(),
          productSlug: z
            .string()
            .max(120)
            .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
            .or(z.literal(""))
            .optional(),
          slug: required
            .max(120)
            .regex(
              /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
              "Use lowercase letters, numbers and hyphens",
            ),
          hex: z
            .string()
            .regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit hex color"),
          images: z
            .array(
              z
                .string()
                .regex(
                  /^\/images\/[a-z0-9-]+\.(png|jpg|jpeg|webp|svg)$/,
                  "Choose an existing backend image",
                ),
            )
            .min(1, "Add at least one image for this color")
            .max(20)
            .refine(
              (a) => new Set(a).size === a.length,
              "Remove duplicate images within this color",
            ),
        }),
      )
      .min(1, "Add at least one color")
      .max(50),
    defaultColor: z.string().min(1, "Choose a default color"),
    sizes: z.array(z.string().trim().min(1)).min(1, "Choose at least one size"),
    inStock: z.boolean(),
    stockQuantity: z.number().int().min(0).max(1000000),
    careInstructions: required,
    fitting: required,
    productDetailsDescription: z.string().max(5000).optional(),
    details: z
      .array(z.object({ value: required }))
      .min(1, "Add at least one detail"),
    shippingAndReturns: required,
    isBestSeller: z.boolean(),
    isNew: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.discountEnabled && data.discountPercentage <= 0)
      ctx.addIssue({
        code: "custom",
        path: ["discountPercentage"],
        message: "An enabled discount must be greater than 0% and at most 100%",
      });
    const slugs = new Set<string>(),
      names = new Set<string>();
    data.colorVariants.forEach((v, i) => {
      if (slugs.has(v.slug))
        ctx.addIssue({
          code: "custom",
          path: ["colorVariants", i, "slug"],
          message: "Color slugs must be unique",
        });
      if (names.has(v.name.toLowerCase()))
        ctx.addIssue({
          code: "custom",
          path: ["colorVariants", i, "name"],
          message: "Color names must be unique",
        });
      slugs.add(v.slug);
      names.add(v.name.toLowerCase());
    });
    if (!data.colorVariants.some((v) => v.slug === data.defaultColor))
      ctx.addIssue({
        code: "custom",
        path: ["defaultColor"],
        message: "Choose an existing color as default",
      });
  });
export type Draft = z.infer<typeof editorSchema>;
export const newDraft = (): Draft => ({
  videos: [],
  name: "",
  subtitle: "",
  slug: "",
  description: "",
  price: 0,
  currency: "USD",
  discountEnabled: false,
  discountPercentage: 0,
  category: "",
  collections: [],
  modiweekDays: [],
  colorVariants: [{ name: "", slug: "", hex: "#8A9A80", images: [] }],
  defaultColor: "",
  sizes: [],
  inStock: true,
  stockQuantity: 0,
  careInstructions: "",
  fitting: "",
  productDetailsDescription: "",
  details: [{ value: "" }],
  shippingAndReturns: "",
  isBestSeller: false,
  isNew: false,
});
export function editorVariants(p: Product) {
  if (p.colorVariants?.length)
    return [
      p.colorVariants.find((v) => v.slug === p.defaultColor) ||
        p.colorVariants[0],
    ].map(
      ({
        videos,
        productName,
        price,
        currency,
        discountEnabled,
        discountPercentage,
        discountedPrice,
        finalPrice,
        discountAmount,
        ...v
      }) => ({ ...v, images: [...v.images] }),
    );
  const gallery = p.images?.length ? p.images : p.productImages || [];
  const colors = p.colorOptions?.length
    ? p.colorOptions
    : p.colors?.length
      ? p.colors.map((name) => ({ name, hex: "#808080" }))
      : [{ name: "Default", hex: "#808080" }];
  const used = new Set<string>();
  return colors.slice(0, 1).map((v, i) => {
    const base = slugify(v.name) || "color-" + (i + 1);
    let slug = base,
      n = 2;
    while (used.has(slug)) slug = base + "-" + n++;
    used.add(slug);
    return { ...v, slug, images: [...gallery] };
  });
}
export const toDraft = (p: Product): Draft =>
  ({
    ...Object.fromEntries(
      Object.keys(newDraft())
        .filter((k) => k in p)
        .map((k) => [k, p[k as keyof Product]]),
    ),
    videos: p.videos || [],
    subtitle: p.subtitle ?? "",
    discountEnabled: p.discountEnabled ?? false,
    discountPercentage: p.discountPercentage ?? 0,
    slug: p.slug,
    productDetailsDescription: p.productDetailsDescription ?? "",
    modiweekDays: p.modiweekDays || [],
    colorVariants: editorVariants(p),
    defaultColor: editorVariants(p).some((v) => v.slug === p.defaultColor)
      ? p.defaultColor
      : editorVariants(p)[0]?.slug || "",
    details: p.productDetails.map((value) => ({ value })),
  }) as Draft;
export function toPayload(d: Draft) {
  const { details, ...rest } = d;
  return {
    ...rest,
    colorVariants: d.colorVariants.map((v) => ({
      name: v.name,
      slug: v.slug,
      hex: v.hex,
      images: v.images,
      ...(v.productId ? { productId: v.productId } : {}),
      ...(v.productSlug ? { productSlug: v.productSlug } : {}),
    })),
    images: [
      ...(d.colorVariants.find((v) => v.slug === d.defaultColor)?.images || []),
    ],
    colors: d.colorVariants.map(({ name, hex }) => ({ name, hex })),
    inStock: d.stockQuantity === 0 ? false : d.inStock,
    productDetails: details.map((t) => t.value),
  };
}
