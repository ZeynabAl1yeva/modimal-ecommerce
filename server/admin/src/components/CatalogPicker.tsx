import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, message, allTaxonomy } from "../services/api";
import type { Product, Bundle } from "../types";
import { ProductPrice } from "./ProductPrice";
import { SearchInput, Pager, Loading, ErrorState, Empty } from "./UI";
export function CatalogPicker({
  kind,
  selected,
  onAdd,
}:
  | { kind: "products"; selected: string[]; onAdd: (item: Product) => void }
  | { kind: "bundles"; selected: string[]; onAdd: (item: Bundle) => void }) {
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState(""),
    [collection, setCollection] = useState(""),
    [page, setPage] = useState(1);
  const params = new URLSearchParams({
    search,
    page: String(page),
    limit: "8",
    ...(category ? { category } : {}),
    ...(collection ? { collection } : {}),
  });
  if (!search) params.delete("search");
  const query = useQuery({
    queryKey: ["bundle-picker", kind, params.toString()],
    queryFn: ({ signal }) =>
      api<(Product | Bundle)[]>(`/${kind}?${params}`, "GET", undefined, signal),
    enabled: open,
  });
  const cats = useQuery({
    queryKey: ["category-options"],
    queryFn: ({ signal }) => allTaxonomy("categories", signal),
    enabled: open && kind === "products",
  });
  const cols = useQuery({
    queryKey: ["collection-options"],
    queryFn: ({ signal }) => allTaxonomy("collections", signal),
    enabled: open && kind === "products",
  });
  return (
    <div className="catalog-picker">
      <button
        type="button"
        className="btn secondary"
        onClick={() => setOpen(!open)}
      >
        {open ? "Close " : "Choose "}
        {kind}
      </button>
      {open && (
        <div className="panel form-section">
          <SearchInput
            placeholder={`Search ${kind}…`}
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
          />
          {kind === "products" && (
            <div className="form-grid">
              <label>
                Category
                <select
                  aria-label="Product search category"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All categories</option>
                  {cats.data?.map((c) => (
                    <option value={c.slug} key={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Collection
                <select
                  aria-label="Product search collection"
                  value={collection}
                  onChange={(e) => {
                    setCollection(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All collections</option>
                  {cols.data?.map((c) => (
                    <option value={c.slug} key={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {query.isLoading ? (
            <Loading />
          ) : query.isError ? (
            <ErrorState
              text={message(query.error)}
              retry={() => void query.refetch()}
            />
          ) : (
            <>
              {!query.data?.data.length && <Empty title={`No ${kind} found`} />}
              {query.data?.data.map((item) => (
                <div className="bundle-selection-row" key={item._id}>
                  {item.images[0] && <img src={item.images[0]} alt="" />}
                  <div className="bundle-selection-info">
                    <strong>{item.name}</strong>
                    <ProductPrice product={item} />
                    {"stockQuantity" in item ? (
                      <small>
                        <span
                          className="bundle-swatch"
                          style={{
                            background:
                              item.colorOptions?.[0]?.hex || "#808080",
                          }}
                        />
                        {item.colors[0]} · Stock: {item.stockQuantity}
                      </small>
                    ) : (
                      <small>
                        {item.productCount} products ·{" "}
                        {item.isActive ? "Active" : "Inactive"}
                      </small>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={selected.includes(item._id)}
                    onClick={() =>
                      kind === "products"
                        ? onAdd(item as Product)
                        : onAdd(item as Bundle)
                    }
                    aria-label={`Select ${item.name}`}
                  >
                    {selected.includes(item._id) ? "Selected" : "Select"}
                  </button>
                </div>
              ))}
              <Pager pagination={query.data?.pagination} onChange={setPage} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
export function BundleMembership({
  value,
  onChange,
}: {
  value: Bundle[];
  onChange: (value: Bundle[]) => void;
}) {
  return (
    <div>
      {value.map((bundle) => (
        <div className="bundle-selection-row" key={bundle._id}>
          {bundle.images[0] && <img src={bundle.images[0]} alt="" />}
          <div className="bundle-selection-info">
            <strong>{bundle.name}</strong>
            <small>
              {bundle.productCount} products ·{" "}
              {bundle.isActive ? "Active" : "Inactive"}
            </small>
            <ProductPrice product={bundle} />
          </div>
          <button
            type="button"
            className="btn secondary"
            aria-label={`Remove membership ${bundle.name}`}
            onClick={() => onChange(value.filter((b) => b._id !== bundle._id))}
          >
            Remove
          </button>
        </div>
      ))}
      <CatalogPicker
        kind="bundles"
        selected={value.map((b) => b._id)}
        onAdd={(b) => onChange([...value, b])}
      />
    </div>
  );
}
