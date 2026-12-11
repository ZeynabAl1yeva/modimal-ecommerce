# Configurable Node.js DNS for MongoDB Atlas

## Implementation

`src/config/dns.js` uses only `node:dns` and `node:net`. `parseDnsServers` trims a comma-separated list, validates every entry as an IPv4/IPv6 address, and removes duplicates while preserving order. Hostnames, URLs, ports and empty list elements are rejected. An unset/blank value leaves both existing resolvers untouched. There is no automatic public-DNS fallback.

`configureDns` sets **both** the callback resolver (`dns.setServers`) and promise resolver (`dns.promises.setServers`). Node maintains separate configurations; setting only the first does not configure MongoDB's promise-based SRV/TXT queries. Existing matching settings are not reapplied on repeated connections. Validation completes before either resolver changes; application failure restores previous settings. Changing/removing the environment variable requires restarting the Node process.

Structured logs emit `dns.configured`, `dnsMode: system` or `dnsMode: custom`, and only validated custom DNS IP addresses. Invalid configuration emits `dns.configuration_invalid` / `DNS_CONFIGURATION_INVALID` and stops before a connection. Raw configuration values, database URIs, credentials and JWT secrets are not printed.

This is process-local configuration. It requires no Windows settings change or administrator privileges. It configures Node resolve APIs, including Atlas SRV/TXT, rather than OS-backed `dns.lookup`. MongoDB TLS verification and dynamic discovery remain enabled. Use DNS servers that are reachable and permitted on your network.

## Entry points

| Entry point                              | Integration                                                                                |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| `src/server.js`                          | After dotenv loading, before environment validation and connection                         |
| `src/config/database.js`                 | Guard before every shared Mongoose connection; also covers future callers                  |
| `scripts/seed.js`                        | Existing dotenv + shared connector; no seed behavior changed                               |
| `scripts/create-admin.js`                | Existing dotenv + shared connector                                                         |
| `scripts/reset-admin-password.js`        | Existing dotenv + shared connector                                                         |
| `scripts/diagnose-database.js`           | After dotenv, before SRV diagnostic and native MongoClient construction                    |
| `scripts/migrate-color-products.js`      | After dotenv, before direct Mongoose connection; indexing protections retained             |
| `scripts/migrate-product-identifiers.js` | After dotenv, before native MongoClient construction                                       |
| `scripts/bundle-indexes.js`              | Apply branch only, after dotenv and before direct connection; dry-run still never connects |
| `scripts/qa-preview.js`                  | Existing environment loading and shared connector; isolated QA database only               |

The diagnostic also now sets a failing exit status if its SRV stage fails.

## Modified files

- `src/config/dns.js`: reusable parser/configuration utility (new).
- `src/config/database.js`, `src/server.js`: central connection guard and early startup setup, with clear safe validation errors.
- `src/utils/logger.js`: allowlisted DNS log fields.
- `scripts/diagnose-database.js`, `scripts/migrate-color-products.js`, `scripts/migrate-product-identifiers.js`, `scripts/bundle-indexes.js`: direct-connection entry-point integration.
- `tests/dns.test.js`: parser, callback/promise configuration, defaults, idempotence, rollback, safe logging, connection order and executable-entry-point regression tests (new).
- `.env.example`, `README.md`, `STUDENT_API_GUIDE_AZ.md`: optional configuration and setup instructions.
- `docs/DNS_CONFIGURATION.md`: this implementation and verification report (new).

## Exact student commands

Use a Node version supported by `package.json`: `^22.22.2`, `^24.15.0`, or `>=26.0.0`. Open PowerShell in the existing project:

```powershell
Set-Location -LiteralPath 'C:\Users\Asus\OneDrive - Azerbaijan University LLC\Рабочий стол\Modimal'
node --version
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Keep all existing settings. Add/uncomment this line in the **backend** `.env`, save and close the editor:

```env
DNS_SERVERS=8.8.8.8,8.8.4.4
```

If dependencies are not yet installed, run `npm ci`. Stop the previous backend process with Ctrl+C, then run:

```powershell
npm run db:diagnose -- --tls
npm run dev
```

Run the second command after diagnostics completes successfully. The diagnostic performs TLS/ping/read checks only. For production startup, use `npm start` instead of `npm run dev`.

For a one-session check without editing `.env`:

```powershell
$env:DNS_SERVERS = "8.8.8.8,8.8.4.4"
npm run db:diagnose -- --tls
Remove-Item Env:DNS_SERVERS
```

PowerShell environment variables override dotenv values. To return to system DNS, remove/blank the `.env` entry, remove any shell `DNS_SERVERS` override, and restart. Do not run seed or migration scripts to fix DNS.

## Verification

Verified with Node v26.13.1. Tests use isolated local MongoDB instances and synthetic DNS settings; no live Atlas diagnostic, seed or migration is executed during implementation. Existing database records, TLS settings, API endpoints, admin/authentication and media behavior are preserved. No dependencies were added and the real `.env` was not edited.

```powershell
npm test
npm run test:admin
npm run admin:build
```

### Backend tests

`npm test`: **PASS — 391 tests, 12 suites**, including 25 new DNS tests. These cover resolver defaults, IPv4/IPv6 parsing, duplicate removal, invalid input, both resolver APIs, idempotence, rollback, redaction, connection ordering and all direct executable connection paths.

### Admin tests

`npm run test:admin`: **PASS — 106 tests, 2 test files**.

### Frontend type check and production build

`npm run admin:build`: **PASS — TypeScript (`tsc -b`) and Vite production build**.

### Syntax and API specification

JavaScript syntax (`node --check`): **PASS — 86 files** across `src`, `scripts`, `tests`. `SwaggerParser.validate("docs/openapi.yaml")`: **PASS**. `git diff --check`: **PASS**.

Live Atlas connectivity is not asserted by these tests; students can verify their own configured resolver and credentials using the read-only diagnostic command above.
