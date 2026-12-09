import { withVideoDefaults } from "../utils/videoFields.js";
import Collection from "../models/Collection.js";
import { listProducts } from "../utils/productQuery.js";
import { ok, ApiError } from "../utils/apiResponse.js";
export async function getAll(req, res) {
  return ok(
    res,
    (await Collection.find().sort({ name: 1 }).lean()).map(withVideoDefaults),
  );
}
export async function getOne(req, res) {
  const item = await Collection.findOne({
    slug: req.params.collection.toLowerCase(),
  }).lean();
  if (!item) throw new ApiError(404, "Collection not found");
  const { data, pagination } = await listProducts(req.query, {
    collections: item.slug,
  });
  return ok(res, { collection: withVideoDefaults(item), products: data }, 200, {
    pagination,
  });
}
