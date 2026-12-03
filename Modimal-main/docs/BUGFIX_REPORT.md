# Modimal failure investigation and fixes

Date: 14 November 2026. All changes are confined to the Modimal repository. No Atlas data, credentials, TLS trust settings, IP access rules or cluster configuration were changed. No production-like seed or migration was run. `.env` was read only by the application/diagnostic process, never printed or modified.

## Final status

- **Fixed and verified:** invalid `/products/undefined` requests; database-outage 500 classification; readiness checks; safe logging and request IDs; bounded retries/cancellation; recoverable session-restoration errors. Verified against isolated MongoDB and automated React DOM tests.
- **Fixed but not live end-to-end verified:** authenticated admin HTTP requests and storefront/admin use through the affected Atlas connection. The final Atlas connection was blocked by TLS. No claim is made that the live dashboard is healthy until that external failure clears and the backend is restarted with the changes.
- **Still unresolved externally:** intermittent verified TLS negotiation to Atlas shards. The final diagnostic failed on all three shards with `ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR`.

## Confirmed root causes and evidence

### 1. New-product Retry manually ran a disabled detail query

`admin/src/pages/ProductEditor.tsx:20` now explicitly receives create/edit mode from the routes. The old code used `creating = !id`, `queryFn: () => api('/products/' + id)`, and `enabled: !creating`. However, its error-state retry callback unconditionally invoked `product.refetch()`. Manual refetch can execute a query disabled with `enabled:false` ([TanStack documentation](https://tanstack.com/query/latest/docs/framework/react/guides/disabling-queries)). A taxonomy failure on `/products/new` exposed that retry button and generated `/products/undefined`.

A regression test was added **before the fix**, reproduced the actual unwanted request, and failed (`expected true to be false`). It now passes. The fix uses explicit create/edit route modes, a validated product ID, `skipToken` for the absent query, a guarded retry callback, a safe detail-path builder, and a central client rejection of `undefined`, `null` and `new` product detail paths. The create and edit forms have distinct route keys so cached edit state does not initialize a new product.

Relevant current code: `admin/src/pages/ProductEditor.tsx:30` and `:108`, `admin/src/App.tsx`, `admin/src/utils/productRoute.ts`, `admin/src/services/api.ts`.

### 2. Shared admin authentication failed before the four controllers

All affected routes use `requireAdmin`, which verifies the cookie and then performs `User.findById(...).select('+adminSessionVersion')`. That read uses the `users.findOne()` collection operation. With an unavailable connection, original default model buffering delayed the operation, and the original error middleware classified the failure as HTTP 500 with a generic message and no diagnostic logging.

A controlled local reproduction of the original code, with the buffering timeout shortened to 25 ms, returned the reported **500 / Internal server error** for all four exact paths. Each captured exception was:

```text
MongooseError: Operation `users.findOne()` buffering timed out after 25ms
```

This demonstrates the common failure path; it does not invent the exact exception from yesterday's unlogged requests. Actual live connection diagnostics separately captured `MongoNetworkError` with nested `ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR`. The old middleware would also classify those network exceptions as 500.

The stats/product/taxonomy controllers were traced. They all ultimately use MongoDB counts/finds/aggregation. No schema/filter exception was found in their successful isolated execution. Their business rules and queries were preserved.

### 3. Startup waited for MongoDB, but runtime readiness was missing

The original server already awaited `connectDatabase()` before calling `listen()`. **Express accepting requests before the initial connection was not confirmed as a bug.** The gap was after initial startup: the process continued accepting database-backed requests during connection loss, `/api/health` only reported process liveness, default model buffering hid the state, and MongoDB errors were not distinguished from coding errors.

`src/config/database.js:32` now performs connect plus an authenticated ping before startup can proceed. Server startup uses at most three attempts, 5-second connection/server-selection and pool-wait bounds, and 15-second socket timeouts. Authentication failures are not deliberately retried as transient networking errors. Lifecycle events and failures are handled with credential-free structured logs.

Model-level `bufferCommands:false` prevents business operations from accumulating while disconnected. Connection-level initialization buffering is intentionally retained so Mongoose can initialize models safely before opening the connection.

`src/config/database.js:81` and the database middleware check connection state and a shared, briefly cached ping before database-backed routes. Concurrent checks share one probe. Query failures invalidate the cached readiness result. `/api/ready` forces a readiness probe; `/api/health` keeps its original liveness contract. MongoDB's normal connected-client recovery is retained; there is no unbounded application reconnect loop.

### 4. Error visibility and frontend recovery were incomplete

The original error middleware concealed all database failures as 500 and logged no cause. The session provider swallowed every `/auth/me` error, so a 503/network outage could look like a logged-out user. Query retries were already bounded to one retry; **no existing infinite timer loop was found**. However, that generic retry also retried API errors, and page queries did not consume cancellation signals.

The fix adds:

- 503 database-availability/access errors with stable codes, `Retry-After: 3`, a UUID request ID in JSON and `X-Request-ID`.
- Genuine unexpected exceptions remain 500 / `INTERNAL_ERROR`; validation, duplicate-record, cookie, role and CSRF behavior remains protected.
- Whitelisted JSON logging: event, status, code, request ID and error names/codes/signals. No raw exception message/stack, URI, body, cookie, authorization header, username or password is logged.
- One automatic retry only for uncanceled transport failures. HTTP errors, including 503, require deliberate user retry; retry-on-mount, focus and reconnect amplification is disabled.
- AbortSignal propagation for page queries, taxonomy pagination, session restoration and media-library reads. No automatic retry of mutations.
- A visible recoverable session-restoration error instead of silently converting a database outage into logout. Actual 401 still clears the session; 503 does not weaken authorization or cookie/CSRF rules.
- Request identifiers in frontend API error messages, where supplied by Express.

## Live Atlas diagnostics: what is and is not established

The checked URI points to the named cluster, includes credentials, but has no explicit database path. The MongoDB driver's selected database therefore defaults to **`test`**. That selection was preserved; switching to `modimal` automatically could hide the user's existing data. An early read-only diagnostic successfully authenticated, pinged, and counted the existing `products`, `categories`, `collections` and `users` collections. Thus the supplied credentials and selected database worked at that moment. No records or credential values were printed.

Subsequent results were inconsistent:

- Verified TLS/SNI under Node 26.13.1: shard `00-00` initially passed TLS 1.3 with `authorized:true`; `00-01` and `00-02` returned internal TLS alerts.
- Verified TLS/SNI under Node 22.12.0: shards `00-00` and `00-02` passed; `00-01` returned the same TLS alert. A Mongoose connection attempt then failed.
- Final supported-runtime diagnostic: all three shard TLS handshakes failed with `ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR`; authenticated ping/read verification could not complete on that final attempt.

These observations distinguish intermittent TLS negotiation from a proven password, DNS or plain TCP failure. They do **not** establish whether Atlas itself or an intermediary on the route generated the alert. Atlas project/network/cluster event logs and the external network/security path remain outside this repository investigation. No workaround disabled certificate/hostname verification, changed TLS protocols, removed authentication or broadened Atlas IP access.

Versions inspected: Mongoose 8.24.9 and MongoDB Node driver 6.20.0. Automated tests/builds used Node 26.13.1 / OpenSSL 3.5.9. The default shell Node is 22.12.0, below this project's declared supported engine range (`^22.22.2 || ^24.15.0 || >=26.0.0`). Use a declared supported runtime; however, TLS alerts occurred under both tested runtimes, so the old runtime is **not established as the sole TLS cause**. No dependency upgrade or downgrade was used as a speculative network fix.

There is no usable project Git history in this execution context. The existing files were inspected directly, and the known previous change (the optional product details description) does not participate in authentication, connection setup or these count/read queries.

## Verification

| Check                                                                    | Result                                                                                                          |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Reproduce original invalid new-product retry                             | FAIL before fix; PASS after fix                                                                                 |
| Reproduce original disconnected 500 responses on all four reported paths | Confirmed with original code before fix                                                                         |
| Backend suites                                                           | **PASS: 144 tests**, one seed-CLI test excluded                                                                 |
| Frontend suites                                                          | **PASS: 52 tests**                                                                                              |
| TypeScript and Vite production build                                     | **PASS**                                                                                                        |
| JavaScript syntax and OpenAPI validation                                 | **PASS**                                                                                                        |
| Affected four authenticated endpoints with ready isolated MongoDB        | **PASS, HTTP 200**                                                                                              |
| Connection loss on those endpoints                                       | **PASS, HTTP 503; no auth database lookup while disconnected**                                                  |
| Failed readiness probe and mid-request network failures                  | **PASS, 503 with safe code/request ID**                                                                         |
| Unexpected controller programming error                                  | **PASS, remains 500**                                                                                           |
| Reconnection without restarting Express                                  | **PASS** against isolated MongoDB                                                                               |
| Bounded failed startup / no premature HTTP listening                     | **PASS**, three attempts then process exit                                                                      |
| Overview, Products, Categories, Collections, New Product Editor          | **PASS** automated DOM tests for normal flows and recoverable outage states                                     |
| New-product retry / invalid edit URL                                     | **PASS**, no `/products/undefined` request                                                                      |
| Auth cookies, roles, CSRF and existing catalog/customer functionality    | **PASS** existing regression suites                                                                             |
| Final live Atlas TLS / authenticated ping                                | **FAIL: TLS internal alerts; unresolved external issue**                                                        |
| Fully authenticated live admin HTTP/browser flow                         | **Not performed against Atlas**, due to unstable TLS; no live login bypass or synthetic Atlas admin was created |

The prior `npm run check` seed-data validation issue (four optional JSON product reference mismatches) is unrelated and was not altered. Syntax/OpenAPI checks were run independently so no seed-data mutation was needed. Isolated tests populate only their private disposable databases; the existing seed CLI test was excluded to honor the earlier instruction not to execute seed scripts.

## Every changed/created file

Paths below are relative to the existing Modimal repository.

| File                                    | Change                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `src/config/database.js`                | Verified connection startup, bounded attempts/timeouts, lifecycle logs, readiness probe sharing/cache/invalidation |
| `src/server.js`                         | Bounded initial connection attempts and safe actionable startup diagnostics; still listens only after readiness    |
| `src/app.js`                            | Request IDs, exposed diagnostic headers, `/api/ready`, database guard before database-backed routes                |
| `src/models/Product.js`                 | Disable operation buffering; no product fields/data changed                                                        |
| `src/models/Category.js`                | Disable operation buffering; no fields/data changed                                                                |
| `src/models/Collection.js`              | Disable operation buffering; no fields/data changed                                                                |
| `src/models/User.js`                    | Disable operation buffering; no credentials/roles/data changed                                                     |
| `src/middleware/databaseMiddleware.js`  | New database readiness guard                                                                                       |
| `src/middleware/requestMiddleware.js`   | New generated request identifiers                                                                                  |
| `src/middleware/errorMiddleware.js`     | Correct 503/500 classification, retry header, safe logging and additive response diagnostics                       |
| `src/utils/databaseErrors.js`           | New narrowly classified availability errors and safe diagnostic summaries                                          |
| `src/utils/logger.js`                   | New allowlisted structured logging                                                                                 |
| `admin/src/App.tsx`                     | Explicit create/edit routes; distinct form instances; session-restoration error state                              |
| `admin/src/pages/ProductEditor.tsx`     | Skip absent detail queries, validate IDs, guard Retry, cancel stale reads                                          |
| `admin/src/utils/productRoute.ts`       | New validated stable-ID URL builder                                                                                |
| `admin/src/services/api.ts`             | Invalid-path guard, AbortSignal support, safe error/request-ID display, bounded/cancelable taxonomy pagination     |
| `admin/src/services/queryClient.ts`     | New explicit bounded transport-only retry policy                                                                   |
| `admin/src/main.tsx`                    | Use the shared query-client policy                                                                                 |
| `admin/src/hooks/useSession.tsx`        | Cancel stale restoration, distinguish outages from 401, allow explicit recovery, preserve cookie/CSRF behavior     |
| `admin/src/pages/Dashboard.tsx`         | Cancel stale stats/recent-product requests                                                                         |
| `admin/src/pages/Products.tsx`          | Cancel stale list/filter/taxonomy requests                                                                         |
| `admin/src/pages/Taxonomies.tsx`        | Cancel stale category/collection requests                                                                          |
| `admin/src/pages/Users.tsx`             | Cancel stale user-search requests                                                                                  |
| `admin/src/pages/Media.tsx`             | Cancel stale media-library requests                                                                                |
| `admin/src/pages/Settings.tsx`          | Report actual database readiness rather than liveness alone; cancel stale probe                                    |
| `admin/src/components/ImageEditor.tsx`  | Cancel stale media-picker reads                                                                                    |
| `tests/database-outage.test.js`         | New outage, safe-logging, shared-probe, recovery and startup regression coverage                                   |
| `admin/src/test/admin.test.tsx`         | Reproduced/fixed undefined-ID retry; page/session outage recovery and invalid-edit tests                           |
| `admin/src/test/request-safety.test.ts` | New retry limits, cancellation, path, pagination and request-ID tests                                              |
| `scripts/diagnose-database.js`          | New reusable read-only TLS/ping/collection-permission diagnostic; no model imports or writes                       |
| `scripts/update-admin-docs.js`          | Readiness and additive 503/error-code/request-ID documentation generation                                          |
| `docs/openapi.yaml`                     | Generated documentation of readiness and error contracts                                                           |
| `package.json`                          | Add `npm run db:diagnose`; no dependency changes                                                                   |
| `README.md`                             | Link to this investigation and operator commands                                                                   |
| `docs/BUGFIX_REPORT.md`                 | This root-cause, verification and file-by-file report                                                              |

Ignored `.cache/bugfix` contains only scratch reproductions and sanitized diagnostic/test output. No credentials were written there. Existing `.env`, optional catalog JSON, uploaded images, admin credentials, collections and records were not modified by this task.

## Minimum remaining local diagnostics

Restart the backend with the code changes using a supported Node LTS, then run from the project root:

```powershell
node --version
npm run db:diagnose -- --tls
Invoke-RestMethod http://localhost:5000/api/ready
```

The diagnostic uses the existing private `.env` internally, verifies certificates and SNI, performs authenticated ping plus projected read-only permission checks, and prints only stage/host/status/error metadata. `/api/ready` returns 200 when the database can answer, 503 otherwise. Match a dashboard request's request ID with the structured backend log.

If the same TLS alert persists, investigate the **specific failing shard handshakes** using Atlas cluster/network events and the trusted network/security path. Confirm the current exact client IP against the existing Atlas access list and compare the same command on an authorized trusted network if needed. Do not change passwords, DNS, TLS validation or allow all IPs without evidence. Only the owner can establish whether the intended database is the existing default `test` or a different explicit database name; no automatic switch was made.

Reference documentation: [MongoDB driver connection troubleshooting](https://www.mongodb.com/docs/drivers/node/current/connect/connection-troubleshooting/), [Mongoose connection buffering/timeouts](https://mongoosejs.com/docs/connections.html), [MongoDB TLS connections](https://www.mongodb.com/docs/drivers/node/current/security/tls/).
