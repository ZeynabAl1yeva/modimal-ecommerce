# MP4 video upload and media management

The existing Media Library now supports MP4 videos alongside PNG/JPEG/WebP images. Videos remain separate from every existing image field. The admin's authentication, roles, trusted origins, CSRF and catalog write serialization are reused.

## Upload, storage and publication

Images keep their existing endpoint (`POST /api/admin/uploads`, field `images`, up to eight files, 5 MB each, Sharp decode/re-encode). New image uploads additionally persist their metadata; existing image files are read without a backfill and retain generated filenames when their original name is unknown.

`POST /api/admin/uploads/videos` accepts multipart field **videos**, up to four files. Each must have an `.mp4` extension and `video/mp4` MIME type. Default maximum size is **50 MiB (50 × 1024 × 1024 bytes)**. Optional multipart fields are `hint` (safe filename hint, up to 120 characters) and `isPublished` (`"true"` or `"false"`, default `"false"`). Unknown fields, mismatched types/extensions and oversized files fail clearly. The actual limit is available to the admin UI from `GET /api/admin/uploads/config`.

Video bytes stream to a private `.tmp/*.part` directory on disk through Multer's disk storage, rather than its image memory storage. After validation, completed files are copied with exclusive-create semantics to persistent storage, preventing filename replacement. MongoDB metadata is created only for validated files. Normal failure/abort paths remove staged uploads; failed batches roll back new final files/metadata. Temporary files are never publicly served. A hard process/host failure may leave inaccessible staging files; operators can remove stale `.part` files after confirming no upload is running.

`MediaAsset` uses the new `mediaassets` collection. Its `_id` is the generated safe filename (also the existing API `id`), giving unique identity without a new index migration. Records store URL, original basename, media type, MIME, size, duration, dimensions, codecs, publication state, ready/deleting state and timestamps. No video binary or Base64 is stored in MongoDB or Product. Metadata auto-creation/indexing is disabled on import; normal first upload creates its metadata records/collection. No existing images are rewritten or automatically migrated.

Example upload response (filename illustrates the real generated format):

```json
{
  "success": true,
  "data": [
    {
      "id": "upload-demo-00000000-0000-0000-0000-000000000001.mp4",
      "filename": "upload-demo-00000000-0000-0000-0000-000000000001.mp4",
      "originalFilename": "lookbook.mp4",
      "url": "/videos/upload-demo-00000000-0000-0000-0000-000000000001.mp4",
      "previewUrl": "/api/admin/uploads/upload-demo-00000000-0000-0000-0000-000000000001.mp4/preview",
      "mediaType": "video",
      "mimeType": "video/mp4",
      "size": 81565,
      "width": 320,
      "height": 240,
      "duration": 2.043356009070295,
      "codecs": ["avc1.64000d", "mp4a.40.2"],
      "isPublished": true,
      "status": "ready",
      "createdAt": "2026-12-07T08:00:00.000Z",
      "updatedAt": "2026-12-07T08:00:00.000Z"
    }
  ]
}
```

Only relative media URLs are exposed, never server filesystem paths. Original basenames are preserved with control/path characters removed and a 255-character cap; legacy multipart filename encodings are normalized to UTF-8 where identifiable. Generated names use a sanitized hint and random UUID, independent of the original name.

## Content validation and supported codecs

The implementation uses pinned **mp4box 2.6.0**, a JavaScript [MP4Box parser](https://github.com/gpac/mp4box.js). No FFmpeg, transcoding, paid service or external storage was introduced.

Before parsing, the worker validates ISO-BMFF boundaries, ftyp/brands, complete box coverage, metadata/table sizes and track counts. MP4Box reads bounded chunks with media-data retention disabled. Every sample must be within actual mdat data; H.264 samples also have their length-prefixed NAL boundaries and headers checked. Executable/HTML masquerades, truncated containers, impossible offsets/counts, malformed samples and unsupported codecs are rejected. Classic and complete fragmented MP4 files are supported; initialization-only segments are not playable uploads and are rejected.

Accepted media is **H.264 (`avc1`/`avc3`) video with optional AAC-LC (`mp4a.40.2`) audio**. At least one nonempty video track and valid sample data are required. H.264/AAC-LC is recommended for storefront browser compatibility; actual codec profile/device support still matters. Audio-only MP4, HEVC, AV1, Opus and other codecs are outside this implementation's accepted upload policy.

Parsing runs in a separate worker with a 128 MB JavaScript old-heap limit and a 20-second processing deadline. Metadata is limited to 8 MiB, nested boxes to 10,000/12 levels, tracks to eight, samples to 100,000 per track and video NAL units to 200,000. Overly complex uploads fail rather than blocking the server event loop. These are parser-processing bounds, not claims of arbitrary-duration support.

Validation is structural/container/sample validation, not antivirus scanning or full frame-by-frame audio/video decoding. Some corruption solely inside compressed slice/audio payloads may only be detected by a browser decoder. This is deliberately not advertised as a transcoding/repair service; use the documented browser error fallback and export valid source media.

## Management API

| Method   | Endpoint                         | Behavior                                                                                      |
| -------- | -------------------------------- | --------------------------------------------------------------------------------------------- |
| GET      | `/api/admin/uploads`             | Existing list/search/pagination plus `type=all\|image\|video`; search includes original names |
| GET      | `/api/admin/uploads/config`      | Effective limits and supported MIME/codecs                                                    |
| POST     | `/api/admin/uploads`             | Existing image multipart upload, unchanged field `images`                                     |
| POST     | `/api/admin/uploads/videos`      | Disk-staged validated MP4 multipart upload                                                    |
| PATCH    | `/api/admin/uploads/:id`         | `{ "isPublished": true/false }`, video only                                                   |
| GET/HEAD | `/api/admin/uploads/:id/preview` | Authenticated, no-store video preview, including private assets                               |
| DELETE   | `/api/admin/uploads/:id`         | Delete only managed unreferenced media                                                        |
| GET/HEAD | `/videos/:filename`              | Public published/ready MP4 only, with Range support                                           |

IDs remain generated filenames, not MongoDB ObjectIds. Admin POST/PATCH/DELETE requests require the existing admin cookie and CSRF token; previews use the same role/origin/cookie checks. Public customer Bearer tokens do not authorize media administration. Private previews do not publish assets. The default public status of existing images is unchanged.

Publishing is explicit. Standalone library uploads default private; Product/Bundle/taxonomy video uploads clearly disclose that they publish the files for attachment. Private or missing video URLs cannot be saved as a new entity reference. Unpublishing or deleting referenced videos returns 409, including references in archived products, Bundle videos, Category/Collection videos and nested day videos. Legacy image-reference protection remains in place. Removing/reordering a reference does not remove the file.

Video deletion first marks metadata `deleting`, making it inaccessible to public/preview readers, then removes bytes and metadata. A failed cleanup can be retried from the library; a missing file does not prevent removing its surviving metadata record. This is local-filesystem plus MongoDB coordination, not a distributed storage transaction. If the database fails during cleanup, restore connectivity and retry; no existing unrelated asset is removed.

## Product and existing entity integration

Product gains optional ordered `videos: string[]`, maximum 20 unique published managed URLs. Missing legacy videos serialize as `[]` without a database backfill. Original images/productImages remain untouched. Lists, details, category/collection products, related-color summaries and compact bundle member products expose videos in the existing envelopes.

Product creation can initially copy the common videos to generated colors, as it already does with common product information. Every color's later video edits are independent. Duplication and Add related color copy the selected source's current videos once. Related color DTO videos are display metadata and are stripped from writable color descriptors; they cannot change siblings indirectly.

Existing Category, Collection, nested collection day and Bundle forms also support a separate optional videos array through the same component. Their image/header fields remain image-only. There is no new homepage CMS; a standalone published URL can be used directly by storefront configuration. External hero usages are not discoverable as database references, so operators should coordinate before deleting standalone media used outside stored entities.

Actual Product response fragment:

```json
{
  "success": true,
  "data": {
    "_id": "507f1f77bcf86cd799439011",
    "name": "Linen Wrap Top - Black",
    "price": 160,
    "finalPrice": 128,
    "images": ["/images/linen-wrap-top-front.svg"],
    "productImages": ["/images/linen-wrap-top-front.svg"],
    "videos": ["/videos/upload-demo-00000000-0000-0000-0000-000000000001.mp4"]
  }
}
```

PATCH with `videos: []` clears references. Omitting videos preserves existing values. The other product response fields are unchanged; the example omits them for brevity.

## Public delivery

Published example URL:

`http://localhost:5000/videos/upload-demo-00000000-0000-0000-0000-000000000001.mp4`

The generated path must come from a real upload; the example filename is illustrative. The backend checks publication, ready metadata, a safe matching filename and a real nonsymlink file before using Express's file streaming. It sends `video/mp4`, `nosniff`, `Accept-Ranges: bytes`, and normal content length/last-modified/ETag headers. HEAD returns headers without media body. A single valid byte range gets 206 with Content-Range; suffix/open-ended ranges work. Malformed, multiple or unsatisfiable ranges get 416 with `Content-Range: bytes */size`. Missing/private/temp/unregistered paths get 404. Existing frontend CORS origins apply and range headers are exposed. Public responses revalidate; private admin preview uses `private, no-store`.

No entire-file Axios download is needed. See the Azerbaijani [student guide](../STUDENT_API_GUIDE_AZ.md#videos) for dynamic product players, optional-video fallback, URL configuration and autoplay hero examples.

## Environment and deployment

```env
MAX_VIDEO_SIZE_MB=50
# Optional absolute persistent storage directory. Default is project storage/videos.
# VIDEO_STORAGE_DIR=C:/modimal-media/videos
```

The configured limit accepts integers 1–500. Videos must stay outside the static image tree; unsafe public-image directory configurations are rejected. `.tmp` is inside the protected video root and is never exposed as a static directory. Persist and back up both this storage directory and MongoDB metadata across restarts/deployments; do not use ephemeral container storage. `.gitignore` excludes the default uploaded video directory. No existing records/files are migrated, reset, seeded or replaced.

The admin Vite proxy now forwards `/videos` alongside `/api` and `/images`. Copy URL uses optional `VITE_MEDIA_URL`, then `VITE_IMAGE_URL`, then the current origin. In development, set the optional admin frontend variable to the actual backend origin if copied URLs should bypass the Vite proxy. Public student frontend can reuse its existing VITE_IMAGE_URL or set VITE_MEDIA_URL; these contain URLs only, never backend secrets. Restart frontend development servers after environment changes.

Reverse proxies/hosts must allow the configured multipart request size (up to four videos per batch) and sufficient upload time/disk space. Video uploads override the admin Axios 30-second timeout and show transport progress separately from validation/saving. No new infrastructure service is required.

## Admin experience

The existing Media Library adds All Media/Images/Videos, original filename/type/size/date/URL, copy, HTML5 preview, Publish/Unpublish and protected deletion. Private files are previewed through the authenticated endpoint; public URLs are copied only once published.

Product Videos provides multiple upload/selection, HTML5 controls, ordering and reference-only removal. The same component is reused in the existing Bundle and taxonomy forms. ImageEditor requests only image rows, so videos never enter image arrays or image previews. Success/error toasts, upload progress, loading states and the existing design language are retained.

## Changed files

- New backend: `src/models/MediaAsset.js`, `src/services/videoService.js`, `src/services/videoValidationWorker.js`, `src/services/videoDelivery.js`, `src/middleware/videoUpload.js`, `src/routes/videoRoutes.js`, `src/utils/videoFields.js`.
- Backend integration: `src/app.js`, `src/server.js`, `src/config/environment.js`, `src/routes/adminRoutes.js`, `src/services/mediaService.js`, `src/services/bundles.js`, `src/controllers/adminCatalogController.js`, `src/controllers/categoryController.js`, `src/controllers/collectionController.js`, `src/utils/adminValidation.js`, `src/utils/productColors.js`.
- Models: `src/models/Product.js`, `src/models/Category.js`, `src/models/Collection.js`, `src/models/Bundle.js`.
- Admin: new `admin/src/components/VideoEditor.tsx`; updated `ImageEditor.tsx`, `pages/Media.tsx`, `pages/ProductEditor.tsx`, `pages/BundleEditor.tsx`, `pages/Taxonomies.tsx`, `types/index.ts`, `utils/catalog.ts`, `styles.css`, `vite.config.ts`.
- Tests: `tests/videos.test.js`, `tests/fixtures/browser-video.mp4`, `tests/fixtures/VIDEO_FIXTURE_LICENSE.md`, `admin/src/test/admin.test.tsx`.
- Tooling/docs: `package.json`, `package-lock.json`, `.env.example`, `.gitignore`, `scripts/video-openapi.js`, `scripts/update-admin-docs.js`, `docs/openapi.yaml`, `docs/VIDEO_MEDIA.md`, `STUDENT_API_GUIDE_AZ.md`, `README.md`.

The tiny unmodified browser test fixture is from [Web Platform Tests](https://github.com/web-platform-tests/wpt/tree/master/media-source/mp4); its source, SHA-256 and full BSD license are retained beside it. Tests are offline once project dependencies and the existing temporary MongoDB binary are installed.

## Verification and limits

Backend coverage includes actual H.264/AAC upload/metadata, forged/truncated files, sample corruption/codec rejection, size/MIME/extension/count validation, staging rollback, authorization/CSRF, publication/private preview, full/partial/suffix/HEAD delivery, 416/missing files, CORS, image compatibility, optional/ordered videos, independent colors, duplication, bundle/taxonomy/nested-day serializers and deletion protection. Tests use private temporary MongoDB/filesystem directories, never Atlas.

Admin tests cover ordering/removal without deleting media, existing-video selection, multipart publication/progress, standalone private defaults, MIME/size errors, loading/submitting product videos, library filters/preview and legacy empty arrays. TypeScript, production build, JavaScript syntax, OpenAPI and student guide examples are checked separately. Final results: **366 backend tests passed (11 suites), including 29 video regressions; 106 admin tests passed (2 suites); TypeScript and production Vite build passed.** JavaScript syntax, OpenAPI and student examples are also validated. Logs are in ignored `.cache/videos-*` files.

Known existing issues: `npm run check` still fails on the unrelated MOD-001 seed-category reference mismatch. A production dependency audit reports an existing Mongoose sanitizeFilter/sanitizeProjection advisory with no automatic fix in this installed dependency set; the new mp4box dependency was not reported by that audit. No unrelated dependency upgrade or seed change was applied.
