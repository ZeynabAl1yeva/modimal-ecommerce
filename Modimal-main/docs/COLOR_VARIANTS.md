# Product colors and independent galleries

Each modern color-form submission creates one real Product document per color. Names use `{baseProductName} - {colorName}`, with separate MongoDB IDs, unique URLs, main colors and galleries. The admin and public lists return individual documents. The [current implementation and migration report](INDEPENDENT_COLOR_PRODUCTS.md) includes the actual Atlas inspection, approved-execution instructions, complete examples and verification.

## Creation versus editing

Create once, add 1–50 colors and their image galleries, then save once. Each color supports a name (up to 60 characters), a lowercase hyphenated slug, six-digit HEX, 1–20 unique existing local image URLs, and an optional unique product URL slug. Names and slugs must be unique within the initial family. Choose the starting main color; top-level stock belongs only to that product, and other products begin at zero.

Edit opens only the selected Product document. Its name, price, category, collections, sizes, descriptions, merchandising, stock and other fields are independently editable. The form shows only its own color/gallery, and changes never write to sibling products. Use the explicit **Add related color** dialog to copy the current product's information once into one new sibling. New stock starts at zero. Duplicate copies only the selected product into a separate one-color family.

## API contract

- `POST /api/admin/products`: existing modern multi-color creation payload, one Product per color, transactionally.
- `PATCH /api/admin/products/:id`: update only that product. A related product accepts one own color descriptor; it does not regenerate or synchronize the family.
- `POST /api/admin/products/:id/colors`: create one explicit related product using `name`, `slug`, `hex`, `images`, optional `productSlug` and optional UUID `creationKey`.
- `DELETE /api/admin/products/:id`: archive only that document, preserving references and images.
- `GET /api/products` and admin lists: individual active Product documents, with independent pagination/search/filters.
- `GET /api/products/:id`: MongoDB ID lookup; existing slug and MOD alias compatibility remains.

Every grouped/converted product response derives related `colorVariants` from current active sibling documents. Each alternative contains:

```json
{
  "name": "Copper",
  "slug": "copper",
  "hex": "#B87333",
  "productId": "507f1f77bcf86cd799439012",
  "productSlug": "zulu-wrap-dress-copper",
  "images": ["/images/zulu-copper.webp"]
}
```

`productGroupId` is only an association. It does not force price, category or any other data to stay synchronized. `images` and `productImages` always expose the selected product's own gallery. Related alternatives reflect gallery/color/URL changes without updates to sibling records. Color filters match only the product's main color, not every alternative.

## Admin galleries and media

The current secure upload/media picker, image preview, ordering arrows, primary-image star and remove-image controls are reused. Removing an image reference does not delete the file. Archived product records continue protecting their images. No sizes/SKUs, separate ProductVariants collection, or new image-hosting system was introduced.

## Legacy records and migration

Old embedded multi-color records remain readable and keep all unconverted gallery information on ordinary edits. No startup/read/edit operation silently expands them. Review `npm run products:migrate-colors -- --dry-run`; do not apply without explicit approval. Existing IDs and URLs stay on their main colors; missing siblings are created with zero stock. Already-created siblings are recognized and independently edited fields are preserved. The current Atlas preview and old `id_1` index preparation are documented in the [migration report](INDEPENDENT_COLOR_PRODUCTS.md).

## Storefront selection

```javascript
function chooseColor(product, colorSlug) {
  const color = product.colorVariants.find((v) => v.slug === colorSlug);
  if (!color) throw new Error("Unknown color");
  renderGallery(color.images); // Immediate switch; no catalog-wide search.
  if (color.productId) navigateToProduct(color.productId);
}
```

Historical unconverted alternatives have no associated product ID until real sibling documents exist. No virtual products or fabricated IDs are returned.
