# MediSync2 — Phase 2B Report (Automated Backend Testing)

**Phase:** 2B — automated backend test suite for `CE2/`
**Target:** `CE2/` only
**Status:** ✅ Complete — 64/64 API tests pass against an isolated in-memory database; 39/39 smoke checks pass
**Stopped at:** end of Phase 2B. Nothing committed or pushed. Phase 2C not started.

---

## A. Files created / modified

### Created

| File | Purpose |
|---|---|
| `CE2/app.js` | Express **app factory** (`createApp`). Owns all middleware, CORS, helmet, health routes, `/api` routes and error handlers. No dotenv, no DB connection, no listener — importing it has no side effects. |
| `CE2/tests/helpers/test-db.js` | Starts/stops `mongodb-memory-server`, connects Mongoose to the ephemeral instance, clears collections, and refuses any non-local URI. |
| `CE2/tests/helpers/test-app.js` | Builds apps for a given config, generates a per-process `JWT_SECRET`, resets rate-limit counters between tests, small signup/medication payload helpers. |
| `CE2/tests/auth.test.js` | 22 tests: signup, duplicates, password policy, login, JWT validation, `/me`. |
| `CE2/tests/medications.test.js` | 24 tests: CRUD, computed dose times, validation, mass assignment, ownership isolation, route/body errors. |
| `CE2/tests/security.test.js` | 10 tests: helmet headers, CORS allow/deny, error disclosure dev vs production, `413`. |
| `CE2/tests/rate-limit.test.js` | 8 tests: login/signup limits, `429` envelope, limiter scope. |
| `PHASE-2B-REPORT.md` | This report. |

### Modified

| File | Change |
|---|---|
| `CE2/server.js` | Now only startup: `dotenv`, `createApp()`, DB connection, `app.listen`, `process.exit(1)` on DB failure. Listening is guarded by `require.main === module`, so requiring the module no longer opens a port. Still exports the app, plus `start` and `createApp`. |
| `CE2/package.json` | Added `test` and `test:watch` scripts and the `supertest` dev dependency. Existing `start`, `dev`, `smoke-test`, `enter-password*` scripts unchanged. |
| `CE2/package-lock.json` | Updated by `npm install` (supertest + its transitive deps). |
| `CE2/smoke-test.js` | Repaired: spawns `server.js` as a child instead of `require`-ing it (works with the new module guard); no longer silently overrides an existing `MONGODB_URI`; no longer sets `CLIENT_URL=""`; refuses a remote/Atlas URI unless `--allow-remote-db`; prints whether the target is local or remote; polls `/api/health` for readiness instead of a fixed 800 ms sleep; fixed the duplicate-email check to use the account it just created. |
| `CE2/e2e-browser.js` | Guarded `puppeteer-core` load and Chrome path (env-overridable via `CHROME_PATH`/`PUPPETEER_EXECUTABLE_PATH`); prints `BLOCKED (optional test)` and exits `2` instead of crashing; refuses a remote DB unless explicitly allowed; header now states it is optional and unverified. No browser dependency added. |
| `CE2/README.md` | Removed the stale "no rate limiting" claim. Documents security features, install/run, `npm test` (isolated DB), `smoke-test` (local DB + remote refusal), the optional browser test, and the syntax-check command. |

**Unchanged:** `backend/`, `frontend/`, `CE1/`, `FE/`, all Phase 2A security code paths. The app
factory moved code without changing middleware order, routes, status codes or response bodies.

## B. Dependencies

| Change | Package | Version |
|---|---|---|
| **Added** (dev) | `supertest` | `^7.3.2` |
| Already present (dev, Phase 2A copy) | `mongodb-memory-server` | `^11.3.0` |
| Already present (dev) | `nodemon` | `^3.1.14` |
| Removed | — | none |

No runtime dependency was added or upgraded. `helmet` and `express-rate-limit` from Phase 2A are
untouched.

## C. Tests executed and exact results

| # | Command | Result |
|---|---|---|
| 1 | `npm test` | `tests 64`, `suites 16`, **`pass 64`**, `fail 0`, `cancelled 0`, `skipped 0`, `duration_ms ~5120–6120`, exit `0` |
| 2 | `MONGODB_URI="mongodb+srv://bogus:creds@never-reached.example.net/medisync" npm test` | **64 pass, 0 fail** — proves the suite ignores `MONGODB_URI` and never dials Atlas |
| 3 | `npm run smoke-test` (local `mongod` on 27017, DB `medisync2_smoke_test`) | **39 checks, `ALL CHECKS PASSED`**, exit `0` |
| 4 | `MONGODB_URI="mongodb+srv://user:supersecret@cluster.example.net/medisync" npm run smoke-test` | Refused, exit `2`, URI and password **not printed** |
| 5 | `node --check` on every `CE2/**/*.js` except `node_modules` | All files OK |
| 6 | `node -e "require('./server.js')"` | Exports the app; **no listener opened** |
| 7 | `MONGODB_URI=mongodb://127.0.0.1:27099/absent node server.js` | `Failed to start the server: MongoDB connection failed …`, exit `1` (production startup behaviour preserved) |
| 8 | `sha256sum -c .freebuff/tmp/post-phase1.sha256` | **All 30 baseline files unchanged** (`backend/` + `frontend/`) |
| 9 | `node e2e-browser.js` | `BLOCKED (optional test): puppeteer-core is not installed`, exit `2` — **not a pass, not executed** |
| 10 | Process check after runs | Only the pre-existing `mongod` on `27017`; no leftover in-memory instances or test ports |

Test breakdown from run 1:

| File | Tests |
|---|---|
| `tests/auth.test.js` | 22 |
| `tests/medications.test.js` | 24 |
| `tests/security.test.js` | 10 |
| `tests/rate-limit.test.js` | 8 |
| **Total** | **64** |

## D. Category status

| Category | Status | Evidence |
|---|---|---|
| Signup (create, duplicates, normalization, no secret leakage) | **PASS** | 8 tests |
| Password policy — 8 chars min, 72-byte max, multibyte, exact-72 | **PASS** | 6 tests |
| Login (username, email, generic 401, over-long password) | **PASS** | 6 tests |
| JWT authentication and `/api/auth/me` | **PASS** | missing / malformed / forged-secret / expired token, deleted account, valid token |
| Medication CRUD | **PASS** | create, list, read, update, delete + computed `doseTimes` |
| Validation (required fields, ranges, M1 array body, M2 contradictions) | **PASS** | 7 tests |
| CORS (prod allow-list `403`, generics, dev pass-through) | **PASS** | 5 tests |
| Rate limiting (10/15 min, `429` envelope, independent budgets, scope) | **PASS** | 8 tests |
| Cross-user data isolation (read/update/delete → `404`) | **PASS** | unit suite + smoke test |
| Phase 2A regressions (headers, CORS, limiter, password, M1/M2) | **PASS** | all marked `(Phase 2A regression)` |
| Error handling (JSON 404, malformed JSON, `413`, dev/prod disclosure) | **PASS** | 7 tests |
| Isolated test database / no Atlas access | **PASS** | in-memory server; run 2 with bogus `MONGODB_URI` still 64/64 |
| `npm run smoke-test` (HTTP, local DB) | **PASS** | 39/39 checks |
| `test:watch` | **NOT EXECUTED** | interactive watcher; cannot be validated non-interactively |
| Browser e2e (`e2e-browser.js`) | **BLOCKED** | `puppeteer-core` intentionally not installed; script reports BLOCKED and exits 2 |
| Original `backend/` + `frontend/` unchanged | **PASS** | 30/30 SHA-256 hashes match |
| `CE1/` unchanged | **PASS** | no writes; newest mtime 2026-12-09 (pre-Phase 2B) |

## E. Remaining limitations

1. **Browser e2e is unverified.** `e2e-browser.js` needs `puppeteer-core` (not a project
   dependency) and a local Chrome. It now fails with a clear `BLOCKED` message and exit `2`
   instead of crashing, but it was **not executed**, so no UI behaviour is claimed as tested. It
   also still serves `../frontend` (the original frontend), not `CE1/`, and its Chrome path
   default is Windows-specific (overridable via `CHROME_PATH`).
2. **Rate limiter state is process-local.** The tests reset the limiter keys between tests, and
   the limiter itself uses the default in-memory store. On a multi-instance deployment each
   instance keeps its own budget (fine for a single free Render instance, not a distributed
   guarantee).
3. **`mongodb-memory-server` downloads a MongoDB binary on first run.** Requires network once;
   `MONGOMS_SYSTEM_BINARY` lets you reuse an installed `mongod` (documented in the README).
4. **No CI pipeline and no coverage reporting.** Tests are run manually via `npm test`.
5. **`test:watch` was not executed** (interactive watcher).
6. **Pre-existing product gaps unchanged by this phase:** no account lockout/CAPTCHA beyond IP
   rate limiting, JWT cannot be revoked before its 7-day expiry, tokens live in `localStorage`,
   and `CE1/signup.js` still validates 6-character passwords while the API requires 8.
7. **Smoke test writes real records** to the local `medisync2_smoke_test` database (it deletes its
   own medications but leaves its per-run test accounts). That is why remote databases are
   refused by default.

## F. Exact PowerShell commands to run manually

```powershell
# 0. From the repo root
Set-Location C:\Users\kansa\OneDrive\Desktop\dhruv\MediSync2\CE2

# 1. Install the new dev dependency (supertest)
npm install

# 2. Run the isolated automated suite (no MongoDB, no credentials, no Atlas)
npm test

# 3. Optional: reuse your installed mongod instead of downloading a binary
$env:MONGOMS_SYSTEM_BINARY = "C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe"
npm test
Remove-Item Env:MONGOMS_SYSTEM_BINARY

# 4. Optional: watch mode (interactive)
npm run test:watch

# 5. HTTP smoke test — needs a local mongod on 127.0.0.1:27017
npm run smoke-test

# 6. Prove the remote-database guard refuses Atlas (expect exit code 2, no secrets printed)
$env:MONGODB_URI = "mongodb+srv://user:pass@cluster.example.net/medisync"
npm run smoke-test
Remove-Item Env:MONGODB_URI

# 7. Optional browser test (installs puppeteer-core without touching package.json)
npm install --no-save puppeteer-core
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
node e2e-browser.js
Remove-Item Env:CHROME_PATH
```

> `npm test` output should end with `pass 64` / `fail 0`. The in-memory MongoDB is created and
> destroyed by the run; no `mongod` service needs to be running for it.

**End of Phase 2B.** No commit, no push, no Phase 2C work. Awaiting approval.
