import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Plus } from "lucide-react";
import type { Product } from "../types";
import { isProductId, productDetailPath } from "../utils/productRoute";
import { Confirm } from "./UI";
import { ProductThumbnail } from "./ProductThumbnail";

export function RelatedProducts({
  product,
  isDirty,
  onAdd,
  onNavigate,
}: {
  product: Product;
  isDirty: boolean;
  onAdd: () => void;
  onNavigate: (id: string) => void;
}) {
  const [pending, setPending] = useState<
    { kind: "navigate"; id: string } | { kind: "add" } | null
  >(null);
  const seen = new Set<string>();
  const related = (product.colorVariants || []).filter((v) => {
    if (
      !isProductId(v.productId) ||
      v.productId === product._id ||
      seen.has(v.productId)
    )
      return false;
    seen.add(v.productId);
    return true;
  });
  return (
    <section
      className="panel related-products"
      aria-labelledby="related-products-heading"
    >
      <div className="related-products-header">
        <div>
          <h2 id="related-products-heading">Related Products</h2>
          <p>Explore other colors of this product.</p>
        </div>
        <button
          type="button"
          className="btn secondary related-products-add"
          disabled={!product.productGroupId}
          onClick={() => (isDirty ? setPending({ kind: "add" }) : onAdd())}
        >
          <Plus size={15} aria-hidden="true" />
          Add related color
        </button>
      </div>
      {related.length ? (
        <div className="related-products-grid">
          {related.map((v) => {
            const name = v.productName || "Related product";
            return (
              <Link
                key={v.productId}
                aria-label={"Edit " + name}
                className="related-product-card"
                to={productDetailPath(v.productId)}
                onClick={(event) => {
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return;
                  if (isDirty) {
                    event.preventDefault();
                    setPending({ kind: "navigate", id: v.productId! });
                  }
                }}
              >
                <ProductThumbnail src={v.images?.[0]} name={name} />
                <span className="related-product-copy">
                  <strong>{name}</strong>
                  <span className="related-product-color">
                    <span
                      className="related-product-swatch"
                      style={{
                        backgroundColor: /^#[a-f0-9]{6}$/i.test(v.hex)
                          ? v.hex
                          : "#808080",
                      }}
                      aria-label={v.name + " color " + v.hex}
                      role="img"
                    />
                    {v.name}
                  </span>
                </span>
                <ChevronRight
                  className="related-product-chevron"
                  size={17}
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      ) : (
        <p className="related-products-empty">No related products yet.</p>
      )}
      <p className="related-products-notice">
        Changes apply only to the current product. Related products keep their
        own data.
      </p>
      {!product.productGroupId && (
        <p className="related-products-notice">
          Review the legacy color migration before adding related products.
        </p>
      )}
      {pending && (
        <Confirm
          title="Discard unsaved changes?"
          text="Your unsaved changes to this product will be lost. Continue?"
          confirmLabel="Discard changes and continue"
          busy={false}
          onClose={() => setPending(null)}
          onConfirm={() => {
            const action = pending;
            setPending(null);
            if (action.kind === "add") onAdd();
            else onNavigate(action.id);
          }}
        />
      )}
    </section>
  );
}
