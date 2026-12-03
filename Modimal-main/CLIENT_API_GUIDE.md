# Modimal client API guide: product search and facets

Use `GET /api/products` for product pages and `GET /api/products/filters` for dynamic controls. Both are public, use the existing `/api` base URL, and return `{ "success": true, "data": ... }`. Do not fetch the whole catalog to implement filters. The admin dashboard and separate Bundle API remain unchanged.

## Query contract

| Parameter           | Format/default                    | Behavior                                                                      |
| ------------------- | --------------------------------- | ----------------------------------------------------------------------------- |
| category            | `pants` or `pants,pullovers`      | Category slugs, OR within selections                                          |
| collection          | `new-in,best-seller`              | Existing collection slugs, OR                                                 |
| color               | `black,white`                     | Main product color slugs, OR; spaced legacy color names normalize to hyphens  |
| size                | `S,M,L`                           | Offered sizes, case-insensitive; actual dynamic labels                        |
| day                 | `monday,tuesday`                  | Existing Modiweek day slugs; usually combine with `collection=modiweek`       |
| minPrice / maxPrice | decimal USD, optional             | Inclusive **current selling** price, at most two decimals, 0–100000           |
| inStock             | `true` / `false`                  | Product availability flag plus positive aggregate stock; false is its inverse |
| onSale              | `true` / `false`                  | Valid active discount versus regular/disabled/missing discount                |
| search              | nonempty text, max 200 characters | Literal case-insensitive substring in name/description                        |
| sort                | `newest` by default               | `price_asc`, `price_desc`, `newest`, `oldest`, `name_asc`, `name_desc`        |
| page                | positive integer, default 1       | Maximum 1000000                                                               |
| limit               | positive integer, default 12      | Maximum 100                                                                   |
| scopeCategory       | one category slug                 | Fixed landing-page scope, never excluded from facets                          |
| scopeCollection     | one collection slug               | Fixed landing-page scope, never excluded from facets                          |
| scopeDay            | one day slug                      | Fixed nested/Modiweek scope, never excluded from facets                       |

Selections of the same type use OR; different types use AND. Values are trimmed and deduplicated. Slugs are case-normalized; size labels normalize to uppercase and collapse whitespace. Category/collection/day inputs must use URL slugs. Each multi-select accepts at most 20 comma-separated tokens, including duplicates before deduplication. Each raw parameter is limited to 200 characters. Empty tokens, invalid values, repeated query keys and bracket/array formats are rejected. Repeated query keys were already invalid; use `color=black,white`, not `color=black&color=white` or Axios array parameters. Omit empty controls instead of sending empty strings.

```http
GET /api/products?category=pants
GET /api/products?collection=new-in
GET /api/products?color=black,white&size=M,L
GET /api/products?category=pants&color=black,white&size=M,L&minPrice=50&maxPrice=200&inStock=true&sort=price_asc&page=1&limit=12
GET /api/products?onSale=true&search=linen
GET /api/products?scopeCollection=modiweek&scopeDay=monday
```

Every independent color Product is counted and returned separately. A White product does not match `color=black` because its sibling is Black. For legacy products with several embedded galleries, only the selected/default gallery (or first legacy color) supplies the main color.

The existing product model has **aggregate** `stockQuantity`, with no per-size stock. `size=M&inStock=true` means M is offered and the product is available. It does not assert an invented per-size allocation. Facet counts use exactly the same availability semantics.

## Prices and pagination

`price` stays the original price. `finalPrice` is the current selling price. A 160 product at 20% off is 128 and matches `minPrice=100&maxPrice=130`. Disabled/missing discount fields do not reduce prices. All price filtering, ordering and dynamic ranges use the existing authoritative half-up cents calculation. Free products at 100% discount remain valid; use `discountedPrice !== null`, not truthiness, to identify discount presentation.

Execution order is visibility/fixed scope, selections/search, current-price calculation and bounds, matching count, deterministic sort, pagination, and existing serialization. ObjectId ascending breaks ties for all sorts. Count never refers only to the returned page.

Actual list envelope (empty result example):

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 0,
    "totalPages": 0,
    "hasNextPage": false,
    "hasPrevPage": false
  }
}
```

With 95 matching products, page 1 and limit 12, pagination is `{ "page": 1, "limit": 12, "total": 95, "totalPages": 8, "hasNextPage": true, "hasPrevPage": false }`. Existing property names are preserved; the two booleans are additive. Valid pages beyond the last return an empty `data` array and accurate totals. `hasPrevPage` means requested page > 1, including beyond the last page. Category, collection and admin product listings use the same pagination metadata. Other admin lists and Bundle endpoints keep their existing contracts.

## Dynamic filter options

```http
GET /api/products/filters
GET /api/products/filters?category=pants&size=M
GET /api/products/filters?scopeCategory=pants&color=black&size=M
GET /api/products/filters?scopeCollection=modiweek&scopeDay=monday
GET /api/products/filters?search=linen&onSale=true
```

Response example for a context containing one matching Black, size M, discounted Pants product (IDs are illustrative):

```json
{
  "success": true,
  "data": {
    "colors": [
      {
        "name": "Black",
        "slug": "black",
        "hex": "#000000",
        "count": 1,
        "selected": false,
        "inconsistentMetadata": false
      }
    ],
    "sizes": [{ "name": "M", "count": 1, "selected": false }],
    "categories": [
      {
        "_id": "507f1f77bcf86cd799439010",
        "name": "Pants",
        "slug": "pants",
        "count": 1,
        "selected": false
      }
    ],
    "collections": [
      {
        "_id": "507f1f77bcf86cd799439020",
        "name": "New In",
        "slug": "new-in",
        "count": 1,
        "selected": false
      }
    ],
    "days": [],
    "priceRange": { "min": 128, "max": 128 },
    "availability": { "inStock": 1, "outOfStock": 0 },
    "discounts": { "onSale": 1, "regularPrice": 0 },
    "total": 1,
    "warnings": []
  }
}
```

Options derive from public Product documents, never from separately purchasable Bundle documents or a separate Colors collection. No products are fetched into frontend/application memory to count them. Duplicate sizes or collection references count a Product only once per option. Category/collection names and IDs come from their existing models; Modiweek `days` names come from existing nested collection items. Common clothing sizes receive natural ordering, with all other stored labels retained and numerically/alphabetically ordered. The ordering preference does not determine which sizes exist.

New colors automatically appear when public products use them, and disappear when no matching public products use them, unless selected. Slugs normalize case/whitespace. HEX codes are uppercase; legacy missing/invalid HEX falls back to `#808080` for display only. No stored color fields are rewritten.

### Self-excluding counts

For `category=pants&color=black&size=M`:

- Colors apply category + size and exclude only color, so compatible White/Navy options remain selectable.
- Sizes apply category + color and exclude only size.
- Categories exclude category; collections exclude collection; days exclude day.
- Price range excludes **both** minPrice and maxPrice.
- Availability excludes inStock; discounts exclude onSale.
- `total` applies **all** filters and equals the corresponding product listing total.

All other filters, literal search and fixed scopes remain in every facet. Counts describe distinct products compatible with the other dimensions, not the result of adding each option to the selected OR group. Facet counts do not generally sum to `total`, and sums of collection/size counts can overlap because products may support multiple options.

`page`, `limit` and `sort` are validated but ignored for facet extraction. Never derive filter controls from the current product page. Facet responses have no pagination envelope.

### Fixed storefront context

On a Pants landing page, send `scopeCategory=pants` to **both** endpoints. On a collection page, use `scopeCollection`; nested Modiweek pages may also use `scopeDay`. A normal `category=pants` selection is self-excluded when calculating category options; a fixed scope is never removed. Existing `/api/categories/:category` and `/api/collections/:collection` product routes also retain their forced scope when applying selections.

When selection yields no products, preserve selected controls so the user can remove them. Selected missing options return `count: 0` and `selected: true`. A selected color without matching public metadata has `hex: null` and its normalized slug as name; do not assume a missing color's real HEX. Known category/collection metadata is retained; an unknown selected taxonomy has `_id: null`. With no price matches, the range is `{ "min": null, "max": null }`, not a fabricated zero range.

### Color metadata conflicts

If the same normalized slug has conflicting names or HEX values in the facet's matching set, the oldest matching Product ObjectId deterministically supplies display values. The option has `inconsistentMetadata: true` and `warnings` includes:

```json
{
  "code": "COLOR_METADATA_CONFLICT",
  "slug": "black",
  "message": "Different color metadata shares this slug; the oldest matching Product ObjectId supplies the display values. Stored data is unchanged.",
  "variants": [
    { "name": "Black", "hex": "#000000" },
    { "name": "Ink Black", "hex": "#111111" }
  ]
}
```

Warnings are contextual and need no database writes. Canonical metadata may differ between contexts with different matching products. Correct inconsistent data only through a separately reviewed catalog edit.

## Axios requests

```js
import axios from "axios";
const api = axios.create({ baseURL: "http://localhost:5000/api" });
const response = await api.get("/products", {
  params: {
    category: "pants",
    color: "black,white",
    size: "M,L",
    minPrice: 50,
    maxPrice: 200,
    sort: "price_asc",
    page: 1,
    limit: 12,
  },
});
const products = response.data.data;
const pagination = response.data.pagination;
const optionsResponse = await api.get("/products/filters", {
  params: { scopeCategory: "pants" },
});
const options = optionsResponse.data.data;
```

### React example: dynamic controls, debounce, cancellation and pagination

This is an integration example, not a new storefront application. Import it into the student's frontend. Mount category/collection pages with a key based on fixed scope so navigation starts with fresh page state.

```jsx
import { useEffect, useMemo, useState } from "react";
import axios from "axios";
const api = axios.create({ baseURL: "http://localhost:5000/api" });
const initialFilters = {
  category: [],
  collection: [],
  color: [],
  size: [],
  search: "",
  minPrice: "",
  maxPrice: "",
  onSale: "",
  inStock: "",
};

export function ProductBrowser({ scopeCategory = "", scopeCollection = "" }) {
  const [draft, setDraft] = useState(initialFilters);
  const [request, setRequest] = useState({
    filters: initialFilters,
    page: 1,
    limit: 12,
    sort: "newest",
  });
  const [products, setProducts] = useState([]),
    [pagination, setPagination] = useState(null);
  const [options, setOptions] = useState(null),
    [loading, setLoading] = useState(true),
    [loadingOptions, setLoadingOptions] = useState(true);
  const [error, setError] = useState(""),
    [optionsError, setOptionsError] = useState(""),
    [retry, setRetry] = useState(0);

  // Debounce filter changes and commit page=1 atomically with the new filters.
  useEffect(() => {
    const timer = setTimeout(
      () => setRequest((r) => ({ ...r, filters: draft, page: 1 })),
      250,
    );
    return () => clearTimeout(timer);
  }, [draft]);
  const filterKey = useMemo(
    () =>
      JSON.stringify(
        Object.fromEntries(
          Object.entries({ ...request.filters, scopeCategory, scopeCollection })
            .map(([key, value]) => [
              key,
              Array.isArray(value)
                ? value.join(",")
                : typeof value === "string"
                  ? value.trim()
                  : value,
            ])
            .filter(([, value]) => value !== "" && value !== undefined),
        ),
      ),
    [request.filters, scopeCategory, scopeCollection],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api
      .get("/products", {
        signal: controller.signal,
        params: {
          ...JSON.parse(filterKey),
          page: request.page,
          limit: request.limit,
          sort: request.sort,
        },
      })
      .then((r) => {
        if (!controller.signal.aborted) {
          setProducts(r.data.data);
          setPagination(r.data.pagination);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e.response?.data?.message || "Could not load products");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filterKey, request.page, request.limit, request.sort, retry]);

  // Do not re-request options when only page, page size or sort changes.
  useEffect(() => {
    const controller = new AbortController();
    setLoadingOptions(true);
    setOptionsError("");
    api
      .get("/products/filters", {
        signal: controller.signal,
        params: JSON.parse(filterKey),
      })
      .then((r) => {
        if (!controller.signal.aborted) setOptions(r.data.data);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setOptionsError(
            e.response?.data?.message || "Could not load filters",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingOptions(false);
      });
    return () => controller.abort();
  }, [filterKey, retry]);

  const update = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
  const toggle = (key, value) =>
    setDraft((d) => ({
      ...d,
      [key]: d[key].includes(value)
        ? d[key].filter((v) => v !== value)
        : [...d[key], value],
    }));
  return (
    <main>
      <label>
        Search
        <input
          value={draft.search}
          onChange={(e) => update("search", e.target.value)}
        />
      </label>
      {loadingOptions && <p role="status">Updating filter options…</p>}
      {optionsError && (
        <p role="alert">
          {optionsError}
          <button onClick={() => setRetry((r) => r + 1)}>Retry</button>
        </p>
      )}
      {options && (
        <>
          {[
            ["category", options.categories],
            ["collection", options.collections],
            ["color", options.colors],
            ["size", options.sizes],
          ].map(([key, entries]) => (
            <fieldset key={key}>
              <legend>{key}</legend>
              {entries.map((option) => {
                const value = option.slug || option.name;
                return (
                  <label key={value}>
                    <input
                      type="checkbox"
                      checked={draft[key].includes(value)}
                      disabled={
                        option.count === 0 && !draft[key].includes(value)
                      }
                      onChange={() => toggle(key, value)}
                    />
                    {key === "color" && (
                      <span
                        aria-hidden="true"
                        style={{
                          display: "inline-block",
                          width: 16,
                          height: 16,
                          backgroundColor: option.hex || "#808080",
                          border: "1px solid #888",
                        }}
                      />
                    )}
                    {option.name} ({option.count})
                  </label>
                );
              })}
            </fieldset>
          ))}
          <label>
            Minimum price
            <input
              type="number"
              step="0.01"
              min={options.priceRange.min ?? undefined}
              max={options.priceRange.max ?? undefined}
              value={draft.minPrice}
              onChange={(e) => update("minPrice", e.target.value)}
            />
          </label>
          <label>
            Maximum price
            <input
              type="number"
              step="0.01"
              min={options.priceRange.min ?? undefined}
              max={options.priceRange.max ?? undefined}
              value={draft.maxPrice}
              onChange={(e) => update("maxPrice", e.target.value)}
            />
          </label>
          <label>
            Availability
            <select
              value={draft.inStock}
              onChange={(e) => update("inStock", e.target.value)}
            >
              <option value="">All stock</option>
              <option value="true">
                In stock ({options.availability.inStock})
              </option>
              <option value="false">
                Out of stock ({options.availability.outOfStock})
              </option>
            </select>
          </label>
          <label>
            Discount
            <select
              value={draft.onSale}
              onChange={(e) => update("onSale", e.target.value)}
            >
              <option value="">All prices</option>
              <option value="true">On sale ({options.discounts.onSale})</option>
              <option value="false">
                Regular ({options.discounts.regularPrice})
              </option>
            </select>
          </label>
        </>
      )}
      <label>
        Sort
        <select
          value={request.sort}
          onChange={(e) =>
            setRequest((r) => ({ ...r, sort: e.target.value, page: 1 }))
          }
        >
          {[
            "newest",
            "oldest",
            "price_asc",
            "price_desc",
            "name_asc",
            "name_desc",
          ].map((sort) => (
            <option key={sort}>{sort}</option>
          ))}
        </select>
      </label>
      <label>
        Per page
        <select
          value={request.limit}
          onChange={(e) =>
            setRequest((r) => ({
              ...r,
              limit: Number(e.target.value),
              page: 1,
            }))
          }
        >
          {[12, 24, 48, 100].map((limit) => (
            <option key={limit}>{limit}</option>
          ))}
        </select>
      </label>
      {loading ? (
        <p role="status">Loading products…</p>
      ) : error ? (
        <p role="alert">
          {error}
          <button onClick={() => setRetry((r) => r + 1)}>Retry</button>
        </p>
      ) : products.length === 0 ? (
        <p>No products match. Remove a filter or widen the price range.</p>
      ) : (
        products.map((p) => (
          <article key={p._id}>
            <h2>{p.name}</h2>
            <span>${p.finalPrice.toFixed(2)}</span>
            {p.discountedPrice !== null && (
              <>
                <del>${p.price.toFixed(2)}</del>
                <span> -{p.discountPercentage}%</span>
              </>
            )}
          </article>
        ))
      )}
      {pagination && (
        <nav aria-label="Product pages">
          <button
            disabled={loading || !pagination.hasPrevPage}
            onClick={() => setRequest((r) => ({ ...r, page: r.page - 1 }))}
          >
            Previous
          </button>
          <span>
            {pagination.total} products · Page {pagination.page} of{" "}
            {Math.max(1, pagination.totalPages)}
          </span>
          <button
            disabled={loading || !pagination.hasNextPage}
            onClick={() => setRequest((r) => ({ ...r, page: r.page + 1 }))}
          >
            Next
          </button>
        </nav>
      )}
    </main>
  );
}
```

Reset page to 1 whenever filters, sorting or page size change. Abort superseded requests and guard both success and error handlers against stale responses. Debounce filter edits; avoid reloading facets for page/sort-only changes. In a larger app, equivalent React Query caching with query keys and AbortSignal is appropriate. Do not treat empty results as errors or clear selected zero-count controls. The server remains authoritative for checkout prices.

## Errors, performance and deployment

Invalid inputs return HTTP 400 with existing `{ "success": false, "message": "...", "code": "REQUEST_FAILED", "requestId": "..." }`, for example `minPrice must not exceed maxPrice`. Valid but unmatched filters return empty results. Database failures/timeouts return the existing sanitized 503 response, without internal database details.

The facet endpoint uses one aggregation with self-excluding branches, distinct grouping and database taxonomy lookups, plus at most two bounded metadata queries to restore known selected zero-count taxonomies. It does not load individual catalog documents into application memory. Existing Product indexes (identity, slugs, category/price, collections and group relations) are unchanged. Computed current prices, normalized legacy colors and self-excluding facets cannot be made index-covered simply by indexing original price or one embedded color. Literal regex matching and broad facet scans still require work proportional to the scoped matching set. Narrow fixed scopes/search where appropriate; inspect real `explain()`/traffic before planning deployment-specific compound indexes. MongoDB facet result/memory limits still apply to extremely high-cardinality catalogs.

Main listing/count and facet aggregation operations have a ten-second database execution limit and use existing sanitized timeout handling. This is an operation limit, not a total request-time guarantee. No Redis, new collection, materialized filter fields, index build, migration, reset, reseed, Atlas operation or existing-data rewrite is required or executed for this feature. Separate Bundle entities and memberships are unaffected.
