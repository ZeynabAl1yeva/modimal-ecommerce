export function extendBundleSpec(spec) {
  const schemas = spec.components.schemas,
    ref = (name) => ({ $ref: "#/components/schemas/" + name });
  const id = { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
    text = { type: "string" };
  const money = {
    type: "number",
    minimum: 0,
    maximum: 100000,
    description: "USD monetary amount, at most two decimals",
  };
  const config = {
    price: {
      ...money,
      description:
        "Manually configured original bundle price, independent of product totals",
    },
    currency: { type: "string", enum: ["USD"], default: "USD" },
    discountEnabled: { type: "boolean", default: false },
    discountPercentage: {
      type: "number",
      minimum: 0,
      maximum: 100,
      default: 0,
      description: "Finite; greater than zero when enabled. 100% is supported.",
    },
  };
  const calculated = Object.fromEntries(
    ["discountedPrice", "finalPrice", "discountAmount"].map((k) => [
      k,
      schemas.Product.properties[k],
    ]),
  );
  const membership = {
    type: "array",
    maxItems: 100,
    uniqueItems: true,
    items: id,
  };
  const member = {
    type: "object",
    additionalProperties: false,
    required: ["productId"],
    properties: {
      productId: id,
      quantity: { type: "integer", minimum: 1, maximum: 100, default: 1 },
    },
  };
  const base = {
    name: { type: "string", minLength: 1, maxLength: 223 },
    subtitle: { type: "string", maxLength: 200, default: "" },
    slug: {
      type: "string",
      pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$",
      maxLength: 120,
    },
    description: { type: "string", minLength: 1, maxLength: 5000 },
    images: {
      type: "array",
      maxItems: 20,
      uniqueItems: true,
      items: {
        type: "string",
        pattern: "^/images/[a-z0-9-]+\\.(png|jpg|jpeg|webp|svg)$",
      },
    },
    products: {
      type: "array",
      maxItems: 100,
      items: member,
      description:
        "Distinct existing Product ObjectIds only. Quantity replaces duplicate references. Active bundles need two distinct products and an image.",
    },
    ...config,
    isActive: { type: "boolean", default: false },
  };
  schemas.BundleWrite = {
    type: "object",
    additionalProperties: false,
    required: ["name", "description", "price"],
    properties: base,
  };
  schemas.BundlePatch = structuredClone(schemas.BundleWrite);
  delete schemas.BundlePatch.required;
  const summaryProps = {
    ...base,
    _id: id,
    ...calculated,
    individualOriginalPriceTotal: { type: "number" },
    individualFinalPriceTotal: { type: "number" },
    totalSavings: {
      type: "number",
      description:
        "Current individual total minus bundle finalPrice; may be negative",
    },
    productCount: { type: "integer" },
    inStock: { type: "boolean" },
    availableQuantity: { type: "integer", minimum: 0 },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  };
  delete summaryProps.products;
  schemas.BundleSummary = { type: "object", properties: summaryProps };
  const compactKeys = [
    "_id",
    "name",
    "subtitle",
    "slug",
    "images",
    "colors",
    "colorOptions",
    "defaultColor",
    "sizes",
    "stockQuantity",
    "inStock",
    "price",
    "currency",
    "discountEnabled",
    "discountPercentage",
    "discountedPrice",
    "finalPrice",
    "discountAmount",
  ];
  schemas.BundleProduct = {
    type: "object",
    nullable: true,
    properties: Object.fromEntries(
      compactKeys.map((k) => [k, schemas.Product.properties[k]]),
    ),
  };
  schemas.Bundle = {
    type: "object",
    properties: {
      ...summaryProps,
      products: {
        type: "array",
        items: {
          type: "object",
          properties: {
            productId: id,
            quantity: { type: "integer" },
            product: ref("BundleProduct"),
          },
        },
      },
    },
  };
  schemas.Product.properties.bundles = {
    type: "array",
    readOnly: true,
    items: ref("BundleSummary"),
    description:
      "Details only: active reverse memberships, always [] when empty. Admin detail includes inactive memberships. No recursive products.",
  };
  const selection = {
    ...membership,
    description:
      "Set desired bundle memberships for this product. Unchanged members keep quantity/order. Removing from an active two-product bundle returns 409. Omit to preserve.",
  };
  schemas.ProductWrite.properties.bundleIds = selection;
  delete schemas.ProductWrite.properties.bundles;
  schemas.ProductWrite.properties.colorBundleMemberships = {
    type: "object",
    additionalProperties: membership,
    description:
      "Create-only map of color slug to bundle ObjectIds, e.g. navy: [bundleId], copper: []. Explicit per-color selection; never copy to all colors.",
  };
  const productPatch =
    spec.paths["/api/admin/products/{id}"].patch.requestBody.content[
      "application/json"
    ].schema;
  if (productPatch.properties) {
    productPatch.properties.bundleIds = selection;
    delete productPatch.properties.bundles;
  }
  const a = "507f1f77bcf86cd799439011",
    b = "507f1f77bcf86cd799439012",
    bundleId = "607f1f77bcf86cd799439011";
  const example = {
    name: "Summer Essentials",
    subtitle: "A considered summer wardrobe",
    slug: "summer-essentials",
    description: "Existing pieces together",
    images: ["/images/summer-bundle.webp"],
    products: [
      { productId: a, quantity: 1 },
      { productId: b, quantity: 2 },
    ],
    price: 220,
    currency: "USD",
    discountEnabled: true,
    discountPercentage: 20,
    isActive: true,
  };
  const summaryExample = {
    ...example,
    _id: bundleId,
    discountedPrice: 176,
    finalPrice: 176,
    discountAmount: 44,
    individualOriginalPriceTotal: 250,
    individualFinalPriceTotal: 250,
    totalSavings: 74,
    productCount: 2,
    inStock: true,
    availableQuantity: 8,
  };
  delete summaryExample.products;
  const envelope = (data) => ({
    type: "object",
    properties: { success: { type: "boolean" }, data },
  });
  const response = (schema) => ({
    description: "Success",
    content: { "application/json": { schema } },
  });
  const errorResponses = Object.fromEntries(
    [400, 401, 403, 404, 409, 503].map((code) => [
      code,
      {
        description: {
          400: "Validation error, duplicate membership, invalid price or publication needs two products and image",
          401: "Authentication required",
          403: "Admin/CSRF/origin check failed",
          404: "Record not found or inactive public bundle",
          409: "Duplicate slug, relationship conflict, insufficient stock or changed idempotency payload",
          503: "Database, index setup, or replica-set transaction support unavailable; no partial writes",
        }[code],
      },
    ]),
  );
  const idParam = {
    name: "id",
    in: "path",
    required: true,
    schema: text,
    description: "MongoDB ObjectId or existing bundle slug",
  };
  const csrf = {
    name: "X-CSRF-Token",
    in: "header",
    required: true,
    schema: text,
  };
  const query = [
    { name: "search", in: "query", schema: { type: "string", maxLength: 200 } },
    ...["page", "limit"].map((k) => ({
      name: k,
      in: "query",
      schema: {
        type: "integer",
        minimum: 1,
        maximum: k === "limit" ? 100 : 1000000,
        default: k === "limit" ? 12 : 1,
      },
    })),
    ...["inStock", "onSale"].map((k) => ({
      name: k,
      in: "query",
      schema: { type: "boolean" },
      description:
        "Applied before pagination; availability is derived from current member stock",
    })),
  ];
  const operation = (summary, admin, parameters, data, body, status = 200) => ({
    summary,
    tags: [admin ? "Admin Bundles" : "Bundles"],
    security: admin ? [{ adminCookie: [] }] : [],
    parameters: [...parameters, ...(body || status === 204 ? [csrf] : [])],
    ...(body
      ? {
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: ref(body),
                example:
                  body === "BundlePatch"
                    ? { discountEnabled: true, discountPercentage: 20 }
                    : example,
              },
            },
          },
        }
      : {}),
    responses: { [status]: response(envelope(data)), ...errorResponses },
  });
  const listSchema = {
    ...envelope({ type: "array", items: ref("BundleSummary") }),
    properties: {
      ...envelope({ type: "array", items: ref("BundleSummary") }).properties,
      pagination: {
        type: "object",
        properties: Object.fromEntries(
          ["page", "limit", "total", "totalPages"].map((k) => [
            k,
            { type: "integer" },
          ]),
        ),
      },
    },
  };
  for (const admin of [false, true]) {
    const prefix = admin ? "/api/admin/bundles" : "/api/bundles";
    const list = operation(
      "List " + (admin ? "all" : "active published") + " bundles",
      admin,
      [
        ...query,
        ...(admin
          ? [{ name: "isActive", in: "query", schema: { type: "boolean" } }]
          : []),
      ],
      ref("BundleSummary"),
    );
    list.responses[200] = response(listSchema);
    spec.paths[prefix] = {
      get: list,
      ...(admin
        ? {
            post: operation(
              "Create a bundle from existing products",
              true,
              [],
              ref("Bundle"),
              "BundleWrite",
              201,
            ),
          }
        : {}),
    };
    spec.paths[prefix + "/{id}"] = {
      get: operation(
        "Get bundle and compact included products",
        admin,
        [idParam],
        ref("Bundle"),
      ),
      ...(admin
        ? {
            patch: operation(
              "Update bundle or activate/deactivate it",
              true,
              [idParam],
              ref("Bundle"),
              "BundlePatch",
            ),
            delete: {
              ...operation(
                "Delete bundle; retain products and media",
                true,
                [idParam, csrf],
                { type: "object" },
              ),
              description:
                "Deletes only the Bundle document and its canonical memberships.",
            },
          }
        : {}),
    };
    spec.paths[prefix + "/{id}"].get.responses[200].content[
      "application/json"
    ].example = {
      success: true,
      data: {
        ...summaryExample,
        products: example.products.map((m, i) => ({
          ...m,
          product: {
            _id: m.productId,
            name: i ? "Wide Leg Pants - Beige" : "Linen Shirt - White",
            slug: i ? "linen-pants-beige" : "linen-shirt-white",
            price: i ? 80 : 90,
            finalPrice: i ? 80 : 90,
            images: [
              i ? "/images/linen-pants.webp" : "/images/linen-shirt.webp",
            ],
          },
        })),
      },
    };
  }
  spec.paths["/api/bundles/slug/{slug}"] = {
    get: operation(
      "Get active bundle by SEO slug",
      false,
      [{ name: "slug", in: "path", required: true, schema: text }],
      ref("Bundle"),
    ),
  };
  for (const path of ["/api/products/{id}", "/api/products/slug/{slug}"]) {
    const content =
      spec.paths[path]?.get.responses[200].content["application/json"];
    if (content?.example?.data) content.example.data.bundles = [summaryExample];
  }
  const checkout = spec.paths["/api/payment/checkout"].post;
  const typedProduct = {
    type: "object",
    additionalProperties: false,
    required: ["type", "productId", "quantity"],
    properties: {
      type: { type: "string", enum: ["product"] },
      productId: id,
      quantity: { type: "integer", minimum: 1, maximum: 100 },
      size: text,
    },
  };
  const typedBundle = {
    type: "object",
    additionalProperties: false,
    required: ["type", "bundleId", "quantity"],
    properties: {
      type: { type: "string", enum: ["bundle"] },
      bundleId: id,
      quantity: { type: "integer", minimum: 1, maximum: 100 },
      sizes: {
        type: "object",
        additionalProperties: text,
        description:
          "Optional product ObjectId to offered size. Existing inventory is aggregate, not per size.",
      },
    },
  };
  const legacy = {
    type: "object",
    additionalProperties: false,
    required: ["productId", "quantity"],
    properties: {
      productId: text,
      quantity: { type: "integer", minimum: 1, maximum: 100 },
    },
  };
  checkout.summary =
    "Simulated checkout: legacy product preview or transactional typed product/bundle purchase";
  checkout.description =
    "Legacy items without type/idempotencyKey retain existing no-deduction simulation. New typed carts require idempotencyKey: current MongoDB prices, aggregate overlapping inventory, atomic deduction and immutable receipt snapshots. User-scoped identical retries return the same payment; changed payload with same key returns 409. Requires replica set and explicit new-index setup. No real payment provider. Zero-price checkout supported.";
  checkout.requestBody.content["application/json"] = {
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["paymentMethod", "items"],
      properties: {
        paymentMethod: { type: "string", enum: ["demo"] },
        idempotencyKey: {
          type: "string",
          minLength: 16,
          maxLength: 100,
          pattern: "^[a-zA-Z0-9-]+$",
          description:
            "Required for typed product or bundle items. Keep unchanged on retries.",
        },
        items: {
          type: "array",
          minItems: 1,
          maxItems: 100,
          items: { oneOf: [legacy, typedProduct, typedBundle] },
        },
      },
    },
    example: {
      paymentMethod: "demo",
      idempotencyKey: "checkout-unique-key-123456",
      items: [
        { type: "product", productId: a, quantity: 1 },
        { type: "bundle", bundleId, quantity: 2 },
      ],
    },
  };
  Object.assign(checkout.responses, errorResponses);
}
