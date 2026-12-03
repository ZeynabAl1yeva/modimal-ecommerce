# Independent products for every color

> The independent-product architecture remains current. The later [Related Products and Material retirement](RELATED_PRODUCTS_MATERIAL.md) update replaces plain related links with cards and retires Material from forms/new writes. References below to initially copying Material describe the earlier version; existing stored values are preserved, but new products no longer copy that field.

## Confirmed cause and actual MongoDB inspection

The previous source did create multiple real Product documents for new modern color-form submissions. However, it deliberately collapsed them in the admin list using `grouped=true`, retained shared product names, and used `saveProductGroup` to synchronize business fields during editing. That behavior did not meet the corrected requirement for independent products.

A read-only inspection of the actual configured Atlas database found **two Product documents**, not four. Neither has a `productGroupId`: both are legacy records containing two embedded colors. Existing products were never automatically migrated, as the previous instructions expressly prohibited applying a live migration without approval. Consequently, their color-specific sibling documents do not yet exist. This was verified in MongoDB, rather than inferred from the dashboard.

The live migration dry-run returned the following reviewable plan:

| Existing ID / product                        | Preserved main product after migration                                             | Additional independent product | Stock allocation                 |
| -------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------ | -------------------------------- |
| `6af7598b9065e3e9a5aebf9c` / Wrap top        | Wrap top - first-color; original ID and `wrap-top-copy-1794595211575` URL retained | Wrap top - second-color        | Existing main 120; new sibling 0 |
| `6af8ba485ef68c9fd42dc882` / Zulu Wrap Dress | Zulu Wrap Dress - Navy; original ID and `zulu-wrap-dress` URL retained             | Zulu Wrap Dress - Copper       | Navy 54; new Copper 0            |

Result: **2 existing records → 4 records**, comprising two in-place conversions and two new siblings. There are no generated-slug conflicts. The original URLs are intentionally preserved to protect existing links; a color's URL can later be edited independently if desired.

The actual embedded colors contain only name, slug, HEX and images; no per-color inventory quantities are stored in these two records. The 120/54 main allocations and zero new-sibling allocations therefore preserve the existing combined total of 174 rather than inventing or duplicating stock. Existing independently stored color products retain their own quantities unchanged.

The dry-run also found the blocking non-sparse unique legacy index **`id_1`**. The separate index-only migration plan reports replacement index `legacy_product_id_unique`, with **zero product records modified**. Both plans were run in dry-run mode only. A before/after checksum verified that the color dry-run left product records, indexes and collection names unchanged. No live migration, reset, seed, password change or image deletion was performed.

## Creation and independent editing

The existing multi-color creation form remains. One save creates one actual Product document per color in a transaction: one color produces one document, three produce three, and five produce five. Generated names are `{baseProductName} - {colorName}`. Slugs are independently unique and derived from the base URL/color unless explicitly supplied. Repeated color suffixes are stripped when generating names/URLs. Every product uses MongoDB `_id`; no new custom MOD identifier is generated.

Creation copies subtitle, description, price/currency, category, collections, Modiweek days, sizes, material, care, fitting, shipping/returns, product-detail text, detail entries, merchandising and the other existing Product fields. The main color and gallery belong only to the respective document. Initial top-level stock is assigned only to the chosen main color; other generated products start with zero stock. Existing per-product color stock is retained during migration. There is no per-size SKU or inventory model.

**PATCH updates exactly one document.** Shared-field synchronization has been removed. Changing price, category, collections, name, subtitle, descriptions, sizes, inventory, availability, material, detail fields or merchandising does not update sibling fields or their timestamps. Editing an embedded historical record also does not silently generate siblings or discard its other unconverted galleries. That conversion requires the explicitly approved migration.

The edit form shows only the selected document's color/gallery, its actual URL slug and its own business information. It does not open a shared group editor. Related color links open their own `_id` routes. Editing a product's name remains independent; the system does not continually force a creation-time name back onto a manually edited title.

**Add related color** is a separate, explicit action in the edit screen. `POST /api/admin/products/:id/colors` accepts a new color name, slug, HEX, gallery, optional product slug and creation key. It copies the selected product's current information once and inserts only the new product. It never modifies existing records; new stock starts at zero. Unconverted records must first undergo the reviewed migration so their family relationship is unambiguous.

Duplicate copies only the selected product into a new one-color family, with a new ID/URL, a `(copy)` name marker and zero stock. It does not duplicate the entire family. Existing custom titles are used as the copy source, while trailing color suffixes are normalized to prevent repetition.

## Related alternatives and API behavior

`productGroupId` is now only a relationship identifier. `baseProductName` and `groupSlug` are optional creation/naming metadata, not shared mutable product information or additional product identifiers. There is no new variants/family collection.

Each independent document stores its own color metadata/gallery. Public and admin serializers fetch active sibling documents in one batched query and derive the response's `colorVariants`: name, color slug, HEX, associated `productId`, associated `productSlug`, and that product's actual ordered gallery. The response never manufactures extra catalog rows. Changing a color/URL/gallery is immediately reflected in related alternatives without rewriting sibling records. `images` and compatibility alias `productImages` remain the selected product's own gallery.

Both product lists return individual active documents, with document-based pagination, counts, search, sorting, category/collection/stock filters and merchandising. The admin table has no expandable grouped rows. Each item has its own image, name, ID, category, price, stock, flags, edit, duplicate and archive actions. For compatibility, the old `grouped=true` admin query is accepted but no longer collapses rows.

Color filtering matches only the product's main color, including legacy records' selected/default-first color. It no longer matches every embedded alternative. MongoDB detail lookup, explicit/fallback slug lookup and stored legacy MOD aliases remain supported. Historical records without actual sibling documents cannot return associated sibling IDs until migration creates those records.

Archiving affects only the selected document. The record, ID, legacy alias, stock count, gallery and historical references are retained; public detail returns 404 and checkout rejects it. Other products remain unchanged. Derived public alternatives exclude archived members automatically. The existing media protection also checks archived records, so their files remain protected. The repository has no persisted cart, order, payment or wishlist collections; preserving records protects external references without guessing which external systems consume them. Archived family/color combinations remain reserved by the unique index rather than being silently overwritten by Add related color.

## Integrity and migration

Multi-document creation/conversion requires Atlas, a replica set or mongos; standalone MongoDB returns an actionable 503 before inserting products. Individual edits/additions/archives are atomic single-document operations. Existing unique indexes protect slugs, family/main-color pairs and idempotent creation keys. Form retries reuse their creation key. A failed batch rolls back, including when a later color collides with an existing slug.

The revised migration recognizes existing `productGroupId` relationships and actual sibling documents. It never blindly regenerates already-existing siblings. Each existing member retains its ID, URL, business fields, individual price, description, stock and galleries. Uniform old shared names are converted to color-specific names; differing/custom names are preserved. Cached descriptors are normalized to the member's own color, and API alternatives are derived thereafter. Already independent records are skipped on rerun. Archived colors are never implicitly revived.

For truly legacy multi-color records, the original ID/URL remains on its current main color. Only missing siblings are created. Existing shared inventory is retained on the original product, and additional siblings start at zero; no shared total is blindly copied. Legacy shared image galleries are reused where no color-specific history exists. Actual color-specific galleries are retained where available. Review the preview before applying.

From the existing project root, use the bundled compatible Node runtime if your system Node is still 22.12.0:

```powershell
$env:Path = "$PWD\.cache\runtime\node-v26.13.1-win-x64;$env:Path"
npm run products:migrate-identifiers
npm run products:migrate-colors -- --dry-run
```

Both commands above are read-only previews. The color CLI disables automatic model collection/index initialization **before importing models**. Its dry-run does not write metadata or records. Conflicting or unknown flags fail rather than accidentally applying a migration.

**Only after explicit approval**, apply the reviewed index change first and the color conversion second:

```powershell
npm run products:migrate-identifiers -- --apply
npm run products:migrate-colors -- --apply
```

The first command replaces only the blocking index and preserves all stored custom IDs. The second converts each family transactionally and is idempotent. An interrupted run may have completed earlier families; rerunning skips those completed records. Re-run the dry-run before applying if the catalog has changed since review. Neither apply command has been run against the existing Atlas database in this task.

Restart the updated backend (`npm run dev`) and admin (`npm run admin:dev`) in separate terminals with the same existing root `.env`. Authentication, secrets, CSRF, roles and persistent-session policy are unchanged. Before live migration approval, the existing database correctly remains at two legacy records; the new independent rows will appear after the conversion is approved and applied. New modern multi-color creation uses the corrected behavior immediately after deployment and required index preparation.

## Verification

Integration tests use disposable local MongoDB replica sets and assert actual collection counts and record contents. They cover 1/3/5/50 colors, unique IDs/names/slugs, initial field copies, independent main galleries, both listings, each ID/URL lookup, main-color filtering, pagination, all editable business fields, unchanged sibling timestamps, dynamically updated alternatives, explicit additions, independent duplication, archival, duplicate submissions, transaction rollback, raw legacy image compatibility, migration CLI read-only behavior, repeat application and preservation of existing independently edited siblings. Existing authentication, media and other backend suites remain in the full run.

Frontend tests complete the multi-color create form with one POST, render three distinct product rows/actions, restrict editing to the selected color, and exercise the explicit new-color dialog without any sibling PATCH. Authentication restoration, outage recovery and other existing UI tests remain.

Final verification: **226/226 backend tests passed** across seven suites; **72/72 frontend tests passed** across two suites. TypeScript, production Vite build, JavaScript syntax and OpenAPI validation passed. No tests were skipped. Actual collection counts and unchanged sibling snapshots are asserted in integration tests; the live Atlas migration was only previewed.

The project-wide `npm run check` still has the previously existing bundled seed/taxonomy mismatch (`MOD-001` references `blouses-and-top` while category data uses `top-and-blouses`). Bundled catalog data was not changed. Syntax and OpenAPI validation run separately.

## Changed files

- `src/models/Product.js`: optional creation naming metadata; existing identifiers/fields preserved.
- `src/services/productGroups.js`: actual creation, independent add/duplicate helpers, suffix handling, one-document archival; shared synchronization removed.
- `src/services/colorProductMigration.js`: read-only planning, safe existing-member recognition, independent conversion and idempotency.
- `src/utils/productColors.js`: batched derivation of current sibling alternatives.
- `src/utils/productQuery.js`: independent listings and main-color filtering.
- `src/utils/adminValidation.js`: support generated color-specific name length.
- `src/controllers/adminCatalogController.js`: independent admin reads/writes, additions, duplication and archival.
- `src/controllers/productController.js`: public detail with current related alternatives.
- `src/routes/adminRoutes.js`: explicit add-color endpoint using existing admin/CSRF/write protection.
- `admin/src/pages/Products.tsx`: individual rows, stock and actions; grouped presentation removed.
- `admin/src/pages/ProductEditor.tsx`: own-product editing, multi-color creation and explicit new-color action.
- `admin/src/components/AddRelatedColor.tsx`: existing-style color/media creation dialog.
- `admin/src/utils/catalog.ts`, `admin/src/types/index.ts`: own-color drafts, actual product URLs and updated metadata types.
- `scripts/migrate-color-products.js`: strict flags and guaranteed read-only model initialization in preview mode.
- `scripts/update-admin-docs.js`, `docs/openapi.yaml`: updated contracts, explicit add-color API and complete response examples.
- `tests/color-variants.test.js`: database-level independent-product regression suite.
- `tests/api.test.js`: main-color-only legacy filtering expectation.
- `tests/persistent-auth.test.js`: creation-helper import/payload updated; authentication assertions preserved.
- `admin/src/test/admin.test.tsx`: independent row/edit/add/create coverage; existing UI/security coverage retained.
- `README.md`, `docs/ADMIN.md`, `docs/COLOR_VARIANTS.md`: current workflow and migration guidance.
- `docs/PERSISTENT_SESSIONS_COLOR_PRODUCTS.md`: mark previous product grouping behavior as historical, preserving its current authentication guidance.
- `docs/INDEPENDENT_COLOR_PRODUCTS.md`: this inspection, operations and verification report.

No authentication implementation, password hashing, environment secret, dependency, lockfile, media file or seed dataset was changed. The existing secure media and authentication mechanisms are reused.

## Example responses

Complete examples follow from the updated OpenAPI specification. IDs and image URLs in these examples are illustrative; actual images must come from the existing media system. The black and cream entries are distinct documents, and PATCH of either product does not synchronize the other.

### GET /api/products

```json
{
  "success": true,
  "data": [
    {
      "_id": "507f1f77bcf86cd799439011",
      "productGroupId": "507f1f77bcf86cd799439011",
      "groupSlug": "wrap-top",
      "name": "Wrap Top - Black",
      "baseProductName": "Wrap Top",
      "subtitle": "Versatile Wrap Blouse",
      "slug": "wrap-top-black",
      "price": 160,
      "currency": "USD",
      "category": "tops",
      "collections": ["new-in"],
      "defaultColor": "black",
      "images": ["/images/wrap-top-black.webp"],
      "description": "An adjustable wrap top.",
      "material": "Linen",
      "careInstructions": "Cold wash",
      "fitting": "Relaxed",
      "sizes": ["S", "M", "L"],
      "productDetails": ["Adjustable side tie"],
      "productDetailsDescription": "Reinforced seams and a breathable weave.",
      "shippingAndReturns": "See the store shipping and returns policy.",
      "isNew": true,
      "isBestSeller": false,
      "productImages": ["/images/wrap-top-black.webp"],
      "colors": ["Black"],
      "stockQuantity": 10,
      "inStock": true,
      "colorCount": 2,
      "colorVariants": [
        {
          "name": "Black",
          "slug": "black",
          "hex": "#000000",
          "productId": "507f1f77bcf86cd799439011",
          "productSlug": "wrap-top-black",
          "images": ["/images/wrap-top-black.webp"]
        },
        {
          "name": "Cream",
          "slug": "cream",
          "hex": "#FFFDD0",
          "productId": "507f1f77bcf86cd799439012",
          "productSlug": "wrap-top-cream",
          "images": ["/images/wrap-top-cream.webp"]
        }
      ]
    },
    {
      "_id": "507f1f77bcf86cd799439012",
      "productGroupId": "507f1f77bcf86cd799439011",
      "groupSlug": "wrap-top",
      "name": "Wrap Top - Cream",
      "baseProductName": "Wrap Top",
      "subtitle": "Versatile Wrap Blouse",
      "slug": "wrap-top-cream",
      "price": 160,
      "currency": "USD",
      "category": "tops",
      "collections": ["new-in"],
      "defaultColor": "cream",
      "images": ["/images/wrap-top-cream.webp"],
      "description": "An adjustable wrap top.",
      "material": "Linen",
      "careInstructions": "Cold wash",
      "fitting": "Relaxed",
      "sizes": ["S", "M", "L"],
      "productDetails": ["Adjustable side tie"],
      "productDetailsDescription": "Reinforced seams and a breathable weave.",
      "shippingAndReturns": "See the store shipping and returns policy.",
      "isNew": true,
      "isBestSeller": false,
      "productImages": ["/images/wrap-top-cream.webp"],
      "colors": ["Cream"],
      "stockQuantity": 0,
      "inStock": false,
      "colorCount": 2,
      "colorVariants": [
        {
          "name": "Black",
          "slug": "black",
          "hex": "#000000",
          "productId": "507f1f77bcf86cd799439011",
          "productSlug": "wrap-top-black",
          "images": ["/images/wrap-top-black.webp"]
        },
        {
          "name": "Cream",
          "slug": "cream",
          "hex": "#FFFDD0",
          "productId": "507f1f77bcf86cd799439012",
          "productSlug": "wrap-top-cream",
          "images": ["/images/wrap-top-cream.webp"]
        }
      ]
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 2,
    "totalPages": 1
  }
}
```

### GET /api/products/{id}

```json
{
  "success": true,
  "data": {
    "_id": "507f1f77bcf86cd799439011",
    "productGroupId": "507f1f77bcf86cd799439011",
    "groupSlug": "wrap-top",
    "name": "Wrap Top - Black",
    "baseProductName": "Wrap Top",
    "subtitle": "Versatile Wrap Blouse",
    "slug": "wrap-top-black",
    "price": 160,
    "currency": "USD",
    "category": "tops",
    "collections": ["new-in"],
    "defaultColor": "black",
    "images": ["/images/wrap-top-black.webp"],
    "description": "An adjustable wrap top.",
    "material": "Linen",
    "careInstructions": "Cold wash",
    "fitting": "Relaxed",
    "sizes": ["S", "M", "L"],
    "productDetails": ["Adjustable side tie"],
    "productDetailsDescription": "Reinforced seams and a breathable weave.",
    "shippingAndReturns": "See the store shipping and returns policy.",
    "isNew": true,
    "isBestSeller": false,
    "productImages": ["/images/wrap-top-black.webp"],
    "colors": ["Black"],
    "stockQuantity": 10,
    "inStock": true,
    "colorCount": 2,
    "colorVariants": [
      {
        "name": "Black",
        "slug": "black",
        "hex": "#000000",
        "productId": "507f1f77bcf86cd799439011",
        "productSlug": "wrap-top-black",
        "images": ["/images/wrap-top-black.webp"]
      },
      {
        "name": "Cream",
        "slug": "cream",
        "hex": "#FFFDD0",
        "productId": "507f1f77bcf86cd799439012",
        "productSlug": "wrap-top-cream",
        "images": ["/images/wrap-top-cream.webp"]
      }
    ]
  }
}
```
