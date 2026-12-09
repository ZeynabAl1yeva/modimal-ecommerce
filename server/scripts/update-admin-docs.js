import fs from "node:fs";
import YAML from "yaml";
import { extendBundleSpec } from "./bundle-openapi.js";
import { extendProductFilteringSpec } from "./product-filter-openapi.js";
import { extendVideoSpec } from "./video-openapi.js";
const file = "docs/openapi.yaml",
  spec = YAML.parse(fs.readFileSync(file, "utf8"));
const ref = (n) => ({ $ref: "#/components/schemas/" + n }),
  str = { type: "string" },
  array = (items) => ({ type: "array", items });
const envelope = (data) => ({
  type: "object",
  properties: { success: { type: "boolean", example: true }, data },
});
const schemas = spec.components.schemas;
schemas.Day = {
  type: "object",
  required: ["name", "slug"],
  additionalProperties: false,
  properties: { name: str, slug: str, image: str, headerImage: str },
};
schemas.Collection.properties.headerImage = str;
schemas.Collection.properties.items = array(ref("Day"));
schemas.Color = {
  type: "object",
  required: ["name", "hex"],
  additionalProperties: false,
  properties: {
    name: str,
    hex: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" },
  },
};
schemas.Product.properties.colorOptions = array(ref("Color"));
schemas.Product.properties.modiweekDays = {
  type: "array",
  items: str,
  example: ["sunday"],
};
schemas.Product.properties.productDetailsDescription = {
  type: "string",
  maxLength: 5000,
  description:
    "Optional multiline product-specific text for the storefront Product Detail accordion. Independent of the existing productDetails array; omit to preserve it on PATCH, or send an empty string to clear it.",
  example:
    "Soft, breathable linen with a relaxed silhouette.\nFinished with a side tie and reinforced seams.",
};
schemas.Product.properties.subtitle = {
  type: "string",
  maxLength: 200,
  description:
    "Optional short product subtitle, independent of description and productDetailsDescription. Included in public/admin product lists and details when stored. Omit on PATCH to preserve the value, or send an empty string to clear it.",
  example: "Versatile Wrap Blouse",
};
schemas.ColorVariant = {
  type: "object",
  additionalProperties: false,
  required: ["name", "slug", "hex", "images"],
  properties: {
    name: {
      type: "string",
      minLength: 1,
      maxLength: 60,
      example: "Dusty Blue",
    },
    slug: {
      type: "string",
      maxLength: 120,
      pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$",
      description: "Unique within this product",
      example: "dusty-blue",
    },
    hex: { type: "string", pattern: "^#[0-9a-fA-F]{6}$", example: "#557799" },
    images: {
      type: "array",
      minItems: 1,
      maxItems: 20,
      uniqueItems: true,
      items: {
        type: "string",
        pattern: "^/images/[a-z0-9-]+\\.(svg|png|jpg|jpeg|webp)$",
      },
      description:
        "Existing local backend image URLs in display order. First image is primary for this color.",
    },
  },
};
schemas.Product.properties.colorVariants = {
  type: "array",
  minItems: 1,
  maxItems: 50,
  items: ref("ColorVariant"),
  description:
    "All color galleries in one response. Legacy shared galleries are adapted at read time without a database migration.",
};
schemas.Product.properties.defaultColor = {
  type: "string",
  description:
    "Must match a colorVariants slug; defaults to the first variant on create if omitted.",
  example: "dusty-blue",
};
schemas.Product.properties.images.description =
  "Backward-compatible default color gallery. images[0] is the product card image.";
schemas.Product.properties.productImages = {
  ...structuredClone(schemas.Product.properties.images),
  description:
    "Compatibility alias of images: the default color gallery. Legacy writes may use this instead of images.",
};

schemas.Product.properties._id = {
  type: "string",
  pattern: "^[a-fA-F0-9]{24}$",
  readOnly: true,
  description:
    "Primary product identifier. Generated automatically; never changed by product updates.",
  example: "507f1f77bcf86cd799439011",
};
schemas.Product.properties.id = {
  type: "string",
  deprecated: true,
  description:
    "Optional preserved legacy MOD identifier. Not generated for new products.",
  example: "MOD-001",
};
schemas.Product.required = [
  ...new Set([
    ...(schemas.Product.required || []).filter((k) => k !== "id"),
    "_id",
  ]),
];
const pricingProperties = {
  discountEnabled: {
    type: "boolean",
    default: false,
    description: "Enable this independent product's percentage discount.",
  },
  discountPercentage: {
    type: "number",
    minimum: 0,
    maximum: 100,
    default: 0,
    description:
      "Finite percentage. Must be greater than zero when enabled; 100% is supported by the simulated checkout. Disabled configuration never changes finalPrice.",
  },
  discountedPrice: {
    type: "number",
    nullable: true,
    readOnly: true,
    description:
      "Backend-calculated final unit price when discountEnabled is true; null when inactive. Rounded half-up to cents.",
  },
  finalPrice: {
    type: "number",
    readOnly: true,
    minimum: 0,
    description:
      "Actual current selling price. Use this for product/cart display. Checkout recalculates it from current MongoDB data.",
  },
  discountAmount: {
    type: "number",
    readOnly: true,
    minimum: 0,
    description:
      "Customer savings: original price in cents minus rounded final unit price in cents.",
  },
};
Object.assign(schemas.Product.properties, pricingProperties);
schemas.Product.properties.price.description =
  "Original undiscounted USD price; the only writable original-price field. Non-negative, maximum 100000, at most two decimal places. finalPrice is the actual selling price.";
schemas.Product.required = [
  ...new Set([
    ...(schemas.Product.required || []),
    ...Object.keys(pricingProperties),
  ]),
];
const writable = structuredClone(schemas.Product);
for (const key of ["discountedPrice", "finalPrice", "discountAmount"])
  delete writable.properties[key];
delete writable.properties.createdAt;
delete writable.properties.updatedAt;
delete writable.properties.colorOptions;
delete writable.properties._id;
delete writable.properties.material;
writable.additionalProperties = false;
writable.required = [
  "name",
  "description",
  "price",
  "category",
  "collections",
  "images",
  "colors",
  "sizes",
  "stockQuantity",
  "careInstructions",
  "fitting",
  "productDetails",
  "shippingAndReturns",
];
writable.required = writable.required.filter(
  (k) => !["images", "colors"].includes(k),
);
writable.anyOf = [
  { required: ["colorVariants"] },
  { required: ["images", "colors"] },
  { required: ["productImages", "colors"] },
];
writable.properties.id = {
  type: "string",
  pattern: "^MOD-\\d{3,}$",
  deprecated: true,
  description:
    "Optional legacy import alias only; not generated. Existing stored values are retained and immutable.",
};
writable.properties.colors = array({ oneOf: [str, ref("Color")] });
writable.properties.slug = {
  type: "string",
  description: "Generated from name if omitted on create",
};
schemas.ProductWrite = writable;
schemas.AdminUser = {
  type: "object",
  properties: {
    id: str,
    name: str,
    email: { type: "string", format: "email" },
    role: { type: "string", enum: ["admin"] },
  },
};
schemas.ManagedUser = {
  type: "object",
  properties: {
    _id: str,
    name: str,
    email: { type: "string", format: "email" },
    role: { type: "string", enum: ["admin", "customer"] },
    createdAt: { type: "string", format: "date-time" },
  },
};
schemas.AdminSession = {
  type: "object",
  properties: {
    user: ref("AdminUser"),
    csrfToken: {
      type: "string",
      description: "Keep in memory; send as X-CSRF-Token for writes",
    },
    expiresAt: {
      type: "integer",
      description:
        "Unix milliseconds; current persisted idle expiry, bounded by the absolute session lifetime",
    },
  },
};
schemas.Media = {
  type: "object",
  properties: {
    id: str,
    filename: str,
    url: str,
    size: { type: "integer" },
    width: { type: "integer" },
    height: { type: "integer" },
    createdAt: { type: "string", format: "date-time" },
    referenced: { type: "boolean" },
  },
};
schemas.DashboardStats = {
  type: "object",
  properties: Object.fromEntries(
    [
      "totalProducts",
      "totalCategories",
      "totalCollections",
      "totalUsers",
      "inStockProducts",
      "outOfStockProducts",
      "lowStockProducts",
      "newProducts",
      "bestSellerProducts",
      "lowStockThreshold",
    ].map((k) => [k, { type: "integer" }]),
  ),
};
schemas.DashboardStats.properties.inventory = array({
  type: "object",
  properties: { name: str, count: { type: "integer" } },
});
schemas.DashboardStats.properties.categoryDistribution =
  schemas.DashboardStats.properties.inventory;
spec.components.securitySchemes.adminCookie = {
  type: "apiKey",
  in: "cookie",
  name: "modimal_admin",
  description:
    "HttpOnly JWT cookie set by admin login. Customer Bearer tokens are not accepted.",
};
const errors = Object.fromEntries(
  Object.entries({
    400: "Invalid fields, references or uploads",
    401: "Invalid credentials or expired session",
    403: "Admin role, origin, request header or CSRF failure",
    404: "Resource not found",
    409: "Duplicate ID/slug, assigned taxonomy/day slug, or referenced image",
    413: "Request too large",
    429: "Rate limit exceeded",
    500: "Internal error",
  }).map(([code, description]) => [
    code,
    { description, content: { "application/json": { schema: ref("Error") } } },
  ]),
);
const pageParams = [
  { in: "query", name: "search", schema: { type: "string", maxLength: 200 } },
  {
    in: "query",
    name: "page",
    schema: { type: "integer", default: 1, minimum: 1 },
  },
  {
    in: "query",
    name: "limit",
    schema: { type: "integer", default: 20, minimum: 1, maximum: 100 },
  },
];
const id = { in: "path", name: "id", required: true, schema: str };
const csrf = {
  in: "header",
  name: "X-CSRF-Token",
  required: true,
  schema: str,
  description: "Copy data.csrfToken from admin login or GET /api/admin/auth/me",
};
const json = (schema) => ({
  required: true,
  content: { "application/json": { schema } },
});
function op(
  summary,
  data,
  {
    write = false,
    status = 200,
    params = [],
    body,
    anonymous = false,
    example,
    paginated = false,
  } = {},
) {
  const schema = envelope(data);
  if (paginated) schema.properties.pagination = ref("Pagination");
  return {
    tags: ["Administration"],
    summary,
    security: anonymous ? [] : [{ adminCookie: [] }],
    parameters: [...params, ...(write && !anonymous ? [csrf] : [])],
    ...(body ? { requestBody: body } : {}),
    responses: {
      [status]: {
        description: "Success",
        content: {
          "application/json": { schema, ...(example ? { example } : {}) },
        },
      },
      ...errors,
    },
  };
}
const message = { type: "object", properties: { message: str } };
const list = (summary, schema, params = pageParams) =>
  op(summary, array(schema), { params, paginated: true });
spec.paths["/api/admin/auth/login"] = {
  post: op(
    "Admin login: 20 attempts per IP per 15 min; persistent HttpOnly SameSite=Strict cookie (Secure in production)",
    ref("AdminSession"),
    {
      anonymous: true,
      params: [
        {
          in: "header",
          name: "X-Admin-Request",
          required: true,
          schema: { type: "string", enum: ["modimal-dashboard"] },
        },
      ],
      body: json({
        type: "object",
        required: ["email", "password"],
        additionalProperties: false,
        properties: {
          email: { type: "string", format: "email" },
          password: str,
        },
      }),
      example: {
        success: true,
        data: {
          user: {
            id: "example",
            name: "Catalog Manager",
            email: "admin@example.com",
            role: "admin",
          },
          csrfToken: "64-hex-character-random-token",
          expiresAt: 1794587400000,
        },
      },
    },
  ),
};
spec.paths["/api/admin/auth/me"] = {
  get: op("Current admin profile, expiry and CSRF token", ref("AdminSession")),
};
spec.paths["/api/admin/auth/logout"] = {
  post: op(
    "Clear cookie and revoke ALL admin sessions for this user",
    message,
    { write: true },
  ),
};
spec.paths["/api/admin/dashboard/stats"] = {
  get: op(
    "Live MongoDB catalog statistics; low stock means quantity 1 through 5",
    ref("DashboardStats"),
  ),
};
for (const path of [
  "/api/products",
  "/api/categories/{category}",
  "/api/collections/{collection}",
]) {
  const params = spec.paths[path].get.parameters;
  if (!params.some((p) => p.name === "day"))
    params.push({
      in: "query",
      name: "day",
      description:
        "Case insensitive Modiweek day slug; combine with collection=modiweek",
      schema: str,
    });
}
spec.paths["/api/admin/products"] = {
  get: list(
    "Search/filter/sort/paginate products; same query parameters as public API",
    ref("Product"),
    spec.paths["/api/products"].get.parameters,
  ),
  post: op(
    "Create product; verify all relationships and images; synchronize Best seller membership",
    ref("Product"),
    { write: true, status: 201, body: json(ref("ProductWrite")) },
  ),
};
const patchProduct = structuredClone(writable);
delete patchProduct.required;
delete patchProduct.anyOf;
spec.paths["/api/admin/products/{id}"] = {
  get: op(
    "Get product by primary MongoDB _id (legacy aliases remain supported)",
    ref("Product"),
    {
      params: [id],
    },
  ),
  patch: op(
    "Update product by _id; MongoDB identity and existing legacy alias are immutable; stock zero forces unavailable; changes visible immediately",
    ref("Product"),
    { write: true, params: [id], body: json(patchProduct) },
  ),
  delete: op("Delete product; retain images for separate cleanup", message, {
    write: true,
    params: [id],
  }),
};
spec.paths["/api/admin/products/{id}/duplicate"] = {
  post: op(
    "Duplicate product with new MongoDB _id and slug; no custom ID generated; share image references",
    ref("Product"),
    { write: true, status: 201, params: [id] },
  ),
};
for (const [kind, schemaName] of [
  ["categories", "Category"],
  ["collections", "Collection"],
]) {
  const create = structuredClone(schemas[schemaName]);
  create.additionalProperties = false;
  create.required = ["name", "description"];
  create.properties.slug = {
    type: "string",
    description: "Generated if omitted on create; cannot change while assigned",
  };
  const patch = structuredClone(create);
  delete patch.required;
  const result = structuredClone(schemas[schemaName]);
  result.properties.productsCount = { type: "integer" };
  spec.paths["/api/admin/" + kind] = {
    get: list("List " + kind + " with product counts", result),
    post: op(
      "Create " + kind + " with unique slug and existing local images",
      ref(schemaName),
      { write: true, status: 201, body: json(create) },
    ),
  };
  spec.paths["/api/admin/" + kind + "/{id}"] = {
    patch: op(
      "Update by MongoDB _id; assigned slugs and assigned Modiweek days are protected",
      ref(schemaName),
      { write: true, params: [id], body: json(patch) },
    ),
    delete: op("Delete only if no products reference this record", message, {
      write: true,
      params: [id],
    }),
  };
}
spec.paths["/api/admin/users"] = {
  get: list(
    "Search read-only safe users; no promotion or deletion API",
    ref("ManagedUser"),
  ),
};
const uploadBody = {
  required: true,
  content: {
    "multipart/form-data": {
      schema: {
        type: "object",
        required: ["images"],
        properties: {
          hint: { type: "string", maxLength: 120, example: "header-sunday" },
          images: {
            type: "array",
            minItems: 1,
            maxItems: 8,
            items: { type: "string", format: "binary" },
          },
        },
      },
    },
  },
};
spec.paths["/api/admin/uploads"] = {
  get: list(
    "List managed uploads; metadata and reference status; excludes legacy assets",
    ref("Media"),
  ),
  post: op(
    "Upload up to 8 PNG/JPEG/WebP files; 5 MB each; 25 MP max; decoded and re-encoded; SVG rejected",
    array(ref("Media")),
    {
      write: true,
      status: 201,
      body: uploadBody,
      example: {
        success: true,
        data: [
          {
            id: "upload-header-sunday-550e8400-e29b-41d4-a716-446655440000.webp",
            filename:
              "upload-header-sunday-550e8400-e29b-41d4-a716-446655440000.webp",
            url: "/images/upload-header-sunday-550e8400-e29b-41d4-a716-446655440000.webp",
            size: 48201,
          },
        ],
      },
    },
  ),
};
spec.paths["/api/admin/uploads/{id}"] = {
  delete: op(
    "Delete only managed, unreferenced uploads; reject path traversal and legacy files",
    message,
    { write: true, params: [id] },
  ),
};
spec.info.version = "2.0.0";
const note =
  " Administration: CLI-created admins, 30-minute HttpOnly JWT cookies, CSRF headers, role checks and catalog CRUD. Trusted admin origins are configurable through ADMIN_ORIGIN. Explicit isBestSeller edits synchronize Best Seller membership; otherwise edited membership controls the flag. Public colors remain string arrays and colorOptions adds hex swatches. Assigned taxonomy and Modiweek day slugs cannot be renamed/removed. Run one API instance: catalog writes are serialized in process. Exactly four database collections remain.";
if (!spec.info.description.includes("Administration: CLI-created"))
  spec.info.description += note;
schemas.Error.properties.code = {
  type: "string",
  example: "DB_UNAVAILABLE",
  description:
    "Stable error classification; unexpected errors retain INTERNAL_ERROR and HTTP 500.",
};
schemas.Error.properties.requestId = {
  type: "string",
  format: "uuid",
  description:
    "Also returned in the X-Request-ID header. Use it to locate safe server logs.",
};
const unavailableResponse = {
  description:
    "Database unavailable: HTTP 503, Retry-After: 3. Authentication and data access have not been bypassed.",
  headers: {
    "Retry-After": { schema: { type: "integer", example: 3 } },
    "X-Request-ID": { schema: { type: "string", format: "uuid" } },
  },
  content: {
    "application/json": {
      schema: ref("Error"),
      example: {
        success: false,
        message:
          "The database is temporarily unavailable. Please try again shortly.",
        code: "DB_UNAVAILABLE",
        requestId: "550e8400-e29b-41d4-a716-446655440000",
      },
    },
  },
};
for (const [path, methods] of Object.entries(spec.paths)) {
  if (path === "/api/health") continue;
  for (const operation of Object.values(methods))
    if (operation?.responses) operation.responses[503] = unavailableResponse;
}
spec.paths["/api/ready"] = {
  get: {
    summary:
      "Database readiness: verified authenticated MongoDB ping; safe to retry explicitly",
    responses: {
      200: {
        description: "Database ready",
        content: {
          "application/json": {
            schema: envelope({
              type: "object",
              properties: {
                status: { type: "string", enum: ["ready"] },
                database: { type: "string", enum: ["connected"] },
              },
            }),
          },
        },
      },
      503: unavailableResponse,
    },
  },
};
spec.info.description += spec.info.description.includes("Color galleries:")
  ? ""
  : " Color galleries: colorVariants are embedded with unique names/slugs and 1–20 local images each, up to 50 colors. defaultColor selects the card/default gallery; images and productImages expose it for compatibility. Legacy shared galleries are adapted without changing records. Explicit variant writes are canonical. Legacy image-only edits update the default gallery. Inventory stays product-level.";
const identifierDescription =
  "MongoDB _id is primary. Existing MOD aliases remain compatible. Public reads also accept an SEO slug; a 24-hex value always means _id, so use /api/products/slug/{slug} for an ambiguous slug.";
spec.paths["/api/products/{id}"].get.summary =
  "Get product by MongoDB _id, preserved legacy alias, or SEO slug";
spec.paths["/api/products/{id}"].get.parameters = [
  {
    in: "path",
    name: "id",
    required: true,
    schema: { type: "string" },
    example: "507f1f77bcf86cd799439011",
    description: identifierDescription,
  },
];
const seoGet = structuredClone(spec.paths["/api/products/{id}"].get);
seoGet.summary = "Get product by explicit SEO slug";
seoGet.parameters = [
  {
    in: "path",
    name: "slug",
    required: true,
    schema: {
      type: "string",
      maxLength: 120,
      pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$",
    },
    example: "linen-wrap-top",
  },
];
spec.paths["/api/products/slug/{slug}"] = { get: seoGet };
for (const [path, methods] of Object.entries(spec.paths))
  if (path.startsWith("/api/admin/products/"))
    for (const op of Object.values(methods))
      if (op?.parameters)
        op.parameters = op.parameters.map((p) =>
          p.in === "path" && p.name === "id"
            ? {
                ...p,
                description: identifierDescription,
                example: "507f1f77bcf86cd799439011",
              }
            : p,
        );
const paymentJson =
  spec.paths["/api/payment/checkout"].post.requestBody.content[
    "application/json"
  ];
paymentJson.schema.properties.items.items.properties ??= {};
paymentJson.schema.properties.items.items.properties.productId = {
  type: "string",
  description:
    "Use product._id. Existing MOD aliases accepted; aliases for one product are aggregated before stock validation.",
};
if (paymentJson.example?.items?.[0])
  paymentJson.example.items[0].productId = "507f1f77bcf86cd799439011";
if (!spec.info.description.includes("Primary product identity:"))
  spec.info.description +=
    " Primary product identity: MongoDB _id is canonical; slug supports SEO URLs. Existing MOD aliases remain as deprecated compatibility data and are never removed automatically. New products and duplicates do not generate custom IDs. Legacy non-sparse unique id indexes require the documented opt-in index-only migration before multiple products can omit id.";
Object.assign(schemas.Product.properties, {
  productGroupId: {
    type: "string",
    readOnly: true,
    description:
      "Shared logical product group ObjectId. Each color retains its own _id and stock.",
  },
  groupSlug: {
    type: "string",
    readOnly: true,
    description:
      "Creation-time URL prefix for related colors; does not synchronize product URLs or other data.",
  },
  colorCount: { type: "integer", readOnly: true },
  baseProductName: {
    type: "string",
    readOnly: true,
    description:
      "Creation naming metadata; each product name remains independently editable.",
  },
});
schemas.Product.properties.name.maxLength = 223;
writable.properties.name.maxLength = 223;
schemas.Product.properties.colorVariants.description =
  "Related active color alternatives derived from sibling Product documents. Each descriptor includes that product's current URL, main color and gallery. Historical unconverted records retain their embedded gallery data until the explicit migration.";
const colorsResponse = schemas.ColorVariant;
Object.assign(
  schemas.ColorVariant.properties,
  Object.fromEntries(
    Object.entries({
      price: {
        type: "number",
        description: "This associated product's original price.",
      },
      currency: { type: "string", enum: ["USD"] },
      ...pricingProperties,
    }).map(([key, value]) => [key, { ...value, readOnly: true }]),
  ),
);
schemas.Product.required = (schemas.Product.required || []).filter(
  (key) => key !== "material",
);
schemas.Product.properties.material = {
  type: "string",
  deprecated: true,
  readOnly: true,
  description:
    "Optional preserved legacy value. New products, copies and color additions omit it. Admin writes ignore this retired field and never remove or overwrite existing stored values.",
};
schemas.ColorVariant.properties.productName = {
  type: "string",
  maxLength: 223,
  readOnly: true,
  description:
    "Actual associated Product document's full name, fetched in the existing batched sibling query. Display metadata; never used to rename a product.",
};
if (colorsResponse.properties)
  Object.assign(colorsResponse.properties, {
    productId: {
      type: "string",
      description:
        "Associated color product MongoDB _id; absent on unmigrated legacy products.",
    },
    productSlug: {
      type: "string",
      description: "Associated color product slug; editable on grouped colors.",
    },
  });
const writeColors = schemas.ColorVariant;
if (writeColors.properties)
  Object.assign(writeColors.properties, {
    productId: {
      type: "string",
      pattern: "^[a-f0-9]{24}$",
      description:
        "On PATCH, may identify only the product being edited. Creation cannot reuse an existing ID.",
    },
    productSlug: {
      type: "string",
      maxLength: 120,
      description:
        "Optional unique product URL slug for this color. Generated from base slug and color when omitted on creation.",
    },
  });
for (const key of [
  "productGroupId",
  "groupSlug",
  "colorCount",
  "archivedAt",
  "creationFingerprint",
  "baseProductName",
  "confirmRemovedColors",
])
  delete writable.properties[key];
writable.properties.creationKey = {
  type: "string",
  format: "uuid",
  description:
    "Create-only idempotency key; reuse for retries of the same payload.",
};
const sample = {
  _id: "507f1f77bcf86cd799439011",
  productGroupId: "507f1f77bcf86cd799439011",
  groupSlug: "wrap-top",
  name: "Wrap Top - Black",
  baseProductName: "Wrap Top",
  subtitle: "Versatile Wrap Blouse",
  slug: "wrap-top-black",
  price: 160,
  currency: "USD",
  category: "tops",
  collections: ["new-in"],
  defaultColor: "black",
  images: ["/images/wrap-top-black.webp"],
  description: "An adjustable wrap top.",
  careInstructions: "Cold wash",
  fitting: "Relaxed",
  sizes: ["S", "M", "L"],
  productDetails: ["Adjustable side tie"],
  productDetailsDescription: "Reinforced seams and a breathable weave.",
  shippingAndReturns: "See the store shipping and returns policy.",
  isNew: true,
  isBestSeller: false,
  productImages: ["/images/wrap-top-black.webp"],
  colors: ["Black"],
  stockQuantity: 10,
  inStock: true,
  colorCount: 2,
  colorVariants: [
    {
      name: "Black",
      slug: "black",
      hex: "#000000",
      productId: "507f1f77bcf86cd799439011",
      productName: "Wrap Top - Black",
      productSlug: "wrap-top-black",
      images: ["/images/wrap-top-black.webp"],
    },
    {
      name: "Cream",
      slug: "cream",
      hex: "#FFFDD0",
      productId: "507f1f77bcf86cd799439012",
      productName: "Wrap Top - Cream",
      productSlug: "wrap-top-cream",
      images: ["/images/wrap-top-cream.webp"],
    },
  ],
};
const salePricing = {
  discountEnabled: true,
  discountPercentage: 20,
  discountedPrice: 128,
  finalPrice: 128,
  discountAmount: 32,
};
const normalPricing = {
  discountEnabled: false,
  discountPercentage: 0,
  discountedPrice: null,
  finalPrice: 160,
  discountAmount: 0,
};
Object.assign(sample, salePricing);
sample.colorVariants = sample.colorVariants.map((v, i) => ({
  ...v,
  price: 160,
  currency: "USD",
  ...(i ? normalPricing : salePricing),
}));
const detailResponse =
  spec.paths["/api/products/{id}"].get.responses[200].content[
    "application/json"
  ];
detailResponse.example = { success: true, data: sample };
spec.paths["/api/products/slug/{slug}"].get.responses[200].content[
  "application/json"
].example = { success: true, data: sample };
delete schemas.Product.properties.colorVariants.maxItems;
spec.paths["/api/products"].get.responses[200].content[
  "application/json"
].example = {
  success: true,
  data: [
    sample,
    {
      ...sample,
      ...normalPricing,
      _id: sample.colorVariants[1].productId,
      name: "Wrap Top - Cream",
      slug: "wrap-top-cream",
      defaultColor: "cream",
      images: sample.colorVariants[1].images,
      productImages: sample.colorVariants[1].images,
      colors: ["Cream"],
      stockQuantity: 0,
      inStock: false,
    },
  ],
  pagination: { page: 1, limit: 12, total: 2, totalPages: 1 },
};
spec.paths["/api/products"].get.description =
  "Returns each active Product independently, with its own name, price, category and main gallery. Color filters match only the main color. Related alternatives are derived from active sibling documents and never group listing rows.";
spec.paths["/api/admin/products"].get.parameters = spec.paths[
  "/api/admin/products"
].get.parameters.filter((p) => p.name !== "grouped");
spec.paths["/api/admin/products"].get.description =
  "List individual Product documents with document-based pagination and filters. The legacy grouped=true flag is accepted but no longer collapses rows.";
spec.paths["/api/admin/products"].post.description =
  "Enter common information once and create one independent Product per color using transactions. Names use {baseProductName} - {colorName}; each has a unique ObjectId, URL and own gallery. Information is initially copied, then independently editable. Starting stock belongs only to the chosen default color; other colors begin at zero. Reuse creationKey on retries. Standalone MongoDB returns 503 for multi-document creation without partial writes.";
spec.paths["/api/admin/products/{id}"].patch.description =
  "Update only the Product identified by _id. Never propagates fields, rewrites siblings, or generates products. A related product accepts only its own color descriptor; use the explicit add-color endpoint to create a sibling. Price, category, collections, name, stock, descriptions and all business fields remain independent. Legacy embedded alternatives are preserved until an explicitly approved migration.";
spec.paths["/api/admin/products/{id}"].delete.description =
  "Archive only the specified color, retaining its record, inventory count, external references and images; never delete its group.";
const addColor = structuredClone(
  spec.paths["/api/admin/products/{id}/duplicate"].post,
);
addColor.summary = "Create one additional independent related color product";
addColor.description =
  "Copies the selected product's current information once, creates only the new color, starts stock at zero and never modifies existing documents. Requires an existing productGroupId; legacy products require the explicitly approved migration first. A creationKey makes retries idempotent.";
addColor.requestBody = {
  required: true,
  content: {
    "application/json": {
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["name", "slug", "hex", "images"],
        properties: {
          ...schemas.ColorVariant.properties,
          creationKey: writable.properties.creationKey,
        },
      },
      example: {
        name: "Copper",
        slug: "copper",
        hex: "#B87333",
        images: ["/images/wrap-top-copper.webp"],
        creationKey: "6e3fe4e9-171d-4de4-9e50-1535b16d33bf",
      },
    },
  },
};
delete addColor.requestBody.content["application/json"].schema.properties
  .productId;
for (const [key, field] of Object.entries(
  addColor.requestBody.content["application/json"].schema.properties,
))
  if (field.readOnly)
    delete addColor.requestBody.content["application/json"].schema.properties[
      key
    ];
spec.paths["/api/admin/products/{id}/colors"] = { post: addColor };
for (const path of ["/api/admin/auth/login", "/api/admin/auth/me"]) {
  spec.paths[path][path.endsWith("login") ? "post" : "get"].description =
    "Persistent MongoDB-backed signed HttpOnly cookie session. Idle/absolute lifetimes are independently configurable for development and production, with bounded rolling renewal. CSRF remains session-bound. Temporary database/API failures return 503/500, do not clear cookies, and must not be treated as logout. Stable JWT_SECRET is required across restarts.";
}
spec.info.description = spec.info.description
  .replaceAll(
    "30-minute HttpOnly JWT cookies",
    "persistent MongoDB-backed HttpOnly cookies",
  )
  .replaceAll(
    "Run one API instance: catalog writes are serialized in process.",
    "Product groups use transactions; media filesystem operations retain the existing single-API-instance deployment assumption.",
  )
  .replaceAll(
    "Exactly four database collections remain.",
    "Admin sessions use a new MongoDB collection; color products remain in the Product collection.",
  );
for (const [path, item] of Object.entries(spec.paths)) {
  const operation = item.get;
  if (!operation?.parameters?.some((p) => p.name === "minPrice")) continue;
  operation.parameters = operation.parameters.filter(
    (p) => p.name !== "onSale",
  );
  operation.parameters.push({
    name: "onSale",
    in: "query",
    schema: { type: "boolean" },
    description:
      "true: valid active discount; false: no active discount. Combined with all other filters before pagination.",
  });
  for (const parameter of operation.parameters) {
    if (["minPrice", "maxPrice"].includes(parameter.name))
      parameter.description =
        "Inclusive actual current selling price (finalPrice), applied before pagination.";
    if (parameter.name === "sort")
      parameter.description =
        (parameter.description || "") +
        " Price ordering uses finalPrice before pagination.";
  }
  operation.description =
    (operation.description || "") +
    " Discount filtering and price filtering/sorting use current backend-calculated selling prices before pagination.";
}
const createPricingExample = {
  name: "Wrap Top",
  slug: "wrap-top",
  description: "An adjustable wrap top.",
  price: 160,
  currency: "USD",
  discountEnabled: true,
  discountPercentage: 20,
  category: "top-and-blouses",
  collections: [],
  images: ["/images/wrap-top-black.webp"],
  colors: ["Black"],
  sizes: ["S", "M"],
  stockQuantity: 10,
  careInstructions: "Cold wash",
  fitting: "Relaxed",
  shippingAndReturns: "See store policy.",
  productDetails: ["Adjustable side tie"],
  isNew: false,
  isBestSeller: false,
  inStock: true,
  colorVariants: [
    {
      name: "Black",
      slug: "black",
      hex: "#000000",
      images: ["/images/wrap-top-black.webp"],
    },
  ],
  defaultColor: "black",
};
const createContent =
  spec.paths["/api/admin/products"].post.requestBody.content[
    "application/json"
  ];
delete createContent.examples;
createContent.example = createPricingExample;
const patchContent =
  spec.paths["/api/admin/products/{id}"].patch.requestBody.content[
    "application/json"
  ];
delete patchContent.examples;
patchContent.example = {
  price: 160,
  discountEnabled: true,
  discountPercentage: 20,
};
spec.paths["/api/admin/products"].post.description +=
  " Discount configuration is initially copied to each color, then independently editable. Calculated price fields are rejected in requests.";
spec.paths["/api/admin/products/{id}"].patch.description +=
  " Omitted discount fields are preserved. Enabled discounts require a finite percentage greater than zero and at most 100. Calculated price fields are rejected.";
spec.paths["/api/admin/products/{id}/duplicate"].post.description +=
  " Original price and discount configuration are copied once; selling prices are derived by the backend and remain independent.";
spec.paths["/api/payment/checkout"].post.description =
  (spec.paths["/api/payment/checkout"].post.description || "") +
  " Uses freshly fetched MongoDB prices and discount configuration, rounds each final unit price half-up to cents, then multiplies quantities. Client prices, discounts and totals are rejected. Zero-price checkout including 100% discounts is supported. No orders or historical purchase records are persisted.";
spec.info.description +=
  " Product price is the original price; finalPrice is the actual selling price. Discounts are derived, never persisted or accepted from clients as calculated prices. Missing discount fields default to disabled without a migration.";
extendBundleSpec(spec);
extendProductFilteringSpec(spec);
extendVideoSpec(spec);
fs.writeFileSync(file, YAML.stringify(spec).replaceAll("32 KB", "256 KB"));
console.log("Admin OpenAPI documentation updated");
