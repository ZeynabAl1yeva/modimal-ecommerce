# Related Products cards and Material retirement

## Implemented behavior

The Edit Product page now has a compact **Related Products** section with the description **Explore other colors of this product.** and the existing **Add related color** action aligned in the header. Cards show the sibling document's actual full name, its own primary image at 56 × 72 pixels, main color name, actual HEX swatch and a subtle chevron. Cards use the existing palette, panels, buttons and typography, with scoped hover/focus styles and responsive single-column behavior on smaller screens. Empty families show a compact message while retaining the add action. Historical records without a family keep the existing disabled-add/migration notice; no family conversion is performed.

Each entire card is a React Router link to the existing `/products/:id` editor using the sibling's MongoDB ID. The current product is excluded using its actual `_id`, including when the current route uses a legacy MOD alias. Clicking a card with unsaved edits opens a discard confirmation. Cancel retains the draft and does not fetch/navigate to the sibling. Confirm loads that sibling's own name, gallery, category, collections, price, stock and detail fields. Clean navigation uses the normal router immediately. Opening a new tab leaves the current draft intact. The browser unload warning remains in place.

The same discard protection applies before opening Add related color from a dirty form. Its existing creation dialog and secure media controls are preserved. No new product-details page/modal was introduced: only the required unsaved-change confirmation and the existing add-color dialog are used. The independent-editing notice is now subtle footer text: **Changes apply only to the current product. Related products keep their own data.**

Background data refetches no longer reset a dirty form; a genuinely different selected product still resets the complete editor. This prevents a sibling/metadata refresh from silently discarding the draft before a navigation decision.

## API and query changes

The existing batched `productGroupId` sibling query already selected the real product `name`. Its response descriptors now expose that value as read-only `colorVariants[].productName`, alongside existing `productId`, `productSlug`, color `name`/`slug`/`hex` and `images`. This is actual stored product data, not a name composed from the current product. No per-card lookup endpoint or N+1 requests were added. Regression tests assert two Product `find` calls for a listing: one page query and one batched sibling query.

Display-only productName metadata is stripped from editor drafts and ignored when an existing descriptor round-trips through the write API. It cannot rename a product. Related names, colors and galleries are still derived from independent sibling documents. No category, price, collection, description, inventory or other business-field synchronization was introduced.

The repository had no standalone thumbnail fallback component. `ProductThumbnail` reuses the existing image editor's ImagePlus empty-image icon treatment in a reusable 56 × 72 fallback for both missing URLs and failed image loads. It does not substitute the current product's photo.

## Material retirement

Material is removed from both admin forms, their state/defaults/validation and submitted payloads. Care instructions, Fitting, Shipping & returns, the optional multiline **Product Details** (`productDetailsDescription`) and **Detail entries** (`productDetails`) remain separate and fully functional. No text is automatically moved or merged.

The Mongoose `material` property remains an optional legacy read field so old stored information is preserved and still returned by existing public/admin APIs when present. It is deprecated/read-only in OpenAPI and optional in response types. It is absent from request schemas and form drafts. Legacy requests that still send material are accepted at the API boundary but the value is discarded; they cannot create, overwrite, clear or delete stored material through the admin product APIs.

New normal products, generated color products, explicit color additions and duplicates omit material. The common color-record builder explicitly excludes it, including when copying a historical source. The optional seed importer also ignores retired material on new imports and on update comparison/write; existing target values are left untouched. Historical seed JSON files are preserved as reference data. No seed command was run against the existing database.

Existing product documents are not replaced: ordinary updates use `$set` of current writable fields, so omission of Material does not delete old values. No `$unset`, automatic data migration or Product Details backfill is performed by the application.

## Read-only live audit and optional cleanup plan

The configured Atlas database was inspected read-only. It currently has **six products**, all with stored Material. Four have material information not already represented by their Product Details text; two contain an identical repeat. This classification combines normalized text comparison with review of the stored content; stored certification/provenance claims were not independently verified.

| Product / MongoDB ID                                         | Stored information requiring preservation or review                                                                                                                   |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wrap top — `6af7598b9065e3e9a5aebf9c`                        | Material mentions fabric feel/stretch, Italian production, certification and renewable-energy details absent from the existing wrap-design Product Details paragraph. |
| Zulu Wrap Dress — `6af8ba485ef68c9fd42dc882`                 | Flax origin, certification, partner-mill finishing and craftsmanship text is not covered by the existing design/composition details.                                  |
| Bruno Palazzo Linen Set - Wine — `6b0dfd5156e82339591f2d13`  | The same provenance/certification/finishing information is absent from its existing fit, pocket and linen-weight details.                                             |
| Bruno Palazzo Linen Set - Black — `6b0dfd5156e82339591f2d14` | Its own stored provenance/certification/finishing information is likewise absent from its Product Details.                                                            |
| Collo Alto Top - Najeon Print — `6b0ef18558b5dceeee9fc5a7`   | Material already exactly repeats Product Details after normalization. Both stored fields are still preserved.                                                         |
| Collo Alto Top - Minhwa Print — `6b0ef18558b5dceeee9fc5a8`   | Material likewise repeats Product Details. Both stored fields are still preserved.                                                                                    |

**No database migration is needed to deploy the new UI and write behavior.** Keeping the legacy read field avoids information loss and temporary API-consumer breakage. None of the six values was changed, removed or copied into Product Details by this task. No prior product/index conversion migration was implicitly approved or executed either.

If physically removing stored material is desired later, use this separate, explicitly approved process:

1. Export a review/backup snapshot containing each `_id`, `material`, `productDetailsDescription`, `productDetails` and `updatedAt`, without changing records.
2. Prepare a per-product proposal. For the four unique cases, manually select only genuinely missing information to include in Product Details; retain the current text, paragraph formatting and 5000-character limit. Do not copy repeated paragraphs or alter Detail entries. For the two duplicate cases, propose no Product Details change.
3. Review the actual proposed before/after text and confirm that legacy storefront/API consumers have stopped requiring material. Approve each intended update/cleanup explicitly.
4. Apply only approved changes atomically, guarded by the original `_id`, timestamp and original field values so concurrent edits cause a conflict rather than an overwrite. Removing stored material is a separately approved operation, not a consequence of omitting it from a form.
5. Verify public/admin responses, retained details, unchanged sibling records and backups before considering final removal of the compatibility schema/response field.

This is a plan only; no destructive cleanup script or live migration was executed.

## Modified files

- `admin/src/components/RelatedProducts.tsx` — new compact cards, empty state and unsaved-navigation confirmation.
- `admin/src/components/ProductThumbnail.tsx` — reusable missing/broken-image fallback.
- `admin/src/pages/ProductEditor.tsx` — integrate the section, protect dirty drafts, retire Material control.
- `admin/src/styles.css` — scoped card, thumbnail, responsive, hover and focus styling.
- `admin/src/utils/catalog.ts`, `admin/src/types/index.ts` — form field removal, optional legacy response typing and read-only product-name metadata.
- `src/utils/productColors.js` — full related product names from the existing batched query; discard display metadata on write normalization.
- `src/models/Product.js` — optional legacy Material field.
- `src/utils/adminValidation.js`, `src/controllers/adminCatalogController.js` — no writable/required Material and ignored legacy input.
- `src/services/productGroups.js` — exclude Material from new copied/generated products; independent architecture unchanged.
- `scripts/seed.js` — ignore retired seed input without overwriting/deleting existing values.
- `scripts/update-admin-docs.js`, `docs/openapi.yaml` — read-only legacy Material, full related product-name metadata and updated examples.
- `tests/api.test.js`, `tests/admin.test.js`, `tests/color-variants.test.js` — Material retirement/preservation, seed compatibility, display metadata and batching regressions.
- `admin/src/test/admin.test.tsx` — card data, image fallbacks, navigation, full form reloading, unsaved edits, empty state and Material-free forms/payloads.
- `README.md`, `docs/ADMIN.md`, `docs/INDEPENDENT_COLOR_PRODUCTS.md`, `docs/RELATED_PRODUCTS_MATERIAL.md` — current guidance, audit and safe cleanup plan.

Authentication, product-group relationships, independent update semantics, credentials, seed JSON, existing records and uploaded images were not modified. No dependencies were added.

## Verification

The automated backend suites use disposable local MongoDB instances. They cover Material-free creation, color generation, duplication and explicit additions; ignored legacy writes; preserved stored values and both detail fields; read compatibility; seed idempotency/preservation; actual related names/galleries/HEX; batched queries; and existing independent-editing/security/media functionality. Frontend tests cover actual sibling thumbnails, full names/swatches/IDs, alias-safe self-exclusion, missing/broken images, empty families, selected-document reloading and both cancel/confirm navigation outcomes.

Verification passed: **231 backend tests** across seven suites, **80 frontend tests** across two suites, TypeScript checking, production Vite build, JavaScript syntax and OpenAPI validation. No tests were skipped. The existing project-wide seed/taxonomy check mismatch is unrelated and its data remains unchanged; syntax and OpenAPI were validated separately.
