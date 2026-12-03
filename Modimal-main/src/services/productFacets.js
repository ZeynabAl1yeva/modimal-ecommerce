import mongoose from "mongoose";
import Product from "../models/Product.js";
import Category from "../models/Category.js";
import Collection from "../models/Collection.js";
import { pricingAggregationStages } from "../utils/pricing.js";
import {
  parseProductQuery,
  baseProductFilter,
  selectionFilter,
  priceSelection,
  mainColorExpression,
  normalizedSizes,
  normalizedSlug,
  stockExpression,
} from "../utils/productFilters.js";

const distinctSlugs = (field) => ({
  $setUnion: [
    {
      $map: {
        input: { $ifNull: [field, []] },
        as: "value",
        in: normalizedSlug("$$value"),
      },
    },
    [],
  ],
});
const countedOptions = (field) => [
  { $unwind: field },
  { $match: { [field.slice(1)]: { $ne: "" } } },
  { $group: { _id: field, count: { $sum: 1 } } },
];
const taxonomyOptions = (field, collection) => [
  ...countedOptions(field),
  {
    $lookup: {
      from: collection,
      localField: "_id",
      foreignField: "slug",
      as: "metadata",
    },
  },
  {
    $project: {
      _id: { $ifNull: [{ $arrayElemAt: ["$metadata._id", 0] }, null] },
      slug: "$_id",
      name: { $ifNull: [{ $arrayElemAt: ["$metadata.name", 0] }, "$_id"] },
      count: 1,
    },
  },
  { $sort: { name: 1, slug: 1 } },
];
const commonSizeOrder = [
  "XXXS",
  "XXS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "2XL",
  "XXXL",
  "3XL",
  "4XL",
  "5XL",
  "6XL",
];
function sizeCompare(a, b) {
  const ai = commonSizeOrder.indexOf(a.name),
    bi = commonSizeOrder.indexOf(b.name);
  if (ai >= 0 || bi >= 0)
    return (ai < 0 ? Infinity : ai) - (bi < 0 ? Infinity : bi);
  return a.name.localeCompare(b.name, "en", {
    numeric: true,
    sensitivity: "base",
  });
}
async function retainSelections(options, selected = [], key = "slug", Model) {
  const missing = selected.filter(
    (value) => !options.some((option) => option[key] === value),
  );
  const metadata =
    Model && missing.length
      ? await Model.find({ slug: mongoose.trusted({ $in: missing }) })
          .select("name slug")
          .lean()
      : [];
  for (const value of missing) {
    const record = metadata.find((item) => item.slug === value);
    options.push({
      ...(Model ? { _id: record ? String(record._id) : null } : {}),
      [key]: value,
      ...(key === "slug" ? { name: record?.name || value } : {}),
      ...(!Model && key === "slug" ? { hex: null } : {}),
      count: 0,
    });
  }
  return options.map((option) => ({
    ...option,
    selected: selected.includes(option[key]),
  }));
}
export async function productFacets(query) {
  const parsed = parseProductQuery(query);
  const match = (exclude) => [
    { $match: selectionFilter(parsed, exclude, true) },
    { $match: priceSelection(parsed, exclude) },
  ];
  const [result] = await Product.aggregate([
    { $match: baseProductFilter(parsed) },
    ...pricingAggregationStages(),
    {
      $set: {
        _facetColor: mainColorExpression(),
        _facetSizes: normalizedSizes,
        _facetCategory: normalizedSlug("$category"),
        _facetCollections: distinctSlugs("$collections"),
        _facetDays: distinctSlugs("$modiweekDays"),
        _facetInStock: stockExpression,
      },
    },
    {
      $project: {
        category: 1,
        collections: 1,
        modiweekDays: 1,
        _sellingPriceCents: 1,
        _validSale: 1,
        _facetColor: 1,
        _facetSizes: 1,
        _facetCategory: 1,
        _facetCollections: 1,
        _facetDays: 1,
        _facetInStock: 1,
      },
    },
    {
      $facet: {
        colors: [
          ...match("color"),
          { $match: { "_facetColor.slug": { $ne: "" } } },
          { $sort: { _id: 1 } },
          {
            $group: {
              _id: "$_facetColor.slug",
              name: { $first: "$_facetColor.name" },
              hex: { $first: "$_facetColor.hex" },
              count: { $sum: 1 },
              variants: {
                $addToSet: {
                  name: "$_facetColor.name",
                  hex: "$_facetColor.hex",
                },
              },
            },
          },
          {
            $project: {
              _id: 0,
              slug: "$_id",
              name: 1,
              hex: 1,
              count: 1,
              variants: 1,
            },
          },
          { $sort: { name: 1, slug: 1 } },
        ],
        sizes: [
          ...match("size"),
          ...countedOptions("$_facetSizes"),
          { $project: { _id: 0, name: "$_id", count: 1 } },
        ],
        categories: [
          ...match("category"),
          { $set: { _facetCategory: ["$_facetCategory"] } },
          ...taxonomyOptions("$_facetCategory", "categories"),
        ],
        collections: [
          ...match("collection"),
          ...taxonomyOptions("$_facetCollections", "collections"),
        ],
        days: [
          ...match("day"),
          ...countedOptions("$_facetDays"),
          {
            $lookup: {
              from: "collections",
              let: { day: "$_id" },
              pipeline: [
                { $match: { slug: "modiweek" } },
                { $unwind: "$items" },
                { $match: { $expr: { $eq: ["$items.slug", "$$day"] } } },
                { $project: { name: "$items.name" } },
              ],
              as: "metadata",
            },
          },
          {
            $project: {
              _id: 0,
              slug: "$_id",
              name: {
                $ifNull: [{ $arrayElemAt: ["$metadata.name", 0] }, "$_id"],
              },
              count: 1,
            },
          },
          { $sort: { slug: 1 } },
        ],
        priceRange: [
          ...match("price"),
          {
            $group: {
              _id: null,
              min: { $min: "$_sellingPriceCents" },
              max: { $max: "$_sellingPriceCents" },
            },
          },
          {
            $project: {
              _id: 0,
              min: { $toDouble: { $divide: ["$min", 100] } },
              max: { $toDouble: { $divide: ["$max", 100] } },
            },
          },
        ],
        availability: [
          ...match("inStock"),
          { $group: { _id: "$_facetInStock", count: { $sum: 1 } } },
        ],
        discounts: [
          ...match("onSale"),
          { $group: { _id: "$_validSale", count: { $sum: 1 } } },
        ],
        total: [...match(), { $count: "count" }],
      },
    },
  ])
    .collation({ locale: "en", strength: 2 })
    .option({ maxTimeMS: 10000 });
  const warnings = result.colors
    .filter((color) => color.variants.length > 1)
    .map((color) => ({
      code: "COLOR_METADATA_CONFLICT",
      slug: color.slug,
      message:
        "Different color metadata shares this slug; the oldest matching Product ObjectId supplies the display values. Stored data is unchanged.",
      variants: color.variants.sort((a, b) =>
        (a.name + a.hex).localeCompare(b.name + b.hex, "en"),
      ),
    }));
  const colors = await retainSelections(
    result.colors.map(({ variants, ...color }) => ({
      ...color,
      inconsistentMetadata: variants.length > 1,
    })),
    parsed.values.color,
  );
  const sizes = await retainSelections(
    result.sizes,
    parsed.values.size,
    "name",
  );
  const categories = await retainSelections(
    result.categories,
    parsed.values.category,
    "slug",
    Category,
  );
  const collections = await retainSelections(
    result.collections,
    parsed.values.collection,
    "slug",
    Collection,
  );
  const days = await retainSelections(result.days, parsed.values.day);
  // Day options have no color metadata, including synthetic zero-count selections.
  for (const day of days) delete day.hex;
  const alphabetical = (a, b) =>
    a.name.localeCompare(b.name, "en", { sensitivity: "base" }) ||
    a.slug.localeCompare(b.slug);
  return {
    colors: colors.sort(alphabetical),
    sizes: sizes.sort(sizeCompare),
    categories: categories.sort(alphabetical),
    collections: collections.sort(alphabetical),
    days: days.sort(alphabetical),
    priceRange: result.priceRange[0] || { min: null, max: null },
    availability: {
      inStock: result.availability.find((row) => row._id === true)?.count || 0,
      outOfStock:
        result.availability.find((row) => row._id === false)?.count || 0,
    },
    discounts: {
      onSale: result.discounts.find((row) => row._id === true)?.count || 0,
      regularPrice:
        result.discounts.find((row) => row._id === false)?.count || 0,
    },
    total: result.total[0]?.count || 0,
    warnings,
  };
}
