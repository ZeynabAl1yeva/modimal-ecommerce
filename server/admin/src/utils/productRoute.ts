// MongoDB ObjectId is canonical; keep legacy bookmarked edit links working.
export const isProductId = (value: unknown): value is string =>
  typeof value === "string" &&
  (/^[a-f0-9]{24}$/i.test(value) || /^MOD-\d{3,}$/.test(value));
export function productDetailPath(id: unknown) {
  if (!isProductId(id)) throw new Error("A valid product ID is required");
  return "/products/" + encodeURIComponent(id);
}
