import { withVideoDefaults } from "../utils/videoFields.js";
import Category from "../models/Category.js";
import { listProducts } from "../utils/productQuery.js";
import { ok, ApiError } from "../utils/apiResponse.js";
export async function getAll(req, res) {
  return ok(
    res,
    (await Category.find().sort({ name: 1 }).lean()).map(withVideoDefaults),
  );
}
export async function getOne(req, res) {
  const item = await Category.findOne({
    slug: req.params.category.toLowerCase(),
  }).lean();
  if (!item) throw new ApiError(404, "Category not found");
  const { data, pagination } = await listProducts(req.query, {
    category: item.slug,
  });
  return ok(res, { category: withVideoDefaults(item), products: data }, 200, {
    pagination,
  });
}
