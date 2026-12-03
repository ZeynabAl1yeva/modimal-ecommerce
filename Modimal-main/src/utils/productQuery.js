import { pricingAggregationStages } from "./pricing.js";
import { serializeProducts } from "./productColors.js";
import Product from "../models/Product.js";
import {
  parseProductQuery,
  baseProductFilter,
  selectionFilter,
  priceSelection,
  productPagination,
} from "./productFilters.js";
export function parseQuery(query = {}, forced = {}) {
  const parsed = parseProductQuery(query, forced);
  return {
    ...parsed,
    filter: { $and: [baseProductFilter(parsed), selectionFilter(parsed)] },
  };
}
export async function listProducts(query, forced) {
  const parsed = parseQuery(query, forced);
  const { filter, sort, page, limit, priceFilter, onSale } = parsed;
  if (
    Object.keys(priceFilter).length ||
    onSale !== undefined ||
    Object.hasOwn(sort, "_sellingPriceCents")
  ) {
    const pricingFilter = priceSelection(parsed);
    const [result] = await Product.aggregate([
      { $match: filter },
      ...pricingAggregationStages(),
      { $match: pricingFilter },
      {
        $facet: {
          data: [
            { $sort: sort },
            { $skip: (page - 1) * limit },
            { $limit: limit },
            { $unset: ["_validSale", "_originalCents", "_sellingPriceCents"] },
          ],
          total: [{ $count: "value" }],
        },
      },
    ])
      .collation({ locale: "en", strength: 2 })
      .option({ maxTimeMS: 10000 });
    const total = result.total[0]?.value || 0;
    return {
      data: await serializeProducts(result.data),
      pagination: productPagination(page, limit, total),
    };
  }
  // Only internally built query operators reach MongoDB; user values are scalars and escaped literals.
  const [data, total] = await Promise.all([
    Product.find(filter)
      .maxTimeMS(10000)
      .collation({ locale: "en", strength: 2 })
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter).maxTimeMS(10000),
  ]);
  return {
    data: await serializeProducts(data),
    pagination: productPagination(page, limit, total),
  };
}
