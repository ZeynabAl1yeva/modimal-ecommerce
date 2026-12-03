import type { Product } from "../types";
export function ProductPrice({
  product,
}: {
  product: Pick<
    Product,
    | "price"
    | "discountEnabled"
    | "discountPercentage"
    | "discountedPrice"
    | "finalPrice"
  >;
}) {
  const active =
    product.discountEnabled &&
    product.discountedPrice != null &&
    Number.isFinite(product.finalPrice);
  if (!active) return <span>${product.price.toFixed(2)}</span>;
  return (
    <span className="product-price">
      <strong>${product.finalPrice!.toFixed(2)}</strong>
      <del>${product.price.toFixed(2)}</del>
      <span className="badge discount-badge">
        -{product.discountPercentage}%
      </span>
    </span>
  );
}
