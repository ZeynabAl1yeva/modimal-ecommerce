import { productLookup } from "../utils/productIdentity.js";
import { serializeProducts } from "../utils/productColors.js";
import Product from "../models/Product.js";
import { ok, ApiError } from "../utils/apiResponse.js";
import { listProducts } from "../utils/productQuery.js";
import { bundlesForProduct } from "../services/bundles.js";
import { productFacets } from "../services/productFacets.js";
export async function getFilters(req, res) {
  return ok(res, await productFacets(req.query));
}
export async function getProducts(req, res) {
  const { data, pagination } = await listProducts(req.query);
  return ok(res, data, 200, { pagination });
}
export async function getProduct(req, res) {
  const product = await Product.findOne(
    productLookup(req.params.slug ?? req.params.id, {
      allowSlug: true,
      slugOnly: !!req.params.slug,
    }),
  ).lean();
  if (!product || product.archivedAt)
    throw new ApiError(404, "Product not found");
  return ok(res, {
    ...(await serializeProducts([product]))[0],
    bundles: await bundlesForProduct(product._id),
  });
}
