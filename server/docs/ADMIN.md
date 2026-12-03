# Modimal administration guide

Use the **Bundles** sidebar section to combine existing color-specific products at a manually configured price, apply discounts, manage images and publish/deactivate bundles. Product Create/Edit also contains Bundle Membership selection. See [Bundle management](BUNDLES.md) for setup, transactions, API examples and storefront integration. `npm run bundles:indexes` previews new indexes without a database connection; applying them to Atlas remains an explicit operator action.

Product pricing supports optional percentage discounts. In Create/Edit, enter the **Original price (USD)**, enable the discount and enter its percentage. The read-only price and savings update immediately. Each color product remains independently editable; the existing Products Price column displays sale pricing. See [Product discounts](PRODUCT_DISCOUNTS.md) for validation, API examples, calculations and verification.

The React/TypeScript app in `admin/` manages the existing Express API. There is no customer storefront. Catalog edits happen in MongoDB and immediately appear in public API responses. Your existing `.env` is not changed by installation, no admin credentials are supplied, and nothing seeds on startup.

## Install and start

Use Node.js 26 LTS. From the Modimal project root:

```powershell
npm ci
npm ci --prefix admin
```

Keep your Atlas `MONGO_URI` and random `JWT_SECRET` in the root `.env`. The beginner Atlas setup is in the README. Add this optional setting for explicit trusted origins:

```env
ADMIN_ORIGIN=http://localhost:5173,http://localhost:5000
```

The defaults above support the dashboard and Swagger. `CLIENT_URL` still configures customer frontend origins; a customer origin is not automatically trusted for admin operations. Use exact scheme/host/port values without trailing slashes. Keep `localhost` consistent; `127.0.0.1` is a different origin. Do not use wildcard origins.

Create the first admin **yourself** in a local terminal:

```powershell
npm run admin:create
```

The command prompts for email, a hidden password, password confirmation and a display name for a new account. Passwords require at least 8 characters, at most 72 UTF-8 bytes. There is no default password and no secret command-line argument. If the email already exists, you must confirm promotion and password reset. This command only updates that account, hashes the new password and revokes previous admin sessions. It never deletes users. Exit with Ctrl+C to cancel.

### Reset a forgotten admin password

For an **existing administrator**, open PowerShell in the Modimal project root and run:

```powershell
npm run admin:reset-password
```

If `node --version` shows the older system Node 22.12.0, this checkout already contains a compatible runtime. Select it for the current PowerShell session before running the command:

```powershell
$env:Path = "$PWD\.cache\runtime\node-v26.13.1-win-x64;$env:Path"
npm run admin:reset-password
```

The root `.env` must contain the existing database's `MONGO_URI`. Use an interactive terminal; do not pass passwords as arguments, environment variables, redirected input, or in this chat. The reset command does not require changing `JWT_SECRET` or running the API server.

1. Enter the existing admin email. Email matching ignores surrounding whitespace and case.
2. Enter a new password: at least 8 characters and at most 72 UTF-8 bytes, using the same validation as registration/admin creation. Spaces in passwords are preserved.
3. Confirm the password. Both password prompts are fully hidden, with no visibility toggle or displayed characters.
4. After the success message, sign in to the dashboard with that email and the new password. Other devices must sign in again too.

The command uses the existing `bcryptjs` implementation with cost 12. It atomically changes only the matching admin's password hash, session version, and modification timestamp. It never creates users, promotes customers, changes roles/permissions, modifies product data, initializes indexes, or executes seed scripts. Missing emails and customer accounts fail without writes. Invalid email/password input, mismatched confirmation, and Ctrl+C at a prompt stop before a database connection or reset. Success exits with code 0; failures/cancellation exit with code 1. Database errors are sanitized. If a connection fails during the write, its outcome can be uncertain; verify by signing in or rerun the reset.

Admin cookies and storefront bearer tokens for the specified account are revoked on their next request by incrementing the existing `adminSessionVersion`. New storefront JWTs include this version; older JWTs without it are treated as version zero, preserving untouched accounts. Admin logout and `admin:create` password updates also increment that counter, so they revoke that account's bearer tokens as well. Other accounts' sessions remain valid. No stored plaintext password, password file, or global JWT-secret rotation is involved.

`admin:create` retains its broader account creation/promotion behavior. Use `admin:reset-password` for password-only recovery of an existing admin.

Start two terminals:

```powershell
# Terminal 1 — project root
npm run dev
```

```powershell
# Terminal 2 — project root
cd admin
npm run dev
```

Open [Admin](http://localhost:5173), [Backend products](http://localhost:5000/api/products), and [Swagger](http://localhost:5000/api/docs). Vite forwards `/api` and `/images` to Express on port 5000. The browser never connects directly to MongoDB.

If you intentionally change the backend port, set `API_PROXY_TARGET` before starting Vite:

```powershell
$env:API_PROXY_TARGET = 'http://127.0.0.1:5002'
npm run dev --prefix admin
```

After using a custom target, clear it before the next normal development session: `Remove-Item Env:API_PROXY_TARGET`.

## Login and session security

Enter the email and password created by the CLI. The backend verifies the current user's `admin` role on every admin request. Public registration always creates a customer and rejects a supplied role. Customer Bearer tokens cannot access admin routes.

Admin authentication uses signed cookies backed by persistent MongoDB `adminsessions` records. Development defaults to a 365-day idle lifetime and a 730-day absolute maximum; production defaults independently to 7 idle days and 30 absolute days. Activity renews cookies when less than half the idle lifetime remains, without crossing the absolute deadline. Keep the existing root `.env` signing secret stable across backend restarts. See [configuration, architecture and verification](PERSISTENT_SESSIONS_COLOR_PRODUCTS.md).

Cookies are path-scoped, HttpOnly and SameSite=Strict; production also requires Secure/HTTPS. JWTs never enter localStorage/sessionStorage or frontend responses. The frontend restores `/auth/me` on startup, checks periodically and on focus/reconnection, and retries transient verification failures after 1, 2 and 4 seconds. It preserves open forms during background failures and offers manual retry after the bounded retries stop. Only an actual HTTP 401 clears authentication. The frontend retains the session-bound CSRF value in memory; the existing custom login header, CSRF checks and allowed-origin policy still apply. Every backend request verifies both the stored session and the current account; unavailable verification never grants backend access.

Expired/revoked sessions return 401 and redirect to login. A valid session without the admin role returns 403. Logout increments the account's version, deletes its server-side admin sessions, and clears the cookie. Password resets revoke existing sessions through the same version check. Setting `isActive: false` through the User model revokes sessions and prevents login; reactivation does not revive those sessions. Administrative raw database updates must increment `adminSessionVersion` when deactivating an account, because raw driver writes bypass Mongoose hooks. Admin login retains its rate limit of 20 attempts per IP per 15 minutes.

## Independent color products

Create once with multiple colors to generate one real Product document per color, named `{base name} - {color name}`. Every document has its own MongoDB ID, URL, gallery, category, price, stock and other editable data. The admin table lists individual documents, with individual pagination and filters; it never collapses families into one row.

Edit opens only the selected product. No fields propagate to siblings. The edit form contains only its own color/gallery and links to related products. Use **Add related color** explicitly to create one new sibling; this copies the selected product's current information once, starts new stock at zero, and does not change existing documents. Duplicate copies only the selected product into a new one-color family with zero stock.

Deleting archives only the selected product and preserves its ID, references and images. Active color alternatives are derived from sibling documents at read time, so their names, HEX values, IDs, product URLs and galleries stay current without writes to other products. Archived alternatives are excluded. Initial shared stock is allocated only to the selected main color; it is never multiplied across siblings.

Existing embedded multi-color records require the explicitly approved migration. Editing or reading them does not silently generate documents or discard their unconverted galleries. See the [current inspection, migration plan, API examples and verification report](INDEPENDENT_COLOR_PRODUCTS.md). Authentication is unchanged by this correction.

## Start with an empty catalog

Point `MONGO_URI` to a **new database name** in your own Atlas cluster, such as `modimal_catalog`, then run `npm run admin:create` and start both apps. Do **not** run seed. Create your catalog through the UI. Existing databases are never cleared or migrated destructively.

`npm run seed` remains explicitly opt-in. It upserts the JSON dataset and may overwrite matching product IDs or taxonomy slugs, including matching records edited manually. It never deletes unrelated records or users. Do not rerun it on a manually curated catalog unless you intend those updates. Installation, admin login and server startup never seed.

The optional product JSON now references your updated category/collection slugs (`blouses-and-top`, `dresses-and-jumpsuits`, `pullovers`, `new-in`, `best-seller`, `occasion-wear`). The existing product IDs and original placeholder image files are retained. Your supplied taxonomy JSON refers to PNG files that are not present in `public/images`; no replacement imagery was invented. Upload or replace those category/collection/day images in the admin UI. This does not prevent starting with an empty catalog.

## Create a category

1. Open Categories, choose Add category.
2. Enter name and description. The name generates a lowercase slug, which you can edit.
3. Drop/select a PNG, JPEG or WebP, or choose an existing managed upload in Media library. The image is optional.
4. Save. The list shows the actual product count; clicking it opens the filtered product table.
5. Edit changes metadata and imagery. Delete asks for confirmation and the server refuses if products still reference the category.

A slug assigned to products cannot be changed. Move those products to another category first, then rename or delete the unused category. This deliberately avoids partial reference migrations.

## Create a collection and manage Modiweek

Collections have separate **image** and **headerImage** fields. Add both independently; previews show the saved selection. Slugs are generated from names and remain editable until referenced.

For Modiweek, create a collection with slug **`modiweek`**. Add nested day items such as Sunday (`sunday`) and Monday (`monday`). Each day has its own name, slug, image and header image. Add/remove rows and use the up/down arrows to reorder them, then save. These are embedded collection items, not another MongoDB collection. Nested day slugs must be unique within the collection.

In the product editor select the Modiweek parent collection, then select one or more days. The API refuses nonexistent days or day assignments without that parent. An assigned day slug cannot be renamed or removed; first edit products to unassign/reassign that day. Names, images and ordering can still change. An assigned collection cannot be deleted or have its slug changed. Products can belong to several collections at once.

To see a collection's products, click its product count in the collection table. Public collection detail responses include header images, embedded day items, and their current products.

## Create, edit and duplicate products

1. Create at least one category and collection first.
2. Open Products → Add product. MongoDB assigns the primary `_id` automatically when you save. Editing displays that ID read-only; there is no custom ID input or `MOD-...` generation. The slug stays editable for SEO URLs.
3. Enter name, editable slug, description, USD price and full product details. Use up to two price decimals.
4. Select the MongoDB-backed category dropdown and searchable collection checkboxes. There are no hardcoded category/collection options. For Modiweek, select its days below.
5. Add multiple images through drag-and-drop, file picker or media library. The first image is primary; use the star or left/right arrows to reorder. Removing an image here removes the reference from this product; it does not delete the file.
6. Add named colors with a visual color picker and editable hex value. Add/remove color rows. Choose sizes or add a custom size.
7. Enter stock quantity, availability, fitting, care instructions, Product Details, individual detail entries and shipping/returns text. Include material information in Product Details when appropriate; the separate Material input is retired.
8. Toggle New arrival and Best seller as appropriate; Save product persists everything through Express.

The table supports search, category/collection/stock filters, all existing sort modes, pagination, editing, duplication and confirmed deletion. Duplicate creates a new stable ID and unique slug, copies product details and shares existing image references. Deleting a product does not delete files.

All forms show validation errors; server-side validation is authoritative. A product requires at least one image, color, size, collection and detail entry. Category, collection, day and image references must actually exist. IDs and slugs have unique database indexes. Product IDs are never silently changed. Avoid navigating away while editing; closing/reloading the tab prompts when a product has unsaved changes.

### Inventory and Best seller rules

Inventory is tracked independently per color-specific Product and is shared across that product's sizes. Quantity must be a nonnegative integer. At zero, availability becomes false automatically. With positive quantity you can deliberately mark a product unavailable. The dashboard shows actual totals and low stock as quantity 1–5; it labels this threshold. Availability charts and category distribution use MongoDB data. “Best sellers” is a merchandising flag count, not sales history; the app does not store real orders or revenue.

The reserved Best Seller collection slug is `best-sellers`, or `best-seller` for your supplied taxonomy. If both exist, `best-sellers` is used when adding membership. An explicit `isBestSeller` value wins: true adds the reserved collection, false removes both reserved aliases. If an API request edits collections without explicitly editing the flag, membership controls the flag. A true flag requires a reserved Best Seller collection to exist. The editor sends its explicit toggle and applies this rule on save.

For compatibility, public `colors` remains an array of names, so existing clients and color filters keep working. The additional `colorOptions` array contains `{ name, hex }`. Existing products without hex metadata open with a neutral gray swatch; replace it with the actual product color. Public responses also add `modiweekDays`; all previous customer response envelopes remain intact.

## Uploads and media library

Use PNG, JPG/JPEG or WebP. Upload up to eight files per request, 5 MB each, and up to 25 million pixels per image. The server decodes and re-encodes actual raster content with Sharp, strips metadata and appended payloads, rejects SVG, invalid/corrupt files and multi-page/animated assets, and never trusts a client filename/MIME type alone. Upload progress includes a validation/saving state after transmission.

Files are stored in `public/images` using exclusive writes and collision-resistant names, for example:

```text
upload-header-sunday-550e8400-e29b-41d4-a716-446655440000.webp
```

A filename hint comes from the slug (`sunday`, `header-sunday`, `header-best-seller`). The actual PNG, JPEG or WebP format determines the stored extension; JPEG/WebP is never silently renamed PNG. URLs remain portable `/images/...` paths. The media library lists managed uploads, displays file size/reference status, previews and opens files, and permits confirmed deletion only when unassigned. The server checks references in products, category images, collection images/headers and nested day images/headers before deleting.

Only files created by the managed upload naming system can be deleted. Existing legacy placeholders are not listed as uploads and cannot be deleted through this API. Image metadata comes from files and live reference checks; there is no images collection. Uploading a file before canceling a form leaves it unassigned, so you can reuse or remove it in Media library.

## Users and Settings

Users shows backend names, emails, roles and registration dates with search/pagination. It never exposes password hashes or session-version fields. No user deletion, password editing or role-promotion UI is implemented; use the dedicated local CLI for administrator creation/promotion.

Settings shows your current safe profile, session expiry and API liveness. Records-per-page is a real browser preference saved in localStorage; it is not a token or server setting. The default is 20, and applies when opening management pages. The connection check calls the actual API. There are no fake revenue figures, placeholder action buttons or simulated dashboard statistics.

## Admin endpoints and API examples

All paths below start with `/api/admin`. Login is the only unauthenticated admin endpoint. Every other route requires the admin session cookie. Every POST/PATCH/DELETE after login also requires CSRF.

| Method             | Path                      | Purpose                                                               |
| ------------------ | ------------------------- | --------------------------------------------------------------------- |
| POST               | `/auth/login`             | Verify admin credentials, set cookie, return safe profile/CSRF/expiry |
| GET                | `/auth/me`                | Restore current session and CSRF token                                |
| POST               | `/auth/logout`            | Revoke all admin sessions for this account                            |
| GET                | `/dashboard/stats`        | Live counts, availability and category distribution                   |
| GET, POST          | `/products`               | Product list/create                                                   |
| GET, PATCH, DELETE | `/products/:id`           | Product detail/update/delete using MongoDB `_id`                      |
| POST               | `/products/:id/duplicate` | Duplicate with new ID/slug                                            |
| GET, POST          | `/categories`             | Category list/create                                                  |
| PATCH, DELETE      | `/categories/:id`         | Update/delete using MongoDB `_id`                                     |
| GET, POST          | `/collections`            | Collection list/create                                                |
| PATCH, DELETE      | `/collections/:id`        | Update/delete including embedded day items                            |
| GET                | `/users`                  | Read-only user list                                                   |
| GET, POST          | `/uploads`                | List/upload managed media                                             |
| DELETE             | `/uploads/:id`            | Delete an unreferenced managed filename                               |

Lists return `{ success, data, pagination }`; taxonomy rows add `productsCount`. General admin lists accept `search`, `page`, `limit` (default 20, maximum 100). Products accept the original public filters and pagination (default 12). Responses never expose passwords. Errors remain `{ success:false, message }`; 409 describes safe deletion/rename/reference conflicts.

From an allowed same-origin browser client:

```javascript
const loginResponse = await fetch("/api/admin/auth/login", {
  method: "POST",
  credentials: "include",
  headers: {
    "Content-Type": "application/json",
    "X-Admin-Request": "modimal-dashboard",
  },
  body: JSON.stringify({ email, password }),
});
const login = await loginResponse.json();
if (!loginResponse.ok) throw new Error(login.message);
const csrfToken = login.data.csrfToken; // memory only
const created = await fetch("/api/admin/categories", {
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
  body: JSON.stringify({
    name: "Blouses & Top",
    description: "Everyday pieces.",
  }),
}).then((r) => r.json());
console.log(created);
```

Public integration stays credential-free:

```javascript
const API = "http://localhost:5000";
const result = await fetch(
  `${API}/api/products?collection=modiweek&day=sunday&color=Sage&size=M`,
).then((r) => r.json());
for (const product of result.data) {
  console.log(
    product._id,
    product.colors,
    product.colorOptions,
    product.modiweekDays,
  );
  console.log(new URL(product.images[0], API).href);
}
```

Swagger documents every admin route and request body. In Swagger, first execute admin login with `X-Admin-Request: modimal-dashboard`; the browser stores its HttpOnly cookie automatically. Copy `data.csrfToken` into the CSRF header field of each write operation. Cookie headers cannot be set manually in browser JavaScript. Use `localhost` consistently and include the Swagger origin in `ADMIN_ORIGIN`. Customer endpoints continue using their existing Bearer token scheme.

## Tests, build and verification

```powershell
npm run check
npm test
npm test --prefix admin
npm run build --prefix admin
npm audit --omit=dev
npm audit --prefix admin --omit=dev
```

Backend tests use private MongoDB Memory Server databases, never `.env`'s Atlas database. New upload tests use an ignored `.cache` image directory and synthetic raster images created only for tests. Existing regression tests now have independent fixtures under `tests/fixtures`; routine edits to optional production JSON no longer alter their expected dataset. The real seed CLI is tested twice against the isolated database. The browser QA harness requires `NODE_ENV=test`, deletes `MONGO_URI` from its environment, starts a temporary database on port 5001 and creates a random temporary admin. It is never part of normal startup, and never exposes default credentials.

Frontend tests use Vitest, Testing Library and mocked API responses to verify authentication, protected routes, expiration, CRUD submissions, conflicts, image editing/upload validation, nested day order and backward-compatible payloads. Backend tests validate real Mongoose persistence, authorization and file handling. Browser QA additionally verified login, actual category creation, product editing, logout, and desktop/mobile layouts against the temporary backend. No deployment was performed and Atlas itself was not tested.

`npm run build --prefix admin` runs TypeScript checking before Vite's production build. Pages are lazy loaded, including Recharts. `admin/dist` is ignored. For a future self-hosted production setup, serve the built SPA behind the same trusted HTTPS origin, route `/api` and `/images` to Express, and configure SPA history fallback for admin paths. Deployment configuration is intentionally not included.

## Operational limits and troubleshooting

- Run **one API process** for this local management system. Catalog writes and media deletion are serialized in-process to avoid delete/reference races. Multiple API instances or writers bypassing this API require shared locking or MongoDB transactions and an appropriate storage design before use.
- Images use local disk. Back up `public/images` together with MongoDB. Local files are not replicated across machines, and the library currently reads/stat-checks managed files on listing; very large libraries need indexed metadata or object storage.
- No real payment provider, order-management UI, sales analytics, stock reservations, user deletion or web-based role escalation are added. Legacy untyped checkout preserves its no-deduction behavior. New typed product/bundle checkout uses server prices, transactional stock deduction and idempotency receipts; see [bundle checkout](BUNDLES.md#checkout-and-idempotency).
- Existing taxonomy PNG paths in your JSON have no corresponding files in the supplied folder; upload those assets yourself through the editor. Existing files are never invented or claimed to be original brand assets.
- A 401 means sign in again; a 403 can mean an invalid admin origin, CSRF token, role or missing login header. Reload to restore the in-memory CSRF token. A 409 means resolve the dependency/slug conflict shown by the server.
- If the admin loads but API calls fail, ensure Express is listening on 5000 and Vite's proxy target is correct. If 5173 is in use, stop that process or deliberately change the Vite port and update `ADMIN_ORIGIN`. Do not mix `localhost` and `127.0.0.1` during login.
- Upload failures: check the 5 MB, eight-file and 25 MP limits, valid PNG/JPEG/WebP encoding, available disk space and write permission to `public/images`. SVG uploads remain forbidden even though pre-existing demo SVG files can still be served.
- API edits not visible in an already-open customer page require that page to refetch; the API has the new data immediately. Dashboard/management queries invalidate after writes; other open browser tabs may need refresh.
- Five low-severity development audit entries trace to Jest's unpatched transitive deepmerge dependency. Production dependency audits are clean. The admin dependency audit is clean. Do not apply `npm audit fix --force` blindly; it proposes incompatible test-runner downgrades.

## Optional Product Details text

The product editor’s Product Details section includes a separate optional **Product Details** multiline textarea, stored as `productDetailsDescription` (string, maximum 5000 characters). It supplies product-specific copy for the storefront’s Product Detail accordion. Admin create/update/detail APIs and public `GET /api/products/:id` support it. On PATCH, omitting it preserves the saved value; an empty string clears it. Existing products require no migration and open with a blank textarea when this field is absent. The `productDetails` / Detail entries array, Fitting, Care Instructions and Shipping & Returns stay separate and functional. The standalone Material input is removed; legacy stored values remain read-only API compatibility data.

## Product Subtitle

Basic information includes an optional **Product Subtitle** text input directly below Product Name and above Product ID / Slug. It stores the separate `subtitle` string (maximum 200 characters), not `description` or `productDetailsDescription`. It is available in admin create/update/duplicate and public/admin listing/detail responses when stored. Omit it on PATCH to preserve the saved value; send an empty string to clear it. Older products require no migration and load with a blank subtitle input.

## Per-color image galleries

The product editor has **Color Variants & Images** with separate galleries, generated color products and independent editing. See [the current implementation report](INDEPENDENT_COLOR_PRODUCTS.md) for the workflow, API examples, compatibility behavior, changed files and verification. New catalogs need no migration. Existing multi-color catalogs have an opt-in dry-run migration; never run seed for this upgrade.

## Primary product identity

Use `product._id` for product links, admin operations and checkout. Existing custom aliases remain readable and are not removed. See [the identification guide and opt-in index migration plan](PRODUCT_IDENTIFIERS.md) for full compatibility and deployment details.
