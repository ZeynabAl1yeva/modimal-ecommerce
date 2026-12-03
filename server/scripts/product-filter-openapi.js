export function extendProductFilteringSpec(spec) {
  const schemas = spec.components.schemas,
    ref = (name) => ({ $ref: "#/components/schemas/" + name });
  schemas.ProductPagination = {
    type: "object",
    required: [
      "page",
      "limit",
      "total",
      "totalPages",
      "hasNextPage",
      "hasPrevPage",
    ],
    properties: {
      page: { type: "integer", minimum: 1 },
      limit: { type: "integer", minimum: 1, maximum: 100 },
      total: { type: "integer", minimum: 0 },
      totalPages: { type: "integer", minimum: 0 },
      hasNextPage: { type: "boolean" },
      hasPrevPage: {
        type: "boolean",
        description:
          "True when requested page is greater than one, including beyond the last page",
      },
    },
  };
  const count = { type: "integer", minimum: 0 },
    selected = { type: "boolean" },
    text = { type: "string" };
  schemas.ColorFilterOption = {
    type: "object",
    required: ["name", "slug", "hex", "count", "selected"],
    properties: {
      name: text,
      slug: text,
      hex: {
        type: "string",
        nullable: true,
        description:
          "Six-digit HEX; null for selected zero-count options with no matching public metadata",
      },
      count,
      selected,
      inconsistentMetadata: { type: "boolean" },
    },
  };
  schemas.SizeFilterOption = {
    type: "object",
    required: ["name", "count", "selected"],
    properties: { name: text, count, selected },
  };
  schemas.TaxonomyFilterOption = {
    type: "object",
    required: ["_id", "name", "slug", "count", "selected"],
    properties: {
      _id: { type: "string", nullable: true },
      name: text,
      slug: text,
      count,
      selected,
    },
  };
  schemas.DayFilterOption = {
    type: "object",
    properties: { name: text, slug: text, count, selected },
  };
  const array = (name) => ({ type: "array", items: ref(name) });
  schemas.ProductFilterOptions = {
    type: "object",
    required: [
      "colors",
      "sizes",
      "categories",
      "collections",
      "days",
      "priceRange",
      "availability",
      "discounts",
      "total",
      "warnings",
    ],
    properties: {
      colors: array("ColorFilterOption"),
      sizes: array("SizeFilterOption"),
      categories: array("TaxonomyFilterOption"),
      collections: array("TaxonomyFilterOption"),
      days: array("DayFilterOption"),
      priceRange: {
        type: "object",
        properties: {
          min: { type: "number", nullable: true },
          max: { type: "number", nullable: true },
        },
        description:
          "Current selling prices after all other filters, excluding both minPrice/maxPrice. null/null when no products match.",
      },
      availability: {
        type: "object",
        properties: { inStock: count, outOfStock: count },
      },
      discounts: {
        type: "object",
        properties: { onSale: count, regularPrice: count },
      },
      total: {
        ...count,
        description:
          "Matching product count with ALL active filters, unlike self-excluding facet counts",
      },
      warnings: {
        type: "array",
        items: {
          type: "object",
          properties: {
            code: { type: "string", enum: ["COLOR_METADATA_CONFLICT"] },
            slug: text,
            message: text,
            variants: {
              type: "array",
              items: { type: "object", properties: { name: text, hex: text } },
            },
          },
        },
      },
    },
  };
  const param = (name, schema, description, example) => ({
    name,
    in: "query",
    schema,
    description,
    ...(example === undefined ? {} : { example }),
  });
  const parameters = [
    ...["category", "collection", "color", "size", "day"].map((name) =>
      param(
        name,
        { type: "string", maxLength: 200 },
        (name === "color"
          ? "Main product color slug only (legacy color names with spaces accepted). "
          : name === "day"
            ? "Existing Modiweek day slugs; combine with collection=modiweek. "
            : "") +
          "Comma-separated OR selections, at most 20 tokens; trim/case normalize and deduplicate. AND across filter types. Empty tokens and repeated query keys are rejected.",
        {
          category: "pants,pullovers",
          collection: "new-in,best-seller",
          color: "black,white",
          size: "M,L",
          day: "monday,tuesday",
        }[name],
      ),
    ),
    ...["scopeCategory", "scopeCollection", "scopeDay"].map((name) =>
      param(
        name,
        { type: "string", maxLength: 120 },
        "Optional single fixed landing-page slug. Always retained during facet self-exclusion; intersects selectable filters.",
        {
          scopeCategory: "pants",
          scopeCollection: "modiweek",
          scopeDay: "monday",
        }[name],
      ),
    ),
    ...["minPrice", "maxPrice"].map((name) =>
      param(
        name,
        { type: "number", minimum: 0, maximum: 100000, multipleOf: 0.01 },
        "Inclusive current selling price, computed with centralized discount and half-up cents rules before pagination; decimal query notation only.",
        name === "minPrice" ? 50 : 200,
      ),
    ),
    param(
      "inStock",
      { type: "boolean" },
      "true: inStock flag and positive aggregate stockQuantity; false: otherwise. Size inventory is aggregate, not per-size.",
    ),
    param(
      "onSale",
      { type: "boolean" },
      "Valid enabled discount only. Disabled/missing discount fields count as regular price.",
    ),
    param(
      "search",
      { type: "string", maxLength: 200 },
      "Nonempty literal, case-insensitive substring in name/description; regex characters are escaped.",
      "linen",
    ),
    param(
      "sort",
      {
        type: "string",
        enum: [
          "price_asc",
          "price_desc",
          "newest",
          "oldest",
          "name_asc",
          "name_desc",
        ],
        default: "newest",
      },
      "Current-price/name/date ordering before pagination; ObjectId ascending breaks ties.",
    ),
    param(
      "page",
      { type: "integer", minimum: 1, maximum: 1000000, default: 1 },
      "Requested page; out-of-range valid pages return an empty array.",
    ),
    param(
      "limit",
      { type: "integer", minimum: 1, maximum: 100, default: 12 },
      "Page size. Facet endpoint validates but ignores page, limit and sort.",
    ),
  ];
  for (const path of [
    "/api/products",
    "/api/admin/products",
    "/api/categories/{category}",
    "/api/collections/{collection}",
  ]) {
    const operation = spec.paths[path].get;
    operation.parameters = [
      ...(operation.parameters || []).filter((p) => p.in !== "query"),
      ...structuredClone(parameters),
      ...(path === "/api/admin/products"
        ? [
            param(
              "grouped",
              { type: "string", enum: ["true"] },
              "Deprecated compatibility flag; rows remain independent products.",
            ),
          ]
        : []),
    ];
    operation.description =
      "Public visibility and fixed scope, then OR-within/AND-across selections/search, current-price filtering/counting, deterministic sorting, pagination, and existing serialization. Independent colors are never grouped. Existing response keys are preserved; hasNextPage/hasPrevPage are additive. Category/collection route scope cannot be escaped by query selections.";
    operation.responses[200].content[
      "application/json"
    ].schema.properties.pagination = ref("ProductPagination");
    const example =
      operation.responses[200].content["application/json"].example;
    if (example?.pagination) {
      example.pagination.hasNextPage =
        example.pagination.page < example.pagination.totalPages;
      example.pagination.hasPrevPage = example.pagination.page > 1;
    }
    operation.responses[400] = {
      description:
        "Invalid pagination, selection, slug, boolean, price range or query shape",
      content: {
        "application/json": {
          schema: {
            type: "object",
            properties: {
              success: { type: "boolean" },
              message: text,
              code: text,
              requestId: text,
            },
          },
          example: {
            success: false,
            message: "minPrice must not exceed maxPrice",
            code: "REQUEST_FAILED",
            requestId: "example-request-id",
          },
        },
      },
    };
  }
  spec.paths["/api/products/filters"] = {
    get: {
      summary: "Dynamic self-excluding product filter options",
      tags: ["Products"],
      security: [],
      parameters: structuredClone(parameters),
      description:
        "Full unpaginated matching-product facets. Each dimension excludes only its own selectable filter; priceRange excludes minPrice/maxPrice. Fixed scopeCategory/scopeCollection/scopeDay and search always remain. Counts refer to distinct Product documents, not related colors or Bundle entities. Selected unavailable values remain count 0. Unknown zero-count colors have hex null; unknown taxonomies have _id null. Color metadata conflicts are reported without data writes; oldest matching Product ObjectId determines canonical metadata. Common size labels sort naturally, custom labels remain dynamic. total applies all filters and may differ from individual facet counts. page/limit/sort are validated but ignored.",
      responses: {
        200: {
          description: "Available filter options",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean" },
                  data: ref("ProductFilterOptions"),
                },
              },
              example: {
                success: true,
                data: {
                  colors: [
                    {
                      name: "Black",
                      slug: "black",
                      hex: "#000000",
                      count: 1,
                      selected: false,
                      inconsistentMetadata: false,
                    },
                  ],
                  sizes: [{ name: "M", count: 1, selected: false }],
                  categories: [
                    {
                      _id: "507f1f77bcf86cd799439010",
                      name: "Pants",
                      slug: "pants",
                      count: 1,
                      selected: false,
                    },
                  ],
                  collections: [
                    {
                      _id: "507f1f77bcf86cd799439020",
                      name: "New In",
                      slug: "new-in",
                      count: 1,
                      selected: false,
                    },
                  ],
                  days: [],
                  priceRange: { min: 128, max: 128 },
                  availability: { inStock: 1, outOfStock: 0 },
                  discounts: { onSale: 1, regularPrice: 0 },
                  total: 1,
                  warnings: [],
                },
              },
            },
          },
        },
        400: structuredClone(spec.paths["/api/products"].get.responses[400]),
        503: {
          description:
            "Database unavailable or bounded query timed out; sanitized error response",
        },
      },
    },
  };
}
