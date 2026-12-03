# Product discounts

The same pricing utility now also supports separately configured bundles. See [Bundles](BUNDLES.md) for inventory-deducting typed checkout with idempotency receipts; the legacy untyped product-only simulation described below retains its existing no-deduction behavior.

`price` remains the original USD price. `finalPrice` is the current selling price to display in the storefront and cart. The backend derives pricing for public/admin lists and details, category/collection product responses, related color products, duplication, and checkout.

## Stored configuration and validation

The existing Product collection gains two optional fields:

| Field                | Default | Rules                                                                    |
| -------------------- | ------- | ------------------------------------------------------------------------ |
| `discountEnabled`    | `false` | Boolean                                                                  |
| `discountPercentage` | `0`     | Finite number from 0 through 100; must be greater than zero when enabled |

The original `price` still accepts nonnegative monetary amounts with at most two decimals, maximum 100000 USD. Negative, nonfinite, and out-of-range percentages are rejected, even when disabled. Fractional percentages are supported. The simulated checkout supports zero-price products, so **100% discounts are allowed**.

`discountedPrice`, `finalPrice`, and `discountAmount` are calculated response fields, never persisted by the application. Supplying these at the root of a create/PATCH request returns 400. Related color descriptors contain response-only pricing metadata; it is ignored on round-trip and cannot update another product's pricing.

Disabled discounts have no pricing effect. The API can retain a valid nonzero percentage while disabled; the dashboard resets the percentage to zero when the toggle is turned off. PATCH preserves omitted configuration fields.

## Calculation

`src/utils/pricing.js` is the authoritative backend utility. It converts decimal number representations into exact BigInt fractions, works in integer cents, and rounds the discounted **unit** price half-up to cents:

`finalPrice = roundHalfUp(originalPrice × (1 − percentage / 100), 2)`

Savings are original cents minus final cents. Checkout multiplies the rounded unit cents by quantity and sums integer cents. Examples: 160 at 20% becomes 128, saving 32; 19.99 at 15% becomes 16.99, saving 3; 0.29 at 50% becomes 0.15. This avoids binary floating-point multiplication artifacts and MongoDB's half-even `$round` behavior.

Price-filtered/sorted queries use Decimal128 expressions from the same utility to calculate current selling cents before pagination. Existing category/search/inventory filters run first. Ordinary queries without pricing filters retain the existing indexed find/count path. Computed price ordering cannot use an index on original `price`; no redundant selling-price field or index is introduced.

## API examples

Create with the existing required product fields plus this configuration (fragment):

```json
{ "price": 160, "discountEnabled": true, "discountPercentage": 20 }
```

Update one product with `PATCH /api/admin/products/:id`:

```json
{ "price": 160, "discountEnabled": true, "discountPercentage": 20 }
```

Discounted product response (fragment):

```json
{
  "name": "Zulu Wrap Dress - Navy",
  "price": 160,
  "currency": "USD",
  "discountEnabled": true,
  "discountPercentage": 20,
  "discountedPrice": 128,
  "finalPrice": 128,
  "discountAmount": 32
}
```

Normal product response (fragment):

```json
{
  "name": "Zulu Wrap Dress - Copper",
  "price": 160,
  "currency": "USD",
  "discountEnabled": false,
  "discountPercentage": 0,
  "discountedPrice": null,
  "finalPrice": 160,
  "discountAmount": 0
}
```

Use `finalPrice` for selling-price display, `price` for the struck-through original, and `discountPercentage` for an active discount badge. Do not use truthiness to detect a discounted price: zero is valid. `discountedPrice` is null when inactive. Related `colorVariants` entries expose each associated product's own original price, currency, configuration and calculated fields.

`GET /api/products?onSale=true` selects valid enabled discounts. `onSale=false` selects the remainder. The same filter is available on admin lists and category/collection product responses. Combine it with existing filters, for example `?category=pants&onSale=true&page=1&limit=12`. `minPrice`, `maxPrice`, `price_asc` and `price_desc` now use **finalPrice before pagination**; pagination totals reflect the complete filtered result.

## Independent colors and checkout

Initial multi-color creation copies the entered discount configuration to each newly generated Product document. Subsequent price/discount edits affect only the selected product. Duplication and adding a related color copy the selected source's configuration once; later edits remain independent. Group identifiers and relationships are unchanged.

The existing simulated payment endpoint fetches current products from MongoDB, validates inventory/quantities, and calculates current unit prices and totals on the server. Submitted prices, discounts and totals are rejected. Changes since cart display are reflected at checkout. There is no persisted cart/order or historical purchase-price storage in this project; no order model or payment provider was introduced. The existing simulation still does not decrement stock.

## Admin use

Create/Edit retains the existing Basic Information layout with Original price (USD), Currency, Enable discount, percentage, read-only calculated price, savings, and a compact price preview. The preview updates immediately; saved/API values always come from the backend. Invalid active percentages produce a clear validation message. Turning discounts off hides their controls and preview.

The existing Products Price column shows current price, struck original and percentage badge for sales, and the normal price otherwise. The optional discount filter composes with existing filters, actions and pagination.

## Compatibility and migration

**No migration is required or executed.** Missing fields are treated as disabled/zero on reads; normal legacy finalPrice equals the existing price. Reading a product does not backfill its database record. Existing prices, records, images and identifiers are preserved. No Atlas reset, reseeding, or bulk product update was performed. Tests use isolated temporary MongoDB databases.

## Changed files

Backend:

- `src/utils/pricing.js` — central validation, cents arithmetic, serialization values and aggregation expressions.
- `src/models/Product.js` — stored discount configuration and validation.
- `src/utils/adminValidation.js` — validated create/update configuration.
- `src/controllers/adminCatalogController.js` — validate merged product pricing before saving.
- `src/utils/productColors.js` — consistent root and independent related-product pricing.
- `src/utils/productQuery.js` — onSale and final-price filtering/sorting before pagination.
- `src/controllers/paymentController.js` — fresh backend selling prices at checkout.
- `tests/discounts.test.js` — pricing, CRUD, legacy, query, independent colors, duplication and checkout regressions.

Admin:

- `admin/src/types/index.ts` and `admin/src/utils/catalog.ts` — pricing types, form validation/defaults, safe writable payloads.
- `admin/src/utils/pricing.ts` — temporary exact-decimal preview.
- `admin/src/components/ProductPrice.tsx` — reusable price display.
- `admin/src/components/ProductPricingFields.tsx` — pricing controls and live preview.
- `admin/src/pages/ProductEditor.tsx`, `admin/src/pages/Products.tsx`, `admin/src/styles.css` — editor/list integration and scoped styling.
- `admin/src/test/admin.test.tsx` — preview, validation, save/load and list regressions.

Documentation: `scripts/update-admin-docs.js`, `docs/openapi.yaml`, this guide, `docs/ADMIN.md`, and `README.md`.

## Verification

- Backend: **264 tests passed, 8 suites**, including 33 dedicated discount regressions.
- Admin: **89 tests passed, 2 suites**.
- TypeScript and production frontend build: **passed** (`npm run admin:build`, which runs `tsc -b` and Vite).
- JavaScript syntax: **61 files passed**. OpenAPI validation: **passed**, checked separately from the existing seed-data validator.
- The broader `npm run check` retains an unrelated bundled-data failure: MOD-001 references category `blouses-and-top`, while the category dataset uses `top-and-blouses`. No seed data was changed or applied to the database to resolve it.

Checks used the existing bundled Node 26.13.1 runtime. Test/build logs are in ignored `.cache/discounts-*` files.
