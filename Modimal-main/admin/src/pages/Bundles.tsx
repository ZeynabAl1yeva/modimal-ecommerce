import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, message } from "../services/api";
import type { Bundle } from "../types";
import {
  SearchInput,
  Pager,
  Loading,
  ErrorState,
  Empty,
  Confirm,
  useToast,
} from "../components/UI";
import { ProductPrice } from "../components/ProductPrice";
export function Bundles() {
  const [search, setSearch] = useState(""),
    [active, setActive] = useState(""),
    [stock, setStock] = useState(""),
    [sale, setSale] = useState(""),
    [page, setPage] = useState(1),
    [deleting, setDeleting] = useState<Bundle | null>(null),
    [busy, setBusy] = useState(false);
  const cache = useQueryClient(),
    toast = useToast(),
    params = new URLSearchParams({ page: String(page), limit: "20" });
  for (const [k, v] of Object.entries({
    search,
    isActive: active,
    inStock: stock,
    onSale: sale,
  }))
    if (v) params.set(k, v);
  const query = useQuery({
    queryKey: ["bundles", params.toString()],
    queryFn: ({ signal }) =>
      api<Bundle[]>("/bundles?" + params, "GET", undefined, signal),
  });
  async function change(bundle: Bundle, remove = false) {
    setBusy(true);
    try {
      await api(
        "/bundles/" + bundle._id,
        remove ? "DELETE" : "PATCH",
        remove ? undefined : { isActive: !bundle.isActive },
      );
      setDeleting(null);
      await cache.invalidateQueries();
      toast(remove ? "Bundle deleted" : "Bundle updated");
    } catch (e) {
      toast(message(e), true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">CATALOG</span>
          <h1>Bundles</h1>
          <p>Thoughtful combinations of your existing pieces.</p>
        </div>
        <Link className="btn" to="/bundles/new">
          Add bundle
        </Link>
      </div>
      <section className="panel">
        <div className="toolbar">
          <SearchInput
            placeholder="Search bundles…"
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
          />
          <div className="filters">
            {[
              {
                label: "Publication",
                value: active,
                set: setActive,
                options: ["Active", "Inactive"],
              },
              {
                label: "Availability",
                value: stock,
                set: setStock,
                options: ["In stock", "Out of stock"],
              },
              {
                label: "Discount",
                value: sale,
                set: setSale,
                options: ["On sale", "No discount"],
              },
            ].map((f) => (
              <select
                key={f.label}
                aria-label={`Filter bundle ${f.label.toLowerCase()}`}
                value={f.value}
                onChange={(e) => {
                  f.set(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All {f.label.toLowerCase()}</option>
                <option value="true">{f.options[0]}</option>
                <option value="false">{f.options[1]}</option>
              </select>
            ))}
          </div>
        </div>
        {query.isLoading ? (
          <Loading />
        ) : query.isError ? (
          <ErrorState
            text={message(query.error)}
            retry={() => void query.refetch()}
          />
        ) : !query.data?.data.length ? (
          <Empty title="No bundles found" />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Bundle</th>
                    <th>Products</th>
                    <th>Price</th>
                    <th>Availability</th>
                    <th>Publication</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.data.map((b) => (
                    <tr key={b._id}>
                      <td>
                        <div className="bundle-selection-row">
                          {b.images[0] && <img src={b.images[0]} alt="" />}
                          <Link to={"/bundles/" + b._id}>{b.name}</Link>
                        </div>
                      </td>
                      <td>{b.productCount}</td>
                      <td>
                        <ProductPrice product={b} />
                      </td>
                      <td>
                        {b.inStock
                          ? `${b.availableQuantity} available`
                          : "Out of stock"}
                      </td>
                      <td>{b.isActive ? "Active" : "Inactive"}</td>
                      <td>
                        <div className="flex">
                          <Link className="text-link" to={"/bundles/" + b._id}>
                            Edit
                          </Link>
                          <button
                            className="btn secondary"
                            disabled={busy}
                            onClick={() => void change(b)}
                          >
                            {b.isActive ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            className="btn secondary"
                            onClick={() => setDeleting(b)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager pagination={query.data.pagination} onChange={setPage} />
          </>
        )}
      </section>
      {deleting && (
        <Confirm
          title="Delete bundle?"
          text={`Delete ${deleting.name}? Its products and images will be preserved.`}
          busy={busy}
          onClose={() => setDeleting(null)}
          onConfirm={() => void change(deleting, true)}
        />
      )}
    </>
  );
}
