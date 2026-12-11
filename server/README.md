# Modimal Catalog & Administration Platform

A complete JavaScript / Express 5 backend for a women's clothing storefront. Students build their own HTML, CSS and JavaScript frontend. The API uses MongoDB through Mongoose, serves its own images, authenticates users with JWTs, and simulates checkout.

The optional 16 demo products and 32 SVG illustrations are **educational demo data**. Category and collection JSON reflects the supplied taxonomy definitions. They are not verified Modimal merchandise or extracted brand assets. A React admin dashboard is included in `admin/`; no customer storefront, real payment gateway, orders or carts are included.

## Optional Node.js DNS configuration

If Atlas SRV lookup fails in Node with `querySrv ECONNREFUSED` while network connectivity works, add this optional line to the existing backend `.env`, then restart:

```env
DNS_SERVERS=8.8.8.8,8.8.4.4
```

Only comma-separated IPv4/IPv6 addresses are accepted; hostnames and ports are rejected. Unset or blank keeps the default system resolver. Both Node callback and promise DNS resolvers are configured before MongoDB connections, including admin, seed, migration and diagnostic commands. Startup logs show `dns.configured` with `dnsMode: custom` and validated addresses, or `dnsMode: system`. Invalid values stop execution before connecting. This setting affects Node DNS queries (including Atlas SRV/TXT), not OS `dns.lookup` or Windows DNS settings; TLS verification is unchanged. Use DNS servers reachable and permitted on your network.

```powershell
npm run db:diagnose -- --tls
npm run dev
```

No seed or migration command is needed. See [DNS setup and entry-point coverage](docs/DNS_CONFIGURATION.md) and [Azerbaijani student setup](STUDENT_API_GUIDE_AZ.md#atlas-dns).

## Database outages and connection diagnostics

Forgot an existing admin password? Run `npm run admin:reset-password` from the project root in an interactive terminal. Enter the admin email, new hidden password, and hidden confirmation. See [password recovery instructions](docs/ADMIN.md#reset-a-forgotten-admin-password). This resets only that admin and revokes its sessions; it does not create or promote accounts.

See [the full failure investigation and fix report](docs/BUGFIX_REPORT.md) for confirmed causes, file-by-file changes, test results and remaining Atlas TLS issues. Database-backed routes now return HTTP 503 during outages with a safe error code and request ID; `/api/health` remains liveness and `/api/ready` verifies database readiness. Run `npm run db:diagnose -- --tls` for read-only diagnostics without exposing credentials. Use a supported Node LTS and restart the backend after updating.

## Color variants and galleries

Every color is an independent Product document and admin row, named `{base name} - {color name}`. Editing never synchronizes sibling data. Read the [current inspection, migration plan and implementation report](docs/INDEPENDENT_COLOR_PRODUCTS.md). Creation uses transactions; existing embedded catalogs require an explicitly approved migration. Authentication remains persistent and unchanged. No startup migration or seeding runs.

Products now support per-color galleries and a default color in the admin editor. [Read the feature/API compatibility guide](docs/COLOR_VARIANTS.md). Existing shared image URLs are preserved, and both `images` and `productImages` expose the default gallery for older clients.

## Product identifiers

MongoDB `_id` is now the primary product identifier; `slug` supports SEO URLs and existing `MOD-...` aliases remain compatible. New products do not generate custom IDs. [Read the lookup contract and safe index-only migration plan](docs/PRODUCT_IDENTIFIERS.md). If an old non-sparse unique `id` index exists, creation without a legacy alias requires the documented opt-in index update; no product records or IDs need to change.

## Admin dashboard quick start

The project now includes a complete React/TypeScript admin CMS. **[Read the administration guide](docs/ADMIN.md)** for setup, secure account creation, categories, collections/headers, Modiweek days, product editing, uploads, inventory, API examples and troubleshooting.

From the project root:

```powershell
npm ci
npm ci --prefix admin
npm run admin:create
npm run dev
```

In a second terminal run `npm run dev --prefix admin`, then open [Admin](http://localhost:5173). Keep your own Atlas URI and random JWT secret in the root `.env`. The CLI securely prompts for a password; no default admin is seeded. Your existing customer endpoints remain available.

To start empty, use a new database name in your own Atlas URI, create your admin through the CLI, and **skip seed**. No catalog import or database reset happens at startup. Optional `npm run seed` can overwrite records with matching identifiers, so use it deliberately.

Admin sessions use persistent MongoDB-backed HttpOnly cookies and CSRF headers, with independently configurable development and production lifetimes. Default trusted origins are `http://localhost:5173,http://localhost:5000`, configurable with `ADMIN_ORIGIN`. Vite proxies API/image requests. Never put database credentials into the frontend.

Verification commands: `npm test`, `npm test --prefix admin`, `npm run build --prefix admin`, and `npm run check`. See [the administration guide](docs/ADMIN.md#tests-build-and-verification) for test isolation and operational limits.

## 1. Install software and download the project

Install the current [Node.js LTS](https://nodejs.org/en/download) (26.x recommended; .nvmrc selects 26), Git, a code editor, and a browser. MongoDB Atlas supplies the database, so you do not need a local MongoDB installation. Node 26.13.1 was used for verification; compatible older runtimes must satisfy the package engines (22.22.2+ or 24.15.0+ within those LTS lines).

Once your instructor publishes this folder on GitHub, replace the example URL below with that repository's actual URL:

```powershell
git clone https://github.com/YOUR-INSTRUCTOR/modimal.git
cd modimal
npm ci
```

If you already have the folder, open a terminal there and run `npm ci`. `package-lock.json` locks the dependency versions. Do not upload `node_modules`, `.cache` or `.env` to GitHub. `npm install` is also supported when intentionally changing dependencies.

## 2. Create your free MongoDB Atlas database

Each student must use their own Atlas project and credentials.

1. Sign up at [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) and create a project.
2. Create a deployment and select **Free** (formerly **M0**) rather than a paid tier. Choose a provider and region near you. Atlas labels can change; follow the [official free cluster guide](https://www.mongodb.com/docs/atlas/tutorial/deploy-free-tier-cluster/).
3. Under Security / Database Access (or the connection wizard), create a **database user** with a unique username and strong password. This is different from your Atlas website login. Grant read/write access only to the `modimal` database where possible. See [database user setup](https://www.mongodb.com/docs/atlas/tutorial/create-mongodb-user-for-cluster/).
4. Under Security / Network Access, add your **current public IP** to the IP access list. If your network changes, update the entry. Prefer your specific IP over allowing all addresses.
5. Click Connect / Drivers, select Node.js, and copy the `mongodb+srv://` connection string. See the [official connection guide](https://www.mongodb.com/docs/atlas/driver-connection/).
6. Replace the username, password and cluster hostname, and include `/modimal` before the query string. Encode special password characters with `encodeURIComponent`; for example `@` becomes `%40`. Do not paste your credentials into chat, screenshots, source files or GitHub.

Example format, using placeholders only:

```text
mongodb+srv://YOUR_USER:URL_ENCODED_PASSWORD@YOUR_CLUSTER.mongodb.net/modimal?retryWrites=true&w=majority
```

## 3. Configure environment variables

In PowerShell:

```powershell
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

On macOS/Linux use `cp .env.example .env` for the copy command. Open `.env` in your editor, paste your own connection string into `MONGO_URI`, and paste the generated random value into `JWT_SECRET`.

| Variable         | Purpose                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| `PORT`           | HTTP port, default `5000`                                                                            |
| `MONGO_URI`      | Your private Atlas connection string, including database name                                        |
| `JWT_SECRET`     | Random signing secret, minimum 32 characters; the example value is rejected                          |
| `JWT_EXPIRES_IN` | Positive duration such as `7d`, `1h`, or `30m`; default `7d`                                         |
| `CLIENT_URL`     | Exact allowed frontend origin; default `http://localhost:5500`; comma separated for multiple origins |

Example local origins: `CLIENT_URL=http://localhost:5500,http://127.0.0.1:5500`. Scheme, hostname and port must match your frontend. Origin-free tools such as curl and Postman are allowed. A request from an unlisted browser origin gets HTTP 403. CORS does not replace authentication.

Keep `.env` private. `.gitignore` excludes it. The app refuses to start if the database URI or signing secret is missing or malformed.

## 4. Import demo data and start

```powershell
npm run seed
npm run dev
```

The seed script validates every record, category/collection reference and local image path before connecting. It upserts records by product `id` or taxonomy `slug`. Run it repeatedly without duplicates. It skips unchanged records, preserves IDs and timestamps on reruns, and never deletes collections, user accounts or unrelated records. It may update matching seeded records; use it only on your educational database. A seed interrupted during writes may be partial; rerun it to finish.

The terminal prints a count of inserted, updated and unchanged records. Start the normal server with `npm start`; use `npm run dev` for automatic restarts after code edits. Stop with Ctrl+C.

Open:

- [Products](http://localhost:5000/api/products)
- [Interactive Swagger docs](http://localhost:5000/api/docs)
- [Health check](http://localhost:5000/api/health)

The server connects to MongoDB before listening. `/api/health` is process liveness, not a database readiness probe. No real Atlas connection was tested while building this project; you must configure and verify your own.

## 5. API endpoints

| Method | Path                           | Purpose                                                     | JWT |
| ------ | ------------------------------ | ----------------------------------------------------------- | --- |
| GET    | `/api/products`                | Filter, sort and paginate products                          | No  |
| GET    | `/api/products/filters`        | Dynamic contextual product filter options                   | No  |
| GET    | `/api/products/:id`            | Full product using MongoDB `_id` (legacy aliases supported) | No  |
| GET    | `/api/categories`              | List categories                                             | No  |
| GET    | `/api/categories/:category`    | Category slug details and products                          | No  |
| GET    | `/api/collections`             | List collections                                            | No  |
| GET    | `/api/collections/:collection` | Collection slug details and products                        | No  |
| POST   | `/api/auth/register`           | Register and obtain JWT                                     | No  |
| POST   | `/api/auth/login`              | Login and obtain JWT                                        | No  |
| GET    | `/api/auth/me`                 | Current user                                                | Yes |
| POST   | `/api/payment/checkout`        | Simulated payment                                           | Yes |
| GET    | `/api/docs`                    | Swagger UI                                                  | No  |
| GET    | `/api/health`                  | Process liveness                                            | No  |

Errors use `{ "success": false, "message": "..." }`. Missing records return 404; invalid input returns 400; invalid credentials/tokens return 401; duplicate email or insufficient stock returns 409. Login and registration share a limit of 30 attempts per IP per 15 minutes and return 429 after that. Requests larger than 256 KB return 413. Internal errors return a generic message without stack traces or credentials.

### Product filters, sort and pagination

`GET /api/products?category=dresses-and-jumpsuits&color=white&size=M&minPrice=50&maxPrice=150&sort=price_asc&page=1&limit=12&inStock=true`

Combine any of these:

| Query                                          | Accepted value                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- |
| `category`, `collection`                       | One slug or up to 20 comma-separated selections; case insensitive OR               |
| `color`, `size`                                | Main colors/offered sizes; up to 20 comma-separated OR selections                  |
| `day`                                          | Modiweek day slug(s), usually with collection=modiweek                             |
| `scopeCategory`, `scopeCollection`, `scopeDay` | Single fixed landing-page scopes retained in every facet                           |
| `minPrice`, `maxPrice`                         | Current selling USD price from 0 to 100000, at most two decimals; min <= max       |
| `search`                                       | Literal, case insensitive name/description substring; regex characters are escaped |
| `sort`                                         | `price_asc`, `price_desc`, `name_asc`, `name_desc`, `newest` (default), `oldest`   |
| `page`                                         | Integer 1–1000000; default 1                                                       |
| `limit`                                        | Integer 1–100; default 12                                                          |
| `inStock`                                      | `true` or `false`                                                                  |
| `onSale`                                       | `true` for active discounts; `false` for regular/disabled/missing discounts        |

Each query parameter must be a single, nonempty string with at most 200 characters. Multi-selects are comma-separated, trimmed and deduplicated; OR within a type combines with AND across types. Unknown, repeated, nested/operator parameters and invalid values return 400. Sorting uses MongoDB ObjectId as a stable tie breaker. Empty matches have `totalPages: 0`; pages beyond the end return an empty array with the original total. Price filtering/sorting uses backend-calculated `finalPrice` before pagination.

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 0,
    "totalPages": 0,
    "hasNextPage": false,
    "hasPrevPage": false
  }
}
```

Category and collection detail endpoints accept the same filters and pagination. Their data is `{ "category": {...}, "products": [...] }` or `{ "collection": {...}, "products": [...] }`, with top-level pagination. A conflicting query filter returns no products; it cannot change the path's scope. List-all category/collection endpoints return all taxonomy records without pagination.

`GET /api/products/filters` derives colors with names/HEX/counts, sizes, category/collection metadata, Modiweek days, current-price range, availability and sale counts. Each facet excludes only its own selectable filter; fixed scopes remain applied. Selected zero-count options are retained, and metadata conflicts are reported without changing data. See [Client API Guide](CLIENT_API_GUIDE.md) for the full response contract, React/Axios examples and cancellation/debounce patterns, and [filtering implementation report](docs/PRODUCT_FILTERING_REPORT.md) for changes and verification.

### Fetch products with vanilla JavaScript

Run your frontend with a local server such as VS Code Live Server. Set `CLIENT_URL` to its origin.

```javascript
const API = "http://localhost:5000";
const query = new URLSearchParams({
  category: "tops",
  sort: "price_asc",
  limit: "12",
});
const response = await fetch(`${API}/api/products?${query}`);
const result = await response.json();
if (!response.ok) throw new Error(result.message);
for (const product of result.data) {
  const img = document.createElement("img");
  img.src = new URL(product.images[0], API).href;
  img.alt = product.name;
  document.querySelector("#products").append(img);
}
console.log(result.pagination);
```

Images are usable API-relative URLs such as `/images/linen-wrap-top-front.svg`. Resolve them against the API origin (not your frontend's origin). Relative URLs keep the API portable across hostnames and ports. Product details include images, color names, sizes, care instructions, fitting, separate Product Details text/detail entries and shipping text. Material is retired from write APIs/forms; existing stored values remain optional read-only compatibility data. See [Related Products and Material retirement](docs/RELATED_PRODUCTS_MATERIAL.md) for the compact cards, navigation protection and live data audit.

### Register, login and authenticated requests

```javascript
async function api(path, { token, ...options } = {}) {
  const response = await fetch(`http://localhost:5000${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message);
  return result;
}

const registration = await api("/api/auth/register", {
  method: "POST",
  body: JSON.stringify({
    name: "Jane Doe",
    email: "jane@example.com",
    password: "SecurePassword123",
  }),
});
const login = await api("/api/auth/login", {
  method: "POST",
  body: JSON.stringify({
    email: "jane@example.com",
    password: "SecurePassword123",
  }),
});
const token = login.data.token; // keep in memory for this demo
const profile = await api("/api/auth/me", { token });
console.log(profile.data);
```

Name: 2–80 characters. Email is trimmed and lowercased and must be valid. Registration passwords require at least eight characters and at most 72 UTF-8 bytes (bcrypt's limit). Passwords are hashed with bcrypt; hashes never appear in responses. JWTs use HS256 with issuer/audience checks. Missing, expired, modified tokens or tokens for deleted users return 401. There is no refresh token/logout revocation system; discard the in-memory token to log out. Changing the secret invalidates existing tokens.

### Simulated checkout

```javascript
const payment = await api("/api/payment/checkout", {
  method: "POST",
  token,
  body: JSON.stringify({
    items: [{ productId: "507f1f77bcf86cd799439011", quantity: 2 }],
    paymentMethod: "demo",
  }),
});
console.log(payment);
// { success:true, paymentId:'DEMO-...', status:'success', total:130,
//   currency:'USD', message:'Demo payment completed successfully' }
```

The legacy untyped request above remains a simulation without stock deduction or payment records. New typed product/bundle carts use an idempotency key, transactional stock deduction and immutable demo receipts; see [bundle checkout](docs/BUNDLES.md#checkout-and-idempotency). No real payment provider is involved. Never submit card numbers, CVV or banking credentials. Unknown fields (including client prices or card information) are rejected. The server checks the authenticated user, product existence, positive integer quantities, current availability and stock, then calculates USD totals using integer cents and current database prices. Legacy requests contain 1–100 lines; each product's combined quantity must be 1–100. Duplicate lines are aggregated before checking stock. Prices displayed earlier by a frontend may differ from current database prices. `DEMO-*` IDs are random UUIDs.

## 6. Swagger and Postman

At `/api/docs`, expand an endpoint, click Try it out, enter parameters and Execute. Register/login first, copy `data.token`, and click Authorize. Paste the JWT without the `Bearer ` prefix in Swagger's bearer field. Protected endpoints then send it automatically.

The complete OpenAPI 3 specification lives in `docs/openapi.yaml`. Import `docs/modimal.postman_collection.json` into Postman; set `baseUrl`, then copy your login token into the collection's `token` variable.

## 7. Structure and replacing demo assets

```text
data/                 Editable products, categories and collections JSON
public/images/        32 original, labeled demo SVG illustrations
scripts/seed.js       Safe validating, idempotent upsert importer
scripts/check.js      Syntax, seed, image and OpenAPI checks
src/config/           Environment and MongoDB setup
src/models/           Exactly Product, Category, Collection and User
src/controllers/      Product, taxonomy, auth and checkout behavior
src/routes/           REST route registration
src/middleware/       JWT auth, errors and route-not-found handling
src/utils/            Responses, validation and safe product queries
src/app.js            Testable Express app factory
src/server.js         Startup and graceful shutdown
tests/api.test.js    Isolated Jest/Supertest integration tests
docs/                OpenAPI and Postman collection
```

Products embed color names, sizes, image paths and detail strings; category/collection relationships use slugs. Core collections are `products`, `categories`, `collections`, and `users`; persistent admin authentication uses `adminsessions`. Bundle setup adds `bundles` and `checkoutreceipts` through the explicit index setup command, without modifying existing records. MongoDB `_id` is primary; preserved legacy aliases use a partial unique index; category/collection/product slugs and user email also have unique indexes. `isNew` is the required merchandising flag; Mongoose uses its internal `$isNew` document state. Read APIs use lean objects and aggregation.

To replace a demo asset, add your own licensed image in `public/images/` using a lowercase descriptive filename with hyphens and `.svg`, `.webp`, `.jpg` or `.png`. Update that product's `images` array in `data/products.json` to `/images/your-filename.webp`, then rerun `npm run seed`. Keep at least one image per product; the shipped data includes two. No absolute filesystem paths or remote image hosts are needed.

Keep product IDs stable. If you introduce categories or collections, add their slugs to the corresponding JSON before referencing them in products. Set `inStock` false when stockQuantity is zero; positive stock may be manually marked unavailable. Prices use at most two decimals. Seed updates matching records but does not remove records omitted from JSON.

Percentage discounts are managed in the existing admin product editor. `price` remains the original price; API `finalPrice` is the actual selling price used at checkout. See [Product discounts](docs/PRODUCT_DISCOUNTS.md) for schema changes, examples, independent-color behavior, migration requirements and test results.

## 8. Tests and local verification

MP4 media upload, explicit publication, protected previews and browser Range/HEAD delivery are documented in [Video media](docs/VIDEO_MEDIA.md). Default video limit is 50 MB via `MAX_VIDEO_SIZE_MB`; persistent storage defaults to `storage/videos`. See the Azerbaijani [video integration examples](STUDENT_API_GUIDE_AZ.md#videos). Existing image fields and upload behavior remain separate.

Dedicated Bundle management and bidirectional product membership are described in [Bundles](docs/BUNDLES.md), including pricing, inventory-safe typed checkout, new endpoints, integration examples and the explicit index setup dry run. The existing `bundles` Collection taxonomy is preserved.

```powershell
npm run check
npm test
npm audit --omit=dev
```

Jest and Supertest exercise actual HTTP routes and real Mongoose queries against **mongodb-memory-server**, a private temporary MongoDB process. Tests never read your `MONGO_URI` or modify Atlas. The first test run downloads a MongoDB executable into ignored `.cache/mongodb` (Windows download can be large); internet access is needed once. Its temporary database is cleaned up after the run. `.cache` is disposable and must not be committed. ES module Jest uses Node's VM modules flag; an experimental warning can appear.

Tests cover listing/details, every filter, combined filters, sorting, pagination, literal regex search, unsafe query rejection, categories/collections, registration/login, duplicate email, hashing, JWT expiry/issuer/audience, protected routes, checkout validation and totals, insufficient stock, duplicate line aggregation, seed idempotency/preservation, CORS, security headers, Swagger and rate limiting. `npm run check` validates JavaScript syntax, complete seed references, local assets and OpenAPI.

The final audit found zero production vulnerabilities. Five low-severity development dependency audit entries trace to Jest’s transitive deepmerge 4.3.1; no patched deepmerge release was available in the registry at verification. These affect test tooling, which does not run in the API server. Review updates before distributing new versions. Glob and minimatch overrides select patched versions and are covered by the test run.

Dependency versions are pinned through the lockfile. Runtime dependencies should be audited separately from development-only tooling. This educational app has no email verification, password reset, persistent orders, real payment, token refresh or stock reservations. In-memory rate limiting is intended for one local server process. Before a real deployment, add operational logging/monitoring, HTTPS, distributed limits and the business capabilities your deployment requires. No deployment is included.

## 9. Troubleshooting

| Symptom                             | What to check                                                                                                                      |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `Set MONGO_URI...`                  | Create `.env` in the project root; copy your Atlas Drivers string and include `/modimal`                                           |
| Startup/seed connection failure     | Correct database username/password, URL encoding, current IP in Atlas access list, running cluster, DNS/network access             |
| `Set JWT_SECRET...`                 | Generate a random secret; replace the template; use at least 32 characters                                                         |
| Empty product results               | Run `npm run seed` against the same database used by the server; remove restrictive filters                                        |
| Browser CORS 403                    | Exact frontend origin in `CLIENT_URL`; restart server after editing `.env`                                                         |
| Images 404                          | Resolve image paths against API origin; ensure file and JSON path match; run `npm run check`                                       |
| 400                                 | Read JSON `message`; check field names, integer quantity, filter ranges and password length                                        |
| 401                                 | Login again and send `Authorization: Bearer <token>`; verify same signing secret                                                   |
| 409 registration                    | Email already exists; login instead                                                                                                |
| 409 checkout                        | Product unavailable or combined requested quantity exceeds stock                                                                   |
| 429                                 | Wait 15 minutes after too many auth attempts                                                                                       |
| `EADDRINUSE`                        | Stop the server already using port 5000, or set another `PORT` and update frontend API URL                                         |
| First tests cannot download MongoDB | Check internet/proxy/firewall access to MongoDB downloads; rerun; no Atlas connection is required                                  |
| `npm ci` dependency mismatch        | Use the checked-in package and lockfile together; run `npm install` after intentional package changes                              |
| Sandbox EPERM during npm            | In a restricted environment, set npm cache to a permitted project directory: `$env:npm_config_cache = Join-Path $PWD '.cache/npm'` |

No real credentials or `.env` file are distributed. Before publishing, review only project source, data, assets, tests, docs, `.env.example`, `.gitignore`, `.nvmrc`, package files and license. Do not add `.cache` or `node_modules` with a forced Git add.
