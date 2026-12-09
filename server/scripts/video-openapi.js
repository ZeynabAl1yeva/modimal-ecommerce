export function extendVideoSpec(spec) {
  const schemas = spec.components.schemas,
    ref = (name) => ({ $ref: "#/components/schemas/" + name });
  const videos = {
    type: "array",
    maxItems: 20,
    uniqueItems: true,
    default: [],
    items: { type: "string", pattern: "^/videos/upload-[a-z0-9-]+\\.mp4$" },
    description:
      "Ordered optional published managed MP4 URLs. Empty for legacy products without videos. Images remain separate. Omit on PATCH to preserve; [] clears references without deleting files.",
  };
  for (const name of [
    "Product",
    "ProductWrite",
    "Category",
    "Collection",
    "Day",
    "Bundle",
    "BundleSummary",
    "BundleWrite",
    "BundlePatch",
    "BundleProduct",
    "ColorVariant",
  ])
    if (schemas[name]?.properties)
      schemas[name].properties.videos = {
        ...videos,
        ...(name === "ColorVariant"
          ? {
              readOnly: true,
              description:
                "Associated independent product's own video gallery; response-only metadata in color descriptors.",
            }
          : {}),
      };
  for (const path of [
    "/api/admin/products/{id}",
    "/api/admin/categories/{id}",
    "/api/admin/collections/{id}",
  ]) {
    const p =
      spec.paths[path]?.patch.requestBody?.content?.["application/json"]?.schema
        ?.properties;
    if (p) p.videos = videos;
  }
  for (const path of ["/api/admin/categories", "/api/admin/collections"]) {
    const p =
      spec.paths[path]?.post.requestBody?.content?.["application/json"]?.schema
        ?.properties;
    if (p) p.videos = videos;
  }
  const media =
    schemas.Media || (schemas.Media = { type: "object", properties: {} });
  Object.assign(media.properties, {
    originalFilename: {
      type: "string",
      description:
        "Original basename; older image records fall back to generated filename",
    },
    mediaType: { type: "string", enum: ["image", "video"] },
    mimeType: { type: "string" },
    isPublished: {
      type: "boolean",
      description: "Images remain public; video publication is explicit",
    },
    status: { type: "string", enum: ["ready", "deleting"] },
    duration: { type: "number", description: "Video seconds" },
    width: { type: "integer" },
    height: { type: "integer" },
    codecs: { type: "array", items: { type: "string" } },
    previewUrl: {
      type: "string",
      description:
        "Video-only authorized admin GET/HEAD preview, including private videos; requires existing admin cookie",
    },
  });
  const csrf = {
      name: "X-CSRF-Token",
      in: "header",
      required: true,
      schema: { type: "string" },
    },
    id = {
      name: "id",
      in: "path",
      required: true,
      schema: { type: "string" },
      description: "Safe generated media filename, not a MongoDB ObjectId",
    };
  const errors = {
    400: {
      description:
        "Invalid extension/MIME, MP4 structure/sample data/codec, multipart fields or publication input",
    },
    401: { description: "Administrator authentication required" },
    403: { description: "Admin role, origin or CSRF rejected" },
    404: {
      description: "Media not found, missing file or unpublished public video",
    },
    409: {
      description:
        "Media referenced by product, bundle, category or collection (including archived records)",
    },
    413: {
      description: "Configured maximum video size exceeded; default 50 MB",
    },
    503: { description: "Database unavailable" },
  };
  const response = (data) => ({
    description: "Success",
    content: {
      "application/json": {
        schema: {
          type: "object",
          properties: { success: { type: "boolean" }, data },
        },
      },
    },
  });
  const admin = { security: [{ adminCookie: [] }], tags: ["Admin Media"] };
  spec.paths["/api/admin/uploads"].get.parameters = [
    ...(spec.paths["/api/admin/uploads"].get.parameters || []).filter(
      (p) => p.name !== "type",
    ),
    {
      name: "type",
      in: "query",
      schema: {
        type: "string",
        enum: ["all", "image", "video"],
        default: "all",
      },
      description:
        "Media type filter before pagination. Search matches original or generated filename.",
    },
  ];
  spec.paths["/api/admin/uploads/videos"] = {
    post: {
      ...admin,
      summary: "Upload MP4 video files to the existing media library",
      description:
        "Disk-staged uploads, bounded MP4Box parsing in an isolated worker, sample/NAL-bound checks, metadata in MongoDB, persistent bytes outside the static image tree. H.264 video and optional AAC-LC audio only; no FFmpeg/transcoding. Up to 4 files. Default 50 MB each; MAX_VIDEO_SIZE_MB configures 1–500 MB. Unpublished by default. Publication must be explicit. Existing image upload remains POST /uploads with field images, PNG/JPEG/WebP, 5 MB each.",
      parameters: [csrf],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              required: ["videos"],
              properties: {
                videos: {
                  type: "array",
                  minItems: 1,
                  maxItems: 4,
                  items: { type: "string", format: "binary" },
                },
                hint: { type: "string", maxLength: 120 },
                isPublished: {
                  type: "string",
                  enum: ["true", "false"],
                  default: "false",
                },
              },
            },
          },
        },
      },
      responses: {
        201: response({ type: "array", items: ref("Media") }),
        ...errors,
      },
    },
  };
  spec.paths["/api/admin/uploads/config"] = {
    get: {
      ...admin,
      summary: "Read current media upload limits",
      responses: {
        200: response({
          type: "object",
          properties: {
            maxVideoSizeMB: { type: "integer", example: 50 },
            maxVideoFiles: { type: "integer", example: 4 },
            maxImageSizeMB: { type: "integer", example: 5 },
            supportedVideoMimeTypes: {
              type: "array",
              items: { type: "string" },
            },
            supportedCodecs: { type: "array", items: { type: "string" } },
          },
        }),
        ...errors,
      },
    },
  };
  spec.paths["/api/admin/uploads/{id}"].patch = {
    ...admin,
    summary: "Publish or unpublish an MP4 video",
    parameters: [id, csrf],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["isPublished"],
            properties: { isPublished: { type: "boolean" } },
          },
          example: { isPublished: true },
        },
      },
    },
    responses: { 200: response(ref("Media")), ...errors },
  };
  spec.paths["/api/admin/uploads/{id}"].delete.description =
    "Delete unreferenced managed images or videos only. Archived products and all existing entity video references are protected. Product reference removal does not delete bytes. Video deletion uses a private retryable deleting state if filesystem/database cleanup cannot complete.";
  const range = {
    name: "Range",
    in: "header",
    schema: { type: "string" },
    example: "bytes=0-1023",
    description:
      "Optional single byte range; suffix and open-ended ranges supported. Multiple/malformed/unsatisfiable ranges return 416.",
  };
  const streamResponses = {
    200: {
      description: "MP4 bytes (HEAD returns headers only)",
      content: {
        "video/mp4": { schema: { type: "string", format: "binary" } },
      },
      headers: {
        "Accept-Ranges": { schema: { type: "string", example: "bytes" } },
        "Content-Length": { schema: { type: "integer" } },
      },
    },
    206: {
      description: "Partial MP4 bytes for browser seeking",
      content: {
        "video/mp4": { schema: { type: "string", format: "binary" } },
      },
      headers: {
        "Content-Range": {
          schema: { type: "string", example: "bytes 0-1023/81565" },
        },
      },
    },
    416: { description: "Invalid byte range; Content-Range: bytes */fileSize" },
    404: errors[404],
    503: errors[503],
  };
  spec.paths["/videos/{filename}"] = Object.fromEntries(
    ["get", "head"].map((method) => [
      method,
      {
        summary:
          method === "head"
            ? "Published MP4 headers"
            : "Play/seek a published MP4 video",
        tags: ["Media"],
        security: [],
        description:
          "Published ready metadata and actual safe file required. No direct directory listing or access to private/temp/unregistered files. HTML5 video can use the URL directly; no Axios download required. Existing frontend origins/CORS apply; video/mp4 and nosniff are set. Streams from disk rather than loading the whole video into server memory.",
        parameters: [
          {
            name: "filename",
            in: "path",
            required: true,
            schema: { type: "string" },
            example: "upload-demo-00000000-0000-0000-0000-000000000001.mp4",
          },
          range,
        ],
        responses: streamResponses,
      },
    ]),
  );
  spec.paths["/api/admin/uploads/{id}/preview"] = Object.fromEntries(
    ["get", "head"].map((method) => [
      method,
      {
        ...admin,
        summary: "Authorized preview of ready private or public MP4",
        parameters: [id, range],
        responses: { ...streamResponses, 401: errors[401], 403: errors[403] },
        description:
          "Existing admin cookie and origin checks. private,no-store response; Range/HEAD work like public delivery. This never publishes the asset.",
      },
    ]),
  );
  // Existing generated request bodies can contain inline copies of taxonomy/day schemas.
  const seen = new WeakSet();
  function extendInline(node) {
    if (!node || typeof node !== "object" || seen.has(node)) return;
    seen.add(node);
    const properties = node.properties;
    if (
      properties?.name &&
      properties?.slug &&
      (properties.image || properties.images || properties.headerImage) &&
      !properties.videos
    )
      properties.videos = {
        ...videos,
        ...(properties.hex ? { readOnly: true } : {}),
      };
    for (const value of Object.values(node)) extendInline(value);
  }
  extendInline(spec);
}
