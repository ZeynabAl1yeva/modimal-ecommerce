import Bundle from "../models/Bundle.js";
import { ok, ApiError } from "../utils/apiResponse.js";
import {
  listBundles,
  bundleDetails,
  bundleInput,
  bundleLookup,
  saveBundle,
} from "../services/bundles.js";
export const list = (admin) => async (req, res) => {
  const { data, pagination } = await listBundles(req.query, admin);
  return ok(res, data, 200, { pagination });
};
export const details = (admin) => async (req, res) =>
  ok(res, await bundleDetails(req.params.slug ?? req.params.id, admin));
export async function create(req, res) {
  const id = await saveBundle(null, await bundleInput(req.body));
  return ok(res, await bundleDetails(id, true), 201);
}
export async function update(req, res) {
  const old = await Bundle.findOne(bundleLookup(req.params.id)).lean();
  if (!old) throw new ApiError(404, "Bundle not found");
  const id = await saveBundle(req.params.id, req.body);
  return ok(res, await bundleDetails(id, true));
}
export async function remove(req, res) {
  const result = await Bundle.deleteOne(bundleLookup(req.params.id));
  if (!result.deletedCount) throw new ApiError(404, "Bundle not found");
  return ok(res, { message: "Bundle deleted; products and media retained" });
}
