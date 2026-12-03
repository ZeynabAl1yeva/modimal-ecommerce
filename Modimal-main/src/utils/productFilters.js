import mongoose from "mongoose";
import { fail } from "./validation.js";
import { moneyCents } from "./pricing.js";

export const sorts = {
  price_asc: { _sellingPriceCents: 1, _id: 1 },
  price_desc: { _sellingPriceCents: -1, _id: 1 },
  name_asc: { name: 1, _id: 1 },
  name_desc: { name: -1, _id: 1 },
  newest: { createdAt: -1, _id: 1 },
  oldest: { createdAt: 1, _id: 1 },
};
export const escapeLiteral = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const scopeKeys = ["scopeCategory", "scopeCollection", "scopeDay"];
const multiKeys = ["category", "collection", "color", "size", "day"];
export function parseProductQuery(query = {}, forced = {}) {
  const allowed = [
    ...multiKeys,
    ...scopeKeys,
    "minPrice",
    "maxPrice",
    "search",
    "inStock",
    "onSale",
    "sort",
    "page",
    "limit",
  ];
  for (const [key, value] of Object.entries(query))
    if (
      !allowed.includes(key) ||
      typeof value !== "string" ||
      !value.trim() ||
      value.length > 200
    )
      fail("Invalid query parameter: " + key);
  const integer = (key, fallback, max) => {
    if (query[key] === undefined) return fallback;
    if (
      !/^[1-9]\d*$/.test(query[key]) ||
      !Number.isSafeInteger(Number(query[key])) ||
      Number(query[key]) > max
    )
      fail(key + " must be a positive integer no greater than " + max);
    return Number(query[key]);
  };
  const values = {};
  for (const key of [...multiKeys, ...scopeKeys]) {
    if (query[key] === undefined) continue;
    const parts = query[key].split(",");
    if (parts.length > (scopeKeys.includes(key) ? 1 : 20))
      fail(
        key +
          " accepts " +
          (scopeKeys.includes(key) ? "one value" : "at most 20 values"),
      );
    values[key] = [
      ...new Set(
        parts.map((part) => {
          const value = part
            .trim()
            .replace(/\s+/g, key === "color" ? "-" : " ");
          if (key === "size") {
            if (!/^[\p{L}\p{N}][\p{L}\p{N} ._+/()-]{0,59}$/u.test(value))
              fail("Invalid size value");
            return value.toUpperCase();
          }
          const normalized = value.toLowerCase();
          if (!slugPattern.test(normalized) || normalized.length > 120)
            fail("Invalid " + key + " slug");
          return normalized;
        }),
      ),
    ];
  }
  for (const key of ["inStock", "onSale"])
    if (query[key] !== undefined && !["true", "false"].includes(query[key]))
      fail(key + " must be true or false");
  const priceFilter = {};
  for (const [key, op] of [
    ["minPrice", "$gte"],
    ["maxPrice", "$lte"],
  ])
    if (query[key] !== undefined) {
      if (!/^\d+(\.\d{1,2})?$/.test(query[key]) || Number(query[key]) > 100000)
        fail(
          key +
            " must be a nonnegative price with at most two decimals (maximum 100000)",
        );
      priceFilter[op] = moneyCents(Number(query[key]));
    }
  if (priceFilter.$gte > priceFilter.$lte)
    fail("minPrice must not exceed maxPrice");
  const sortName = query.sort ?? "newest";
  if (!Object.hasOwn(sorts, sortName)) fail("Unsupported sort");
  return {
    values,
    priceFilter,
    onSale: query.onSale,
    inStock: query.inStock,
    search: query.search?.trim(),
    sort: sorts[sortName],
    sortName,
    page: integer("page", 1, 1000000),
    limit: integer("limit", 12, 100),
    forced,
  };
}
export const normalizedText = (value) => ({
  $trim: { input: { $ifNull: [value, ""] } },
});
export const normalizedSlug = (value) => ({ $toLower: normalizedText(value) });
// Tokenization collapses case/whitespace/hyphen differences without rewriting stored data.
export const colorSlugExpression = (value) => ({
  $reduce: {
    input: {
      $regexFindAll: {
        input: { $toLower: normalizedText(value) },
        regex: "[a-z0-9]+",
      },
    },
    initialValue: "",
    in: {
      $concat: [
        "$$value",
        { $cond: [{ $eq: ["$$value", ""] }, "", "-"] },
        "$$this.match",
      ],
    },
  },
});
export const normalizedSizes = {
  $setUnion: [
    {
      $map: {
        input: { $ifNull: ["$sizes", []] },
        as: "size",
        in: {
          $toUpper: {
            $reduce: {
              input: { $regexFindAll: { input: "$$size", regex: "\\S+" } },
              initialValue: "",
              in: {
                $concat: [
                  "$$value",
                  { $cond: [{ $eq: ["$$value", ""] }, "", " "] },
                  "$$this.match",
                ],
              },
            },
          },
        },
      },
    },
    [],
  ],
};
export function mainColorExpression() {
  return {
    $let: {
      vars: {
        main: {
          $ifNull: [
            {
              $arrayElemAt: [
                {
                  $filter: {
                    input: { $ifNull: ["$colorVariants", []] },
                    as: "v",
                    cond: {
                      $eq: [
                        colorSlugExpression("$$v.slug"),
                        colorSlugExpression("$defaultColor"),
                      ],
                    },
                  },
                },
                0,
              ],
            },
            { $arrayElemAt: [{ $ifNull: ["$colorVariants", []] }, 0] },
          ],
        },
      },
      in: {
        $let: {
          vars: {
            name: {
              $ifNull: [
                "$$main.name",
                {
                  $ifNull: [
                    { $arrayElemAt: ["$colorOptions.name", 0] },
                    { $arrayElemAt: ["$colors", 0] },
                  ],
                },
              ],
            },
            hex: {
              $ifNull: [
                "$$main.hex",
                { $arrayElemAt: ["$colorOptions.hex", 0] },
              ],
            },
            slug: { $ifNull: ["$defaultColor", "$$main.slug"] },
          },
          in: {
            name: normalizedText("$$name"),
            slug: colorSlugExpression({
              $cond: [
                { $ne: [normalizedText("$$slug"), ""] },
                "$$slug",
                "$$name",
              ],
            }),
            hex: {
              $cond: [
                {
                  $regexMatch: {
                    input: { $ifNull: ["$$hex", ""] },
                    regex: "^#[0-9a-fA-F]{6}$",
                  },
                },
                { $toUpper: "$$hex" },
                "#808080",
              ],
            },
          },
        },
      },
    },
  };
}
export const stockExpression = {
  $and: [
    { $eq: ["$inStock", true] },
    { $gt: [{ $ifNull: ["$stockQuantity", 0] }, 0] },
  ],
};
const exactAny = (values) =>
  mongoose.trusted({
    $in: values.map(
      (value) => new RegExp("^\\s*" + escapeLiteral(value) + "\\s*$", "i"),
    ),
  });
export function baseProductFilter(parsed) {
  const clauses = [{ archivedAt: mongoose.trusted({ $exists: false }) }];
  if (Object.keys(parsed.forced).length) clauses.push(parsed.forced);
  for (const [key, field] of [
    ["scopeCategory", "category"],
    ["scopeCollection", "collections"],
    ["scopeDay", "modiweekDays"],
  ])
    if (parsed.values[key])
      clauses.push({ [field]: exactAny(parsed.values[key]) });
  if (parsed.search) {
    const re = new RegExp(escapeLiteral(parsed.search), "i");
    clauses.push({ $or: [{ name: re }, { description: re }] });
  }
  return { $and: clauses };
}
export function selectionFilter(parsed, exclude, computed = false) {
  const clauses = [];
  for (const [key, field] of [
    ["category", "category"],
    ["collection", "collections"],
    ["day", "modiweekDays"],
  ])
    if (key !== exclude && parsed.values[key])
      clauses.push({ [field]: exactAny(parsed.values[key]) });
  if (exclude !== "size" && parsed.values.size)
    clauses.push({
      $expr: mongoose.trusted({
        $gt: [
          {
            $size: {
              $setIntersection: [
                computed ? "$_facetSizes" : normalizedSizes,
                parsed.values.size,
              ],
            },
          },
          0,
        ],
      }),
    });
  if (exclude !== "color" && parsed.values.color)
    clauses.push({
      $expr: mongoose.trusted(
        computed
          ? { $in: ["$_facetColor.slug", parsed.values.color] }
          : {
              $let: {
                vars: { main: mainColorExpression() },
                in: { $in: ["$$main.slug", parsed.values.color] },
              },
            },
      ),
    });
  if (exclude !== "inStock" && parsed.inStock !== undefined)
    clauses.push({
      $expr: mongoose.trusted({
        $eq: [
          computed ? "$_facetInStock" : stockExpression,
          parsed.inStock === "true",
        ],
      }),
    });
  return clauses.length ? { $and: clauses } : {};
}
export function priceSelection(parsed, exclude) {
  return {
    ...(exclude !== "price" && Object.keys(parsed.priceFilter).length
      ? { _sellingPriceCents: parsed.priceFilter }
      : {}),
    ...(exclude !== "onSale" && parsed.onSale !== undefined
      ? { _validSale: parsed.onSale === "true" }
      : {}),
  };
}
export function productPagination(page, limit, total) {
  const totalPages = Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}
