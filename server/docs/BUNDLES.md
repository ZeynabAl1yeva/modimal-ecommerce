# Bundle management

Bundles are separately purchasable combinations of **existing** Product documents. Creating a bundle never creates or duplicates products. Each independent color product must be selected explicitly.

## Models, relationships and indexes

`Bundle` uses the dedicated `bundles` collection. It stores `_id`, `name`, optional `subtitle`, unique SEO `slug`, `description`, ordered `images`, ordered `products`, manually configured original `price`, USD `currency`, `discountEnabled` (default false), `discountPercentage` (default zero), `isActive` (default false), and timestamps.

`products` is the only canonical relationship array:

```json
[
  { "productId": "507f1f77bcf86cd799439011", "quantity": 1 },
  { "productId": "507f1f77bcf86cd799439012", "quantity": 2 }
]
```

There is no duplicate membership array on Product. Reverse relationships query Bundle membership, so changes from either editor appear automatically in the other. Unchanged memberships preserve quantities and ordering; new ones use quantity one. Independent colors never inherit another color's memberships implicitly.

Drafts can contain fewer than two products. Publication requires two distinct existing unarchived USD products and an image. Duplicate references are rejected; use quantity instead. Quantities are positive integers 1–100, with at most 100 distinct members and 20 images.

Removing a product from an active two-product bundle returns 409 naming the affected bundle. Deactivate or update that bundle first. Product archival is blocked by active **or inactive** bundle memberships and identifies their names and IDs. Bundle deletion removes only the Bundle document and canonical memberships; products and media are preserved.

Bundle writes and product membership changes use transactions. Referenced Product rows are touched to serialize against concurrent archival. Product edits with membership updates read and merge the product within the transaction. Unsupported standalone MongoDB fails clearly with 503 rather than allowing partial relationships. Atlas and MongoDB replica sets support the required transactions.

New indexes:

| Collection       | Index                         | Purpose                            |
| ---------------- | ----------------------------- | ---------------------------------- |
| bundles          | slug, unique                  | SEO identifier                     |
| bundles          | products.productId + isActive | Reverse memberships                |
| bundles          | isActive + createdAt + _id    | Published lists                    |
| checkoutreceipts | userId + key, unique          | Account-scoped payment idempotency |

`CheckoutReceipt` stores the authenticated user, key, request fingerprint, completed demo response, purchase snapshots, and timestamps. Bundle snapshots include name, included product IDs/names/quantities, original price, percentage and final unit price. Later catalog edits do not change them. Receipts are deliberately retained: expiration could allow an old key to deduct stock again. This minimal receipt is not an order-management UI or a new payment provider.

Internal `bundleRevision` Product counters and `checkoutRevision` Bundle counters provide write-conflict detection, not duplicated relationships. They are excluded from response serializers and new color-product copies.

## Pricing and inventory

The administrator enters the bundle's original `price`; member selection and individual product prices never overwrite it. The existing centralized pricing utility derives `discountedPrice`, `finalPrice` and `discountAmount`. It uses exact decimal fractions, integer cents and half-up unit-price rounding. Enabled percentages must be finite, greater than zero and at most 100; disabled discounts have no effect. Free 100% discounts are supported. Original prices retain the existing two-decimal, nonnegative, maximum 100000 USD rules. Client-calculated price fields are rejected.

A 220 bundle at 20% has `finalPrice: 176`, `discountedPrice: 176`, and `discountAmount: 44`. Individual product discounts do not stack onto the configured bundle price.

Comparison totals use current product prices and required quantities:

- `individualOriginalPriceTotal`: sum of original unit cents × required quantities.
- `individualFinalPriceTotal`: sum of current selling unit cents × required quantities.
- `totalSavings`: current individual total minus bundle final price. Negative values are preserved and produce an admin warning that separate purchases are cheaper.

Price changes update comparison totals but leave the bundle's manually configured price unchanged.

Bundle availability is `min(floor(product stock / required quantity))`. For stocks 15, 8, 20 and quantities 1, 1, 2, it is 8. Missing, archived, unavailable or non-USD required products make the bundle unavailable. Drafts with fewer than two members have zero availability.

The existing catalog tracks **aggregate** `stockQuantity`, not per-size inventory. Optional checkout size choices are validated against offered labels. No per-size stock was invented, and aggregate availability does not claim availability for hypothetical per-size allocations.

List availability and sale filters execute in MongoDB before pagination. Database-side product lookups avoid a query per member. Reverse memberships return compact bundle summaries without nested products; bundle details contain compact products without nested bundles.

## Admin dashboard

The sidebar's Bundles section provides paginated search, publication/stock/discount filters, thumbnails, product counts, sale prices, derived availability, Edit, Activate/Deactivate and Delete.

Create/Edit includes general information, publication, the existing media ImageEditor, ordered member selection, quantities, product edit links, and pricing controls. Product search is paginated in eight-result pages, with existing category/collection filters. Results show thumbnail, main color/swatch, prices and stock. Duplicate selection is prevented. Selected members can be reordered, removed and edited. Existing upload security, media selection, previews, gallery ordering and image removal are reused. Media deletion checks Bundle references too; removing a gallery reference never deletes a shared file.

The pricing section shows both comparison totals, manually editable original price, discount toggle/percentage, read-only discounted price, savings, selling price and the separate-purchase warning. Changes update previews immediately without changing the manually entered price.

Product Create/Edit has a searchable Bundle Membership section with removable selected cards, including inactive bundles. Creation shows an explicit picker for each color. Existing product memberships include quantities/order in the canonical Bundle and are updated atomically; unsaved selections participate in the editor's unsaved-change handling.

## Endpoints

Responses follow `{ "success": true, "data": ... }`; lists additionally contain `pagination`.

| Endpoint                      | Purpose                              |
| ----------------------------- | ------------------------------------ |
| GET /api/bundles              | Active/published compact summaries   |
| GET /api/bundles/:id          | Active detail by ObjectId or slug    |
| GET /api/bundles/slug/:slug   | Explicit SEO lookup                  |
| GET /api/admin/bundles        | All admin summaries                  |
| POST /api/admin/bundles       | Create from existing products        |
| GET /api/admin/bundles/:id    | Editable details and compact members |
| PATCH /api/admin/bundles/:id  | Edit or change publication           |
| DELETE /api/admin/bundles/:id | Delete only this bundle              |

List filters: `search`, `page`, `limit` (1–100), `inStock`, `onSale`; admin additionally supports `isActive`. Boolean filters accept `true`/`false`, combine before pagination and reject malformed/repeated parameters. Public endpoints never expose inactive bundles. Admin routes reuse cookie authentication, role checks, trusted origins, CSRF and serialized catalog writes. Existing sanitized error logging remains; there was no persistent catalog audit log to extend.

### Bundle create/update

Illustrative IDs/image URLs below must be replaced with actual existing records/media:

```json
{
  "name": "Summer Essentials",
  "subtitle": "Your everyday summer essentials",
  "slug": "summer-essentials",
  "description": "A curated summer wardrobe.",
  "images": ["/images/summer-bundle.webp"],
  "products": [
    { "productId": "507f1f77bcf86cd799439011", "quantity": 1 },
    { "productId": "507f1f77bcf86cd799439012", "quantity": 2 }
  ],
  "price": 220,
  "currency": "USD",
  "discountEnabled": true,
  "discountPercentage": 20,
  "isActive": true
}
```

PATCH accepts changed fields only, for example `{ "isActive": false }` or `{ "price": 220, "discountEnabled": true, "discountPercentage": 20 }`. Omitted fields are preserved.

Bundle detail response fragment (member prices 90 and 80):

```json
{
  "success": true,
  "data": {
    "_id": "607f1f77bcf86cd799439011",
    "name": "Summer Essentials",
    "slug": "summer-essentials",
    "price": 220,
    "currency": "USD",
    "discountEnabled": true,
    "discountPercentage": 20,
    "discountedPrice": 176,
    "finalPrice": 176,
    "discountAmount": 44,
    "individualOriginalPriceTotal": 250,
    "individualFinalPriceTotal": 250,
    "totalSavings": 74,
    "productCount": 2,
    "inStock": true,
    "availableQuantity": 8,
    "products": [
      {
        "productId": "507f1f77bcf86cd799439011",
        "quantity": 1,
        "product": {
          "_id": "507f1f77bcf86cd799439011",
          "name": "Linen Shirt - White",
          "slug": "linen-shirt-white",
          "price": 90,
          "finalPrice": 90,
          "images": ["/images/linen-shirt.webp"]
        }
      }
    ]
  }
}
```

The fragment shows one member; full detail returns every ordered member. If data was changed outside the API, unavailable/missing references produce `product: null` and zero availability so administrators can repair membership.

### Product reverse relationships

Public product detail retains existing fields and adds `bundles: []` when unrelated. Otherwise it contains active compact summaries with `_id`, name, subtitle, slug, images, original/configured/calculated prices, productCount, inStock and availableQuantity. Admin product detail includes inactive memberships too. These summary objects do not recursively contain products.

Example product response fragment:

```json
{
  "_id": "507f1f77bcf86cd799439011",
  "name": "Linen Shirt - White",
  "price": 90,
  "finalPrice": 90,
  "bundles": [
    {
      "_id": "607f1f77bcf86cd799439011",
      "name": "Summer Essentials",
      "slug": "summer-essentials",
      "images": ["/images/summer-bundle.webp"],
      "price": 220,
      "currency": "USD",
      "discountEnabled": true,
      "discountPercentage": 20,
      "discountedPrice": 176,
      "finalPrice": 176,
      "discountAmount": 44,
      "productCount": 2,
      "inStock": true,
      "availableQuantity": 8
    }
  ]
}
```

Existing product PATCH accepts desired membership IDs:

```json
{ "bundleIds": ["607f1f77bcf86cd799439011"] }
```

Omit to preserve; use an empty array to remove, subject to active minimum-member validation. Single-product creation can include `bundleIds`; the new ObjectId is added within the same transaction. Multi-color creation uses this additional field alongside the existing product body:

```json
{
  "colorBundleMemberships": {
    "navy": ["607f1f77bcf86cd799439011"],
    "copper": [],
    "black": []
  }
}
```

Nonempty root `bundleIds` is rejected for multi-color creation to prevent implicit selection of every color. Creation-key retry fingerprints include membership selection; retries never append duplicates.

Errors: 400 validation, invalid publication, duplicates or missing/archived members; 401/403 authentication/CSRF/origin; 404 missing or inactive public entity; 409 duplicate slug, forbidden member removal/archive, insufficient inventory or conflicting idempotency payload; 503 database/transaction/index setup unavailable. Failed transactions do not leave partial relationships, products, receipts or deductions.

## Checkout and idempotency

The existing authenticated `POST /api/payment/checkout` supports new typed product/bundle carts:

```json
{
  "paymentMethod": "demo",
  "idempotencyKey": "checkout-unique-key-123456",
  "items": [
    {
      "type": "product",
      "productId": "507f1f77bcf86cd799439011",
      "quantity": 1
    },
    { "type": "bundle", "bundleId": "607f1f77bcf86cd799439011", "quantity": 2 }
  ]
}
```

Checkout fetches current bundle/member prices, quantities, publication and inventory. It aggregates all overlapping requirements across individual items and bundles, validates stock and optional size labels, calculates current selling unit prices in cents, and deducts all stock plus writes the successful demo receipt in one transaction. Products reaching zero stock become unavailable. Concurrent transactions retry against current state; there is no partial deduction or overselling.

Frontend prices, discounts, totals and card details are rejected. Bundle discounts apply only to the bundle's manual price. Current catalog pricing is used even if cart display is stale. Bundle configuration is locked against concurrent change during purchase. Purchase snapshots remain unchanged after later edits.

The key must be 16–100 ASCII letters/numbers/hyphens. Retain the same key **and body** for retrying an uncertain payment: the same user/key/payload returns the original response/paymentId without another deduction. Changed payload with the same key returns 409. Use a new key for a different purchase. Optional product `size` or bundle `sizes: { "productObjectId": "M" }` must reference offered labels and actual members.

**Compatibility:** old untyped product-only items (`productId`, `quantity`, no key) retain the existing no-stock-deduction demonstration behavior. New inventory-deducting checkout requires a type on every item and an idempotency key; do not mix legacy items into the new path. No real payment provider was introduced.

## Frontend integration

The storefront itself is outside this admin/API repository. Adapt these hypothetical `/bundles/:slug` and `/products/:slug` routes to its router:

```js
const API = "http://localhost:5000/api";
const { data: bundles, pagination } = await fetch(
  `${API}/bundles?page=1&limit=12`,
).then((r) => r.json());
const { data: bundle } = await fetch(
  `${API}/bundles/${encodeURIComponent(bundleSlug)}`,
).then((r) => r.json());
const { data: product } = await fetch(`${API}/products/${productId}`).then(
  (r) => r.json(),
);

const bundleCards = bundles.map((b) => ({
  href: `/bundles/${b.slug}`,
  image: b.images[0],
  name: b.name,
  price: b.finalPrice,
  originalPrice: b.price,
  available: b.inStock,
}));
// Show original price struck through and percentage when discountedPrice !== null.
const includedProducts = bundle.products.map((m) => ({
  quantity: m.quantity,
  name: m.product?.name,
  image: m.product?.images[0],
  href: m.product ? `/products/${m.product.slug}` : null,
}));
const relatedBundles = product.bundles.map((b) => ({
  href: `/bundles/${b.slug}`,
  image: b.images[0],
  name: b.name,
  price: b.finalPrice,
  available: b.inStock,
}));
cart.push({ type: "bundle", bundleId: bundle._id, quantity: 1 });
const idempotencyKey = crypto.randomUUID(); // retain for retries
const payment = await fetch(`${API}/payment/checkout`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  },
  body: JSON.stringify({ paymentMethod: "demo", idempotencyKey, items: cart }),
}).then((r) => r.json());
```

The existing taxonomy Collection `bundles` remains unchanged, including `/images/bundles.png`, `/images/header-bundles.png` and its individual-product relationships. Use `/api/bundles` for purchasable cards; `/api/collections/bundles` can continue providing collection metadata/header presentation. Its legacy products are individual products, not Bundle entities. No taxonomy functionality was removed. Any later cleanup should first audit consumers/assignments and separately review deprecation; nothing should be automatically deleted or migrated.

## Explicit database setup

No existing-record migration, reset, reseed, price rewrite or image deletion is needed or performed. New models disable automatic collection/index creation, so importing the server does not create them in Atlas. Existing product-only APIs work before bundle setup; new bundle writes and typed checkout fail clearly until required indexes exist.

Review new-only indexes without connecting to a database:

```powershell
npm run bundles:indexes
# Equivalent: npm run bundles:indexes -- --dry-run
```

After explicit approval for the target database, an operator can run:

```powershell
npm run bundles:indexes -- --apply
```

This reads the existing root `.env` `MONGO_URI`, creates only new collections/indexes, never drops indexes and never edits existing records. Existing conflicts fail rather than deleting duplicates. Do not apply to Atlas until approved. **Only the dry run was executed for this implementation.** Replica-set support is required for transactional writes and typed checkout.

If the system Node is outdated, select the bundled runtime:

```powershell
$env:Path = "$PWD\.cache\runtime\node-v26.13.1-win-x64;$env:Path"
```

## Changed files

New backend: `src/models/Bundle.js`, `src/models/CheckoutReceipt.js`, `src/services/bundles.js`, `src/services/bundleStorage.js`, `src/services/bundleCheckout.js`, `src/controllers/bundleController.js`, `src/routes/bundleRoutes.js`.

Backend integration: `src/app.js`, `src/routes/adminRoutes.js`, `src/controllers/adminCatalogController.js`, `src/controllers/productController.js`, `src/controllers/paymentController.js`, `src/services/productGroups.js`, `src/services/mediaService.js`, `src/utils/productColors.js`.

New admin: `admin/src/components/CatalogPicker.tsx`, `admin/src/pages/Bundles.tsx`, `admin/src/pages/BundleEditor.tsx`.

Admin integration: `admin/src/App.tsx`, `admin/src/layouts/AdminLayout.tsx`, `admin/src/pages/ProductEditor.tsx`, `admin/src/types/index.ts`, `admin/src/styles.css`.

Tests/tooling/docs: `tests/bundles.test.js`, `admin/src/test/admin.test.tsx`, `scripts/bundle-indexes.js`, `scripts/bundle-openapi.js`, `scripts/update-admin-docs.js`, `package.json`, `docs/openapi.yaml`, `docs/BUNDLES.md`, `docs/ADMIN.md`, `docs/PRODUCT_DISCOUNTS.md`, `README.md`.

## Verification and limitations

Backend: **292 tests passed, nine suites**, including 28 dedicated bundle regressions. They cover CRUD/no product creation, reverse relationships, independent colors, rollback, idempotent creation, publication, discounts/rounding, price independence, derived inventory filters, archive conflicts, media protection, transaction-unavailable handling, mixed checkout aggregation, free bundles, deduction/rollback, concurrent duplicate payments and immutable snapshots. Tests use private temporary MongoDB; they do not read Atlas.

Frontend: **97 tests passed, two suites**, covering bundle lists/filters/activation, creation with paginated existing selection, duplicate prevention, quantities/reordering, publication validation, pricing warnings, reverse membership load/add/remove, per-color selectors, and existing admin regressions. **TypeScript and production Vite build passed. OpenAPI validation passed. JavaScript syntax passed for 71 files.** The index command dry run passed without connecting to a database. Logs are in ignored `.cache/bundles-*`.

Limitations: payment remains simulated; receipt retention/administration has no new UI; inventory remains aggregate; live availability calculations are not materialized/indexed stock totals; literal search is not a full-text search service. Atlas setup remains unapplied. The broad `npm run check` retains the existing MOD-001 bundled category mismatch (`blouses-and-top` versus `top-and-blouses`); seed data was not changed or applied to fix it.
