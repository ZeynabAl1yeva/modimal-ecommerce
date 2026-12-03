import Bundle from "../models/Bundle.js";
import CheckoutReceipt from "../models/CheckoutReceipt.js";
import { ApiError } from "../utils/apiResponse.js";
export async function ensureBundleStorage(receipts = false) {
  for (const [model, key] of [
    [Bundle, "slug"],
    ...(receipts ? [[CheckoutReceipt, "userId"]] : []),
  ]) {
    let indexes;
    try {
      indexes = await model.collection.indexes();
    } catch (error) {
      if (error.code !== 26) throw error;
    }
    if (
      !indexes?.some(
        (i) =>
          i.unique &&
          (key === "slug"
            ? i.key.slug === 1
            : i.key.userId === 1 && i.key.key === 1),
      )
    )
      throw new ApiError(
        503,
        "Bundle storage indexes are not installed. Review npm run bundles:indexes (dry run), then explicitly apply the new indexes before enabling bundle writes.",
      );
  }
}
