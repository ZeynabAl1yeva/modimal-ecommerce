# Product identification — MongoDB _id as primary

## Diagnosis and chosen contract

The original public and admin detail controllers called `Product.findOne({ id: req.params.id })`. That queries the custom `MOD-...` field, not MongoDB `_id`. A valid MongoDB ObjectId therefore returned `Product not found` even when the record existed.

The custom field was also used by admin links and action buttons, frontend form ID generation, backend ID generation, sort tie-breakers, checkout, and the optional legacy JSON seed importer. None of these require a second generated identifier for normal product management. This update makes MongoDB `_id` canonical while retaining old aliases and the legacy importer.

Current product identity rules:

- **`_id`**: primary identifier, assigned automatically, immutable. Responses serialize it as a 24-character hexadecimal string. New products and duplicates do not generate a custom ID.
- **`slug`**: editable SEO-friendly identifier. It remains uniquely indexed and is available through explicit slug lookup.
- **`id`**: optional, deprecated legacy `MOD-...` alias. Existing stored values are preserved and returned. Older API clients/imports may still supply one explicitly; normal admin creation does not send one. Updates cannot replace an existing alias.

There is no automatic record migration, ID rewrite, legacy-field deletion or database reset. Existing product `_id` values and image references remain unchanged.

## Product API lookups

Use MongoDB `_id` from product responses:

```text
GET    /api/products/507f1f77bcf86cd799439011
GET    /api/admin/products/507f1f77bcf86cd799439011
PATCH  /api/admin/products/507f1f77bcf86cd799439011
DELETE /api/admin/products/507f1f77bcf86cd799439011
POST   /api/admin/products/507f1f77bcf86cd799439011/duplicate
```

These are illustrative IDs: use an actual response's `_id`. Existing `MOD-...` aliases still resolve for older links and requests. Admin reads/actions also accept valid SEO slugs for compatibility, although the dashboard always uses `_id`.

Public SEO routes:

```text
GET /api/products/slug/linen-wrap-top
GET /api/products/linen-wrap-top
```

A 24-hex value in the ordinary detail path always means MongoDB `_id`. If a product's slug itself looks like an ObjectId, use the explicit `/slug/:slug` route to avoid ambiguity. Valid but absent IDs and malformed/unknown identifiers return 404 rather than a Mongoose cast error / 500. Query operators are never accepted as identifier objects.

List responses and pagination retain their existing envelopes. Stable sorting now uses `_id` as the tie-breaker, including products that have no legacy alias. Existing `id` values are included only when stored; an `_id` value is not silently fabricated into the legacy `id` field.

## Creation and editing

The admin product form no longer generates, requires or edits `MOD-...` identifiers. Creation explains that MongoDB assigns the ID on save. Editing displays the MongoDB ID as a read-only value. Slug, name, subtitle, descriptions, color galleries, sizes, price and inventory remain editable as before.

Product tables, overview links, duplicate/delete actions, detail queries and edit requests use `_id`. Old bookmarked `MOD-...` edit URLs remain accepted. Product request validation rejects `_id` in writable payloads; it is never forwarded into `$set` updates. Existing legacy aliases remain unchanged when other fields are saved.

Duplication creates a new MongoDB `_id` and slug, copies the intended product fields/galleries and does not copy or generate a legacy alias. The source product and its IDs are untouched.

## Simulated checkout

The request field name stays `productId`, but its preferred value is `product._id`:

```javascript
const { data: products } = await fetch('http://localhost:5000/api/products').then(r => r.json());
if (!products.length) throw new Error('Add a product first');
const product = products[0];
const result = await fetch('http://localhost:5000/api/payment/checkout', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ items: [{ productId: product._id, quantity: 2 }], paymentMethod: 'demo' })
}).then(r => r.json());
```

Legacy `MOD-...` references still work. If a cart references the same product using both `_id` and its old alias, the backend combines those quantities under the canonical `_id` before checking stock and calculating the total. This prevents mixed identifiers from bypassing quantity/stock limits. Prices still come from MongoDB. Checkout remains simulation-only, changes no stock and persists no payments/orders.

## Important: the legacy unique ID index

The former schema declared a non-sparse unique index on `id`, usually named `id_1`. Such an index can prevent multiple products from omitting that field. Making the schema field optional alone does not repair that existing database constraint.

The new schema declares a separately named partial unique index:

```javascript
{ key: { id: 1 }, name: 'legacy_product_id_unique', unique: true,
  partialFilterExpression: { id: { $type: 'string' } } }
```

This continues enforcing uniqueness of stored string aliases while permitting any number of products with no legacy ID. Fresh databases need no manual migration. Existing sparse or compatible partial indexes also allow missing fields.

For a database that still has the old blocking index, an opt-in **index-only** migration is included. It never updates, deletes or recreates product records, `_id` values or `id` values.

First review the plan from the project root:

```powershell
npm run products:migrate-identifiers
```

This defaults to **dry-run**. It reads only index metadata, does not import Mongoose models and therefore cannot trigger their automatic index/collection initialization. It prints the names of blocking single-field `id` indexes and the replacement name, not credentials or product records.

If the plan identifies an old blocking index, review it and explicitly apply:

```powershell
npm run products:migrate-identifiers -- --apply
```

The apply operation:

1. Validates any existing replacement index configuration.
2. Creates/verifies the replacement unique partial index **before** retiring the old constraint.
3. Drops only identified non-sparse, non-partial, single-field unique `id` indexes.
4. Leaves `_id_`, slug and all other indexes intact.
5. Performs zero record writes and can be rerun idempotently.

If replacement index creation fails, the old constraint is not dropped. The script never calls `syncIndexes`, drops collections, deletes documents or unsets fields. It uses the same URI-selected database as the app; no database-name switch is introduced.

**The migration was tested only on disposable local MongoDB and was not executed against your configured Atlas database.** This honors the request to avoid destructive database changes. If the old index remains, the API deliberately returns 409 / `LEGACY_ID_INDEX_MIGRATION_REQUIRED` for new creation/duplication without a legacy alias, before inserting a partial record. Its message supplies the review/apply command. Existing product reads and edits continue working; requests that explicitly supply a valid legacy alias remain compatible.

There is no plan in this update to remove the `id` field from existing documents. A future field-removal migration would require a separate consumer audit and explicit data migration plan.

## Legacy seed compatibility

The existing optional JSON importer retains legacy `id` upserts to preserve the stable demo dataset and existing idempotency. It does not generate custom IDs for new admin products and is not run on server startup. No catalog JSON or existing records were modified. The seed CLI regression was run only against its isolated test database as part of the requested full test suite, never against Atlas.

## Swagger and Postman

Swagger now documents `_id` as primary/read-only, `id` as optional/deprecated, explicit slug reads, identifier compatibility, checkout's MongoDB IDs and immutable update behavior. `ProductWrite` does not include `_id` and no longer requires any generated ID.

In the supplied Postman collection, set `productId` to an actual product `_id` from `GET /api/products`. Detail and checkout examples use that collection variable.

## Verification

- **192 backend tests passed**, including the isolated seed CLI test; none skipped.
- **63 frontend tests passed**.
- TypeScript checking and Vite production build: **PASS**.
- JavaScript syntax and OpenAPI validation: **PASS**.
- `npm run check`: **blocked by existing bundled seed data**. `MOD-001` references category `blouses-and-top`, while `data/categories.json` defines `top-and-blouses`; the validator stops at this invalid category/collection reference. The bundled data was left unchanged. Syntax and OpenAPI validation were also run independently and passed.

New regressions cover MongoDB detail lookups, uppercase hex, valid-missing and malformed IDs, legacy aliases, explicit/fallback SEO slugs, ambiguous 24-hex slugs, `_id` edit/duplicate/delete, immutable identity, new records without custom IDs, stable pagination, checkout with MongoDB IDs, mixed-alias quantity aggregation, legacy alias uniqueness, and dry-run/apply/index idempotency with snapshots proving records and IDs are unchanged. The frontend tests assert canonical edit URLs, read-only MongoDB ID display and absence of generated/writable custom IDs.

All database writes and index operations in automated verification were confined to disposable local MongoDB processes. No existing Atlas records, legacy aliases, credentials, images or unrelated fields were modified. Live Atlas index state was not inspected or changed.

## Files changed

| File | Purpose |
| --- | --- |
| `src/utils/productIdentity.js` | Shared validated `_id`, legacy and slug lookup policy |
| `src/services/productIdentityIndexes.js` | Detect blocking ID indexes and implement the guarded metadata-only migration |
| `scripts/migrate-product-identifiers.js` | Opt-in dry-run/apply CLI with credential-free errors |
| `src/models/Product.js` | Optional legacy alias, partial unique index, no automatic virtual `id` alias |
| `src/controllers/productController.js` | MongoDB-first public detail lookup and explicit slug support |
| `src/routes/productRoutes.js` | Register explicit `/slug/:slug` before the generic detail route |
| `src/controllers/adminCatalogController.js` | Canonical lookups/writes, no custom-ID generation, safe creation guard and duplication |
| `src/controllers/paymentController.js` | MongoDB checkout IDs, preserved legacy aliases and canonical quantity aggregation |
| `src/utils/productQuery.js` | Canonical `_id` sorting tie-breakers |
| `src/utils/productColors.js` | Consistent `_id` string serialization while retaining stored legacy fields |
| `src/middleware/errorMiddleware.js` | Preserve the actionable legacy-index migration error code |
| `admin/src/types/index.ts` | Mark legacy `id` optional; keep `_id` canonical |
| `admin/src/utils/productRoute.ts` | Accept primary ObjectIds and old bookmarked routes |
| `admin/src/utils/catalog.ts` | Remove custom-ID generation and writable draft/payload field |
| `admin/src/pages/ProductEditor.tsx` | Read-only MongoDB identity on edit; no ID input on create |
| `admin/src/pages/Products.tsx` | `_id` links, keys and actions |
| `admin/src/pages/Dashboard.tsx` | `_id` overview links and keys |
| `tests/product-identity.test.js` | New identity, alias, checkout and migration regressions |
| `tests/admin.test.js` | Existing management tests now use canonical IDs |
| `admin/src/test/admin.test.tsx` | Canonical UI fixtures/assertions and stable lazy-dashboard test loading |
| `admin/src/test/request-safety.test.ts` | Canonical/legacy route validation regression |
| `scripts/update-admin-docs.js` | Regenerate canonical identity, slug, compatibility and checkout documentation |
| `docs/openapi.yaml` | Generated API contracts |
| `docs/modimal.postman_collection.json` | Canonical product ID variable/examples |
| `package.json` | Add index migration command; no dependency changes |
| `README.md`, `docs/ADMIN.md`, `docs/COLOR_VARIANTS.md` | Align current guidance and examples with `_id` |
| `docs/PRODUCT_IDENTIFIERS.md` | This analysis, index migration plan, contracts and verification report |
