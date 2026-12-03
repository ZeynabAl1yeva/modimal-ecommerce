# Advanced product filtering implementation report

## Existing functionality inspected

The Product schema stores independent color documents, embedded main-color metadata, offered size labels and aggregate `stockQuantity`. Public visibility excludes `archivedAt` records; out-of-stock records remain publicly visible unless filtered. Related colors are batched by `productGroupId`, and bundles use canonical membership in their separate collection.

Existing product queries already supported single category, collection, color, size, Modiweek day, search, stock, sale status and current-price bounds. Five sorts and page/limit validation existed. Price sorting/filtering already used centralized Decimal128 half-up cents expressions, and normal reads retained the indexed find/count path. Existing repeated query keys/array formats were rejected. Pagination had four established fields. Category/collection detail routes forced path scope. Baseline verification from the preceding task was 292 backend and 97 admin tests.

## Newly implemented behavior

- Comma-separated category/collection/color/size/day selections: OR within a dimension, AND across dimensions; trimming, case normalization, whitespace handling, deduplication and bounded validation.
- Main-color extraction shared by product queries and dynamic facets, including selected embedded galleries and legacy first-color fallback. Related colors never cause a product to match another color.
- Added `oldest` sorting; all existing sort names remain. MongoDB ObjectId ascending breaks ties.
- Added `hasNextPage` and `hasPrevPage` to product pagination without renaming existing fields.
- Public `GET /api/products/filters`, registered before `/:id`, derives complete unpaginated self-excluding options and counts.
- Fixed `scopeCategory`, `scopeCollection` and `scopeDay` are accepted by both product endpoints and remain active in every facet.
- Dynamic colors, actual sizes with natural common-size ordering, existing category/collection IDs/names, Modiweek day names, current-price ranges, stock and discount counts.
- Selected options remain removable at count zero; missing color metadata has null HEX, unknown selected taxonomies have null IDs, and empty price ranges are null/null.
- Conflicting normalized color metadata is deterministically reported via warnings without rewriting products.
- Stock filtering consistently requires the existing availability flag and positive aggregate quantity, including handling inconsistent legacy zero-stock rows.
- Product and facet queries have a ten-second database execution bound and use existing sanitized timeout errors.

## Supported parameters and response contracts

The complete contract is in [CLIENT_API_GUIDE.md](../CLIENT_API_GUIDE.md), with actual JSON structures, examples, constraints, self-exclusion rules and React/Axios integration. Supported query names are `category`, `collection`, `color`, `size`, `day`, `minPrice`, `maxPrice`, `onSale`, `inStock`, `search`, `sort`, `page`, `limit`, `scopeCategory`, `scopeCollection`, and `scopeDay`. The existing admin-only `grouped=true` compatibility flag remains accepted; it does not group independent products.

Defaults remain page 1, limit 12, sort newest; maximum limit 100 and page 1000000. Multi-selects allow at most 20 raw tokens and each raw query parameter is at most 200 characters. Scope fields accept one slug. Empty tokens, unknown/operator/repeated parameters, malformed booleans, nonpositive pagination and reversed price bounds return the existing 400 envelope. Valid unmatched filters return empty results.

Pagination structure:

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

Facet response contains `success` and `data` with `colors`, `sizes`, `categories`, `collections`, `days`, `priceRange`, `availability`, `discounts`, `total` and `warnings`. The client guide shows the full JSON example. Unlike facet counts, `total` applies every active filter and agrees with listing totals. Facets validate but ignore page/limit/sort; they have no pagination object.

Example requests:

```http
GET /api/products?category=pants&color=black,white&size=M,L&minPrice=50&maxPrice=200&sort=price_asc&page=1&limit=12
GET /api/products/filters?scopeCategory=pants&color=black&size=M
GET /api/products/filters?scopeCollection=modiweek&scopeDay=monday
```

Category/collection/admin product listings share the extended parser/pagination. Dedicated Bundle endpoints, bundle memberships, authentication, checkout, media, product serializers and existing prices/IDs remain unchanged.

## Facet query implementation

`productFilters.js` is the shared parser/compiler for listing and facets. Visibility, fixed scopes and literal search are applied first. For facets, current-price expressions and compact derived main color/size/taxonomy/availability values are computed once, and unnecessary product fields are projected out before a single `$facet`.

Each branch matches all selections except its own dimension before grouping. Price range excludes both price bounds. Stock and sale branches exclude their respective boolean selection. Every branch retains fixed scope and search. Normalized array values are deduplicated per Product before unwinding, so duplicate stored sizes/collection references do not inflate counts. Related groups and Bundle entities are never counted as Product documents.

Category/collection/day display metadata uses database-side lookups into existing taxonomy models. At most two bounded additional metadata queries restore known selected category/collection options that have zero contextual matches. There is no per-product query or catalog fetch into application memory. Application sorting affects only aggregated option arrays, not Product documents.

For color conflicts, `_id` ascending fixes canonical name/HEX selection in the matching facet set. The response marks `inconsistentMetadata` and reports variants in `warnings`. Different contexts can select a different canonical row; this is documented rather than silently rewriting shared metadata. Common size ranking affects ordering only; available labels always come from MongoDB.

Ordinary listing retains find/count and batched related-color serialization. Price-sensitive listing retains the existing aggregation/facet pagination path. Both use the same validation and pricing selection compiler. Central pricing formulas and half-up rounding are reused without changing discount calculation or persistence.

## Indexes, migration and data safety

No Product schema, index or database migration was added. Existing indexes include identities/slugs, category/price, collections and independent-color group relations. Computed final prices and normalized legacy color/size expressions cannot be index-covered by simply adding an original-price/color index. A deployment-specific index proposal should follow real `explain()` plans and workload measurements; this task performs no speculative Atlas index builds.

No Redis, new collection, materialized filter database, backfill, reset, reseed, existing record update or Atlas operation was introduced or performed. Tests run against an explicitly named private temporary MongoDB database. Bundle setup from the earlier task remains separate and is not executed here.

## Changed files

| File                                   | Change                                                                                             |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `src/utils/productFilters.js`          | New shared parser, normalized main-color/size expressions, scope/filter compilation and pagination |
| `src/utils/productQuery.js`            | Reuse shared filtering, preserve both existing query paths, add metadata/time bounds               |
| `src/services/productFacets.js`        | New self-excluding aggregation, dynamic options and conflict reporting                             |
| `src/controllers/productController.js` | New public filters handler                                                                         |
| `src/routes/productRoutes.js`          | Register static filters route before identifiers                                                   |
| `admin/src/types/index.ts`             | Add optional pagination booleans for compatible shared types                                       |
| `tests/product-filters.test.js`        | 45 filtering/facet regression tests                                                                |
| `tests/api.test.js`                    | Assert additive pagination booleans in existing contract test                                      |
| `scripts/product-filter-openapi.js`    | New generated query/facet/pagination documentation                                                 |
| `scripts/update-admin-docs.js`         | Integrate documentation generator                                                                  |
| `docs/openapi.yaml`                    | Generated schemas, parameters, examples and error semantics                                        |
| `CLIENT_API_GUIDE.md`                  | New public integration guide and React/Axios examples                                              |
| `README.md`                            | Updated endpoint/filter/pagination reference and guide links                                       |
| `docs/PRODUCT_FILTERING_REPORT.md`     | This implementation report                                                                         |

## Verification

- Backend: **337 tests passed, ten suites**, including all 45 new filtering/facet regressions and existing discount, independent-color, Bundle, checkout, authentication, media and API tests.
- Frontend regression: **97 tests passed, two suites**.
- TypeScript and production frontend build: **passed** (`npm run admin:build` runs `tsc -b` and Vite).
- OpenAPI validation: **passed**, including extended pagination schemas. JavaScript syntax: **75 files passed**. The React guide JSX example also passed syntax transformation using the existing Vite toolchain.
- Tests cover OR/AND combinations, current-price ordering/ranges/rounding/free discounts, name/date/tie sorting, accurate totals, empty/out-of-range pages, contextual/self-excluding facets, fixed scopes, zero-count selected options, dynamic taxonomy/color/size metadata, duplicate prevention, conflict reporting/no writes, color lifecycle, legacy fallbacks, Modiweek, route ordering and injection/validation boundaries.

Logs are under ignored `.cache/facets-*`. The existing broad `npm run check` has the unrelated MOD-001 seed-category mismatch (`blouses-and-top` versus `top-and-blouses`). It is not resolved by changing or applying seed data in this task.

## Practical limits

Inventory remains aggregate, not per-size; the implementation makes no per-size stock claim. Literal regex matching, live current-price calculations and broad self-excluding facets still do work proportional to the scoped matching set. MongoDB facet memory/result limits apply at extreme option cardinalities; no external search/cache infrastructure was added. Public visibility continues to use existing product archival rules, rather than inventing a new publication field. No separate storefront UI was built, as requested.
