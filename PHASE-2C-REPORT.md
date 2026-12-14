# MediSync2 — Phase 2C Report (Backend Integration Readiness)

**Phase:** 2C — integration readiness for `CE2/` + minimum root deployment config
**Status:** ✅ Complete — 65/65 automated tests and 39/39 smoke checks pass; deployment config now targets CE2
**Boundaries kept:** `backend/`, `frontend/`, `CE1/`, `FE/` untouched; nothing committed or pushed; no FE created.

---

## A. Files changed

| File | Change |
|---|---|
| `CE2/server.js` | Added graceful shutdown: `SIGTERM`/`SIGINT` stop accepting connections, finish in-flight requests, close the Mongoose connection, exit `0`, with a 10s forced-exit timeout. `start()` now keeps the `listen()` handle. Startup behavior unchanged (same dotenv → connect → listen → exit 1 on DB failure). Exports the app plus `start`/`shutdown`/`createApp`. Signal handlers are installed only when run directly, so imports stay side-effect free. |
| `CE2/.env.example` | Removed the stray `[TEMPLATE]` marker line. Documented every variable, the password/token generation command, production notes (`PORT` injected by Render, `NODE_ENV` effect), and the exact CORS list format with dev/CE1/future-FE examples. All values remain safe placeholders (no credentials). |
| `CE2/tests/security.test.js` | Added one CORS test: comma-separated origin list (localhost + CE1 + future FE) is accepted, lookalike suffixes and trailing slashes are rejected. 64 → 65 tests; no existing test changed. |
| `render.yaml` | `rootDir: backend` → `rootDir: CE2`, with comments explaining the dependency on committing CE2, the `sync: false` secrets, and the comma-separated `CLIENT_URL` format. Health path, start command, plan and env keys unchanged. |
| `CE2/README.md` | Added production/Render setup, exact CORS configuration, startup/shutdown behaviour, and a full API integration contract (all 8 endpoints, request/response/error shapes). Updated the test count to 65. |
| `PHASE-2C-REPORT.md` | This report. |

No code change was needed in `CE2/app.js`, the controllers, models, middleware or routes: the app
factory, exported app, `start` function and production startup all behave as documented. No test
was removed, weakened or skipped; all Phase 2A security code is untouched.

## B. Deployment configuration findings

### B1. The Blueprint deployed the wrong folder (fixed)

`render.yaml` had `rootDir: backend` — the **audited original**, which has none of the Phase 2A
fixes (no helmet headers, CORS leak on rejection, no rate limiting, 6-character passwords, `500` on
array bodies, contradictory validation errors) and no test suite. A deploy from that Blueprint
would have shipped exactly the code Phases 2A/2B were approved to replace.

**Change:** `rootDir: CE2`.

**Exact impact — read before deploying:**

- Takes effect **only after `CE2/` is committed and pushed**. `CE2/` and `CE1/` are currently
  untracked (`git status` shows `?? CE2/`). Deploying the Blueprint as it stands today would fail
  its build, because Render cannot find a `rootDir` that is not in the repository.
- Existing running service is unaffected until the next deploy; no secrets, database data or
  service settings are touched by this file change.
- Everything else the service needs exists in `CE2/`: `package.json` with `start: node server.js`,
  production dependencies (`express`, `mongoose`, `jsonwebtoken`, `bcryptjs`, `cors`, `dotenv`,
  `helmet`, `express-rate-limit`), `config/db.js`, routes, `.env.example`.
- With `NODE_ENV=production`, `npm install` skips `devDependencies`, so the test tooling
  (`supertest`, `mongodb-memory-server`) is not installed on the server.

### B2. CORS allows one hardcoded origin (acceptable, documented)

`render.yaml` sets `CLIENT_URL: https://medisync2.onrender.com` — the origin already used by the
deployed frontend. It is a known origin, not a placeholder, and CORS stays restricted. It is **not**
extended to `*`. To add the CE1 deployment origin or a future FE origin, edit that value as a
comma-separated list (see §C). Note that Render Blueprint sync overwrites dashboard edits to keys
present in `render.yaml`.

### B3. Secrets remain out of source

`MONGODB_URI` and `JWT_SECRET` stay `sync: false`; no credential was added to any file. `CE2` has no
`.env` and both root and `CE2/.gitignore` ignore `.env` / `.env.*` while keeping `.env.example`.

### B4. Health probe semantics (unchanged, documented)

`/api/health` returns `200` whenever the process is up and reports connectivity separately as
`data.databaseConnected` (and `data.database` = `connected|connecting|disconnected|…`). Render's
probe therefore treats a DB outage as "healthy". That is the existing documented design (server
health vs database health); changing it to `503` would be a product decision, so it was left alone
and documented instead. Verified empirically: with no connection it answers
`200`, `database=disconnected`, `connected=false`.

### B5. Graceful shutdown was missing (fixed)

There was no `SIGTERM` handling, so every Render redeploy/restart killed the process mid-request
and left the Mongo connection unclosed. `CE2/server.js` now drains and closes (see §A). Verified by
starting the server against a local DB and invoking `app.shutdown('SIGTERM')`: it logged the
shutdown line and exited `0` after closing the connection. (Actual signal delivery cannot be
simulated reliably on Windows; the handler is installed for real signals on Linux/Render.)

## C. CORS configuration and exact setup

`CLIENT_URL` is a comma-separated list of **exact** origins: scheme + host + optional port, no
path, no trailing slash, no wildcards. Whitespace around commas is ignored.

```ini
# local dev + deployed frontend + CE1 static host + future FE host
CLIENT_URL=http://localhost:8080,http://127.0.0.1:8080,https://medisync2.onrender.com,https://<ce1-host>,https://<future-fe-host>
```

Behaviour (unchanged from Phase 2A, now fully documented and tested):

| Situation | Result |
|---|---|
| production, origin listed | allowed; `Access-Control-Allow-Origin` echoes that origin |
| production, origin not listed | `403` `{"success":false,"message":"Origin not allowed."}`, no allow-origin header, no config leak |
| development, `CLIENT_URL` empty | any origin allowed |
| development, `CLIENT_URL` set | only listed origins |
| no `Origin` header (curl/Postman/server) | allowed |

Setup steps:

1. Local: `CLIENT_URL=http://localhost:8080` (or add `http://127.0.0.1:8080`).
2. Render: append each real frontend origin, comma-separated, **in `render.yaml`** (Blueprint sync
   resets dashboard edits) or remove the key from the Blueprint and manage it in the dashboard.
3. Do not add `*`; production CORS stays restricted.
4. Serve frontends over `http(s)`. A `file://` page sends `Origin: null`, which is not a usable
   allow-list entry.
5. Restart the service after changing `CLIENT_URL` — it is read at app creation
   (`createApp()`), not per request.

New regression test proves `http://localhost:8080`, `https://ce1.example.com` and
`https://fe.example.com` are each accepted from one list, while `https://ce1.example.com.evil.test`
and `https://ce1.example.com/` are rejected.

## D. API integration contract

Full request/response examples are in `CE2/README.md` → *API integration contract*. Summary:

- **Base URL:** `http://localhost:5000` (dev) / `https://<service>.onrender.com` (prod).
- **Envelope:** `{success, message, data?}`; validation adds `errors: string[]`.
- **Auth header:** `Authorization: Bearer <token>`; JWT, 7-day expiry, no refresh token.
- **User:** `{id, username, email, createdAt}` (username/email lowercased).
- **Medication:** `{id, userId, name, dose, frequency, startTime, customGapHours, doseTimes[], notes, createdAt, updatedAt}`; `doseTimes` is always server-computed.

| # | Call | Method + path | Auth | Success | Key errors |
|---|---|---|---|---|---|
| 1 | Signup | `POST /api/auth/signup` | – | `201` user + token | `400` validation, `409` duplicate, `429` |
| 2 | Login | `POST /api/auth/login` | – | `200` user + token | `400`, `401` generic, `429` |
| 3 | Current user | `GET /api/auth/me` | Bearer | `200` `data.user` | `401` |
| 4 | Medication list | `GET /api/medications` | Bearer | `200` `data.medications[]` | `401` |
| 5 | Add medication | `POST /api/medications` | Bearer | `201` `data.medication` | `400`, `401`, `413` |
| 6 | Get medication | `GET /api/medications/:id` | Bearer | `200` `data.medication` | `400` bad id, `404`, `401` |
| 7 | Update medication | `PUT /api/medications/:id` | Bearer | `200` updated record | `400`, `404`, `401` |
| 8 | Delete medication | `DELETE /api/medications/:id` | Bearer | `200` `data.id` | `400`, `404`, `401` |

Contract details that matter to a frontend:

- Signup: username 3–30 chars `a-z0-9_`; valid email; password 8+ chars and ≤72 UTF-8 bytes.
- Login accepts the username **or** email in `identifier`.
- `userId` sent by the client is ignored; records are scoped to the token.
- Add: `name` ≤100, `dose` ≤50, `frequency` 1–4, `startTime` `HH:MM`, `customGapHours` 0–12,
  `notes` ≤500. Update accepts any subset.
- Other users' records return `404`, never `403` (no existence leak).
- `429` on more than 10 login or signup requests per IP per 15 minutes (independent budgets).
- Production `500` bodies are `{"success":false,"message":"Internal server error."}`.

## E. Test results (exact counts)

| Check | Result |
|---|---|
| `npm test` | **65 tests, 16 suites, pass 65, fail 0**, cancelled 0, skipped 0, ~6.1 s, exit `0` |
| `npm run smoke-test` (local DB) | **39 checks, `ALL CHECKS PASSED`**, exit `0` |
| `node --check` on every `CE2/**/*.js` (excluding `node_modules`) | all OK |
| `node -e "require('./server.js')"` | app exported; **no listener**, no signal handlers installed |
| `MONGODB_URI=mongodb://127.0.0.1:27099/absent node server.js` | `Failed to start the server: MongoDB connection failed…`, exit `1` |
| Start + `app.shutdown('SIGTERM')` against local DB | health `200 databaseConnected=true`; shutdown logged; exit `0` |
| Health with no DB connection | `200`, `database=disconnected`, `connected=false` |
| `render.yaml` parse | valid YAML; `rootDir: CE2`, `healthCheckPath: /api/health`, `startCommand: npm start`, env keys `NODE_ENV, MONGODB_URI, JWT_SECRET, CLIENT_URL` |
| `.env.example` keys | `PORT NODE_ENV MONGODB_URI JWT_SECRET CLIENT_URL` |
| `sha256sum -c` Phase 1 baseline | **30/30 `backend/` + `frontend/` files unchanged** |
| `CE1/` | no file modified since 2026-12-10 (Phase 2C touched nothing there) |

## F. Remaining risks and blocked items

1. **Deployment is blocked until `CE2/` is committed.** `render.yaml` now requires `CE2/` to exist
   in the repository; it is currently untracked and nothing was committed (per instructions). The
   Blueprint will fail its build until CE2 is pushed.
2. **A real `backend/.env` with live Atlas credentials exists on disk.** It is git-ignored and
   untracked, was not copied into `CE2/`, and no value was printed. Because the credentials live in
   plaintext, rotate the Atlas database user and JWT secret if that file has ever been shared,
   screenshotted or copied. No action was taken on `backend/` (out of scope).
3. **Browser e2e remains unverified (`BLOCKED`).** `e2e-browser.js` needs `puppeteer-core` + Chrome,
   which are intentionally absent; it exits `2` with a clear message. It also targets the original
   `frontend/`, not `CE1/`.
4. **Rate limiting is per process.** On more than one instance each instance has its own budget;
   Render free tier runs one instance, so this is acceptable for now, not a distributed guarantee.
5. **`/api/health` returns `200` with the database down** (by design). If you want Render to treat a
   DB outage as unhealthy, that is a deliberate contract change for a later phase.
6. **No CI.** Tests are manual; `test:watch` was not executed (interactive).
7. **Frontend contract drift:** `CE1/signup.js` still validates 6-character passwords while the API
   requires 8, and `FE/` is empty — no frontend origin exists yet to add to `CLIENT_URL`.
8. **No real deployment was performed** (no Render/Atlas access used). Deployment steps are
   documented but unverified end-to-end.

## G. Confirmation

- `backend/` and `frontend/`: **unchanged** — all 30 SHA-256 hashes match the post-Phase-1 baseline.
- `CE1/`: **unchanged** — no file modified during Phase 2C.
- No secrets were added, copied or printed. `CE2/` contains no `.env`.
- 64 pre-existing tests preserved and passing; 1 CORS test added (65 total).
- Phase 2A security behavior intact (headers, CORS allow-list/403, rate limiting, password policy,
  mass-assignment protection, error hygiene).
- **No commit, no push, no Phase 2C follow-on work started.** Awaiting approval.
