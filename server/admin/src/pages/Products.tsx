import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Copy, Trash2, SlidersHorizontal } from "lucide-react";
import { ProductPrice } from "../components/ProductPrice";
import { api, allTaxonomy, message } from "../services/api";
import type { Product } from "../types";
import {
  SearchInput,
  Pager,
  Loading,
  ErrorState,
  Empty,
  Confirm,
  useToast,
} from "../components/UI";
export function Products() {
  const [urlParams] = useSearchParams();
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState(urlParams.get("category") || ""),
    [collection, setCollection] = useState(urlParams.get("collection") || ""),
    [stock, setStock] = useState(""),
    [onSale, setOnSale] = useState(urlParams.get("onSale") || ""),
    [sort, setSort] = useState("newest"),
    [page, setPage] = useState(1),
    [deleting, setDeleting] = useState<Product | null>(null);
  const toast = useToast(),
    cache = useQueryClient();
  const params = new URLSearchParams({
    page: String(page),
    limit: localStorage.getItem("modimal-page-size") || "20",
    sort,
  });
  for (const [k, v] of Object.entries({
    search,
    category,
    collection,
    inStock: stock,
    onSale,
  }))
    if (v) params.set(k, v);
  const products = useQuery({
      queryKey: ["products", params.toString()],
      queryFn: ({ signal }) =>
        api<Product[]>("/products?" + params, "GET", undefined, signal),
    }),
    cats = useQuery({
      queryKey: ["category-options"],
      queryFn: ({ signal }) => allTaxonomy("categories", signal),
    }),
    cols = useQuery({
      queryKey: ["collection-options"],
      queryFn: ({ signal }) => allTaxonomy("collections", signal),
    });
  const mutation = useMutation({
    mutationFn: ({ id, duplicate }: { id: string; duplicate?: boolean }) =>
      api(
        "/products/" + id + (duplicate ? "/duplicate" : ""),
        duplicate ? "POST" : "DELETE",
      ),
    onSuccess: () => {
      void cache.invalidateQueries();
      setDeleting(null);
      toast("Catalog updated");
    },
    onError: (e) => toast(message(e), true),
  });
  const change = (set: (s: string) => void) => (s: string) => {
    set(s);
    setPage(1);
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">CATALOG</span>
          <h1>Products</h1>
          <p>Every piece, every detail. All in one place.</p>
        </div>
        <Link className="btn" to="/products/new">
          <Plus size={17} />
          Add product
        </Link>
      </div>
      <section className="panel">
        <div className="toolbar">
          <SearchInput
            value={search}
            onChange={change(setSearch)}
            placeholder="Search products…"
          />
          <div className="filters">
            <SlidersHorizontal size={16} />
            <select
              aria-label="Filter category"
              value={category}
              onChange={(e) => change(setCategory)(e.target.value)}
            >
              <option value="">All categories</option>
              {cats.data?.map((c) => (
                <option key={c._id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter collection"
              value={collection}
              onChange={(e) => change(setCollection)(e.target.value)}
            >
              <option value="">All collections</option>
              {cols.data?.map((c) => (
                <option key={c._id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter stock"
              value={stock}
              onChange={(e) => change(setStock)(e.target.value)}
            >
              <option value="">All inventory</option>
              <option value="true">In stock</option>
              <option value="false">Out of stock</option>
            </select>
            <select
              aria-label="Filter discount"
              value={onSale}
              onChange={(e) => change(setOnSale)(e.target.value)}
            >
              <option value="">All prices</option>
              <option value="true">On sale</option>
              <option value="false">No discount</option>
            </select>
            <select
              aria-label="Sort products"
              value={sort}
              onChange={(e) => change(setSort)(e.target.value)}
            >
              <option value="newest">Newest first</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              <option value="name_asc">Name: A–Z</option>
              <option value="name_desc">Name: Z–A</option>
            </select>
          </div>
        </div>
        {products.isLoading ? (
          <Loading />
        ) : products.isError ? (
          <ErrorState
            text={message(products.error)}
            retry={() => void products.refetch()}
          />
        ) : !products.data?.data.length ? (
          <Empty title="No products found" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Inventory</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.data.data.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <div className="product-cell">
                        <img src={p.images[0]} alt="" />
                        <div>
                          <Link to={"/products/" + p._id}>
                            <strong>{p.name}</strong>
                          </Link>
                          <small>{p._id}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      {cats.data?.find((c) => c.slug === p.category)?.name ||
                        p.category}
                    </td>
                    <td>
                      <ProductPrice product={p} />
                    </td>
                    <td>
                      <span
                        className={
                          "badge " +
                          (!p.inStock
                            ? "neutral"
                            : p.stockQuantity <= 5
                              ? "warning"
                              : "")
                        }
                      >
                        {p.inStock
                          ? p.stockQuantity + " in stock"
                          : "Out of stock"}
                      </span>
                    </td>
                    <td>
                      <div className="flex wrap">
                        {p.isNew && <span className="badge">New</span>}
                        {p.isBestSeller && (
                          <span className="badge neutral">Best seller</span>
                        )}
                        {!p.isNew && !p.isBestSeller && (
                          <span className="muted">—</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Link
                          title="Edit product"
                          aria-label={"Edit " + p.name}
                          to={"/products/" + p._id}
                        >
                          <Pencil size={16} />
                        </Link>
                        <button
                          title="Duplicate product"
                          aria-label={"Duplicate " + p.name}
                          disabled={mutation.isPending}
                          onClick={() =>
                            mutation.mutate({ id: p._id, duplicate: true })
                          }
                        >
                          <Copy size={16} />
                        </button>
                        <button
                          title="Delete product"
                          aria-label={"Delete " + p.name}
                          onClick={() => setDeleting(p)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager pagination={products.data?.pagination} onChange={setPage} />
      </section>
      {deleting && (
        <Confirm
          title="Archive color?"
          confirmLabel="Archive color"
          text={
            "Archive this color of “" +
            deleting.name +
            "”? Other colors, existing references and image files will be retained."
          }
          onClose={() => setDeleting(null)}
          busy={mutation.isPending}
          onConfirm={() => mutation.mutate({ id: deleting._id })}
        />
      )}
    </>
  );
}
