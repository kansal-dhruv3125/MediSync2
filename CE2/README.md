# MediSync2 — CE2 (Backend, Express + MongoDB MVC)

REST API for MediSync2, built with Express 5, Mongoose 9 and JWT authentication. This is the CE2
deliverable: a layered MVC backend with controllers, models, routes, middleware and a database
config module.

No source file in this folder was modified during the copy — it is the original `backend/`
implementation, plus the Phase 2A hardening and the Phase 2B automated test suite described below.
`.env` and `node_modules/` were deliberately **not** copied.

## MVC structure

```
CE2/
  server.js                     startup only: dotenv, DB connection, HTTP listener, graceful shutdown
  app.js                        Express app factory: middleware, CORS, routes, error handler
  config/db.js                  Mongoose connection with URI validation and 10s timeout
  routes/
    index.js                    /api router, mounts auth + medication routes, JSON 404
    authRoutes.js               /api/auth/* (rate limited)
    medicationRoutes.js         /api/medications/*, all behind requireAuth
  controllers/
    authController.js           signup, login, me
    medicationController.js     list, create, read, update, delete (ownership enforced)
  models/
    User.js                     username/email (unique, lowercase), passwordHash, toJSON
    Medication.js               per-user medication documents
  middleware/
    authMiddleware.js           bearer-token verification, sets req.user.id
    errorMiddleware.js          centralised error handling and JSON 404
    rateLimitMiddleware.js      per-IP limits on login and signup
  tests/                        node:test + supertest suite (isolated in-memory MongoDB)
  scripts/                      local Atlas password helpers
  dev-static-server.js          static server for local frontend development
  smoke-test.js                 HTTP smoke test against a local database
  e2e-browser.js                OPTIONAL headless-Chrome UI test (not part of npm test)
```

### Request lifecycle

1. `server.js` loads `.env`, connects to MongoDB and starts the listener. The Express app itself is
   built by `app.js`, so importing the app never opens a port or a database connection.
2. `createApp()` applies `express.json()`, helmet, CORS (origin allow-list from `CLIENT_URL`), and
   mounts the `/api` router.
3. A route matches in `routes/`, delegating to a controller function.
4. Protected routes run `authMiddleware` first: it reads the `Authorization: Bearer <token>`
   header, verifies the JWT and assigns `req.user.id`.
5. The controller validates input through a whitelist (`parseMedicationInput`), derives
   server-side values (never trusting the client for computed dose times), and calls the model.
6. `errorMiddleware` converts Mongoose `CastError`, `ValidationError`, duplicate-key `11000`,
   `413` and JSON parse failures into consistent JSON errors. Stack traces appear only when
   `NODE_ENV=development`; an unset `NODE_ENV` is treated as production.

### Models

- **User** — `username` and `email` unique and lowercased; `passwordHash` uses `select: false`;
  `toJSON` strips secrets. Passwords are hashed with bcrypt (10 rounds).
- **Medication** — belongs to `userId` (indexed); `name`, `dose`, `frequency` (1–4),
  `startTime` (`HH:MM`), `customGapHours` (0–12), computed `doseTimes[]`, `notes`.

Every medication query is scoped with `findOne({ _id, userId })`, so another user's record
returns `404` rather than leaking its existence.

### Startup and shutdown

- Fails fast: if `MONGODB_URI` is missing, malformed or unreachable, the process logs the reason
  and exits with code `1` instead of listening with a dead database.
- `PORT` comes from the environment; `server.js` binds `process.env.PORT` (Render/Heroku set it).
- `SIGTERM`/`SIGINT` trigger a graceful shutdown: stop accepting connections, finish in-flight
  requests, close the Mongoose connection, exit `0`. A 10-second timeout forces exit with code `1`.

## API endpoints

All responses use the envelope `{ "success": boolean, "message": string, "data"?: object }`;
validation failures add `errors: string[]`.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/` | No | Service metadata |
| GET | `/api/health` | No | Health check (used by the Render health probe) |
| POST | `/api/auth/signup` | No | Create an account, returns JWT + user |
| POST | `/api/auth/login` | No | Sign in with username or email, returns JWT |
| GET | `/api/auth/me` | Yes | Current user profile |
| GET | `/api/medications` | Yes | List the caller's medications |
| POST | `/api/medications` | Yes | Create a medication (dose times computed server-side) |
| GET | `/api/medications/:id` | Yes | Read one medication |
| PUT | `/api/medications/:id` | Yes | Update one medication |
| DELETE | `/api/medications/:id` | Yes | Delete one medication |

## API integration contract

- **Base URL:** `http://localhost:5000` in development, `https://<render-service>.onrender.com` in
  production.
- **Auth header:** `Authorization: Bearer <token>` on every protected endpoint. Tokens are JWT,
  HS256, 7-day expiry, returned by signup/login. There is no refresh token.
- **Content type:** `application/json` on every request with a body. Invalid JSON → `400`.
- **User object:** `{ "id", "username", "email", "createdAt" }` (lowercased username/email).
- **Medication object:** `{ "id", "userId", "name", "dose", "frequency", "startTime",
  "customGapHours", "doseTimes": [], "notes", "createdAt", "updatedAt" }`. `doseTimes` is always
  computed by the server; client values are ignored.
- `:id` must be a 24-hex ObjectId, otherwise `400`; an unknown or another user's id → `404`.

### 1. Sign up — `POST /api/auth/signup`

```http
POST /api/auth/signup
Content-Type: application/json

{ "username": "alice_01", "email": "alice@example.com", "password": "Passw0rd123" }
```

`201` → `{ "success": true, "message": "Account created successfully.", "data": { "user": {...}, "token": "..." } }`

| Error | Body |
| --- | --- |
| `400` | `{ "success": false, "message": "Validation failed.", "errors": ["Password must be at least 8 characters."] }` |
| `409` | `{ "success": false, "message": "This email is already registered." }` (or `This username is already taken.`) |
| `429` | `{ "success": false, "message": "Too many authentication attempts. Please try again in 15 minutes." }` |

Rules: username 3–30 chars of `a-z0-9_` (stored lowercase); valid email (stored lowercase);
password 8+ characters and at most 72 UTF-8 bytes.

### 2. Log in — `POST /api/auth/login`

```json
{ "identifier": "alice_01", "password": "Passw0rd123" }
```

`identifier` accepts the username **or** the email (`username`/`email` keys are also accepted).
`200` → same shape as signup. `401` →
`{ "success": false, "message": "Incorrect username/email or password." }` (identical for unknown
account and wrong password). `400` for missing fields or a password over 72 bytes; `429` when the
per-IP limit is hit.

### 3. Current user — `GET /api/auth/me`

`200` → `{ "success": true, "message": "Authenticated user.", "data": { "user": {...} } }`.
`401` for a missing, malformed, expired or forged token, or when the account no longer exists.

### 4. List medications — `GET /api/medications`

`200` → `{ "success": true, "message": "Medications loaded.", "data": { "medications": [ ... ] } }`
(newest first). Only the caller's records are returned; `401` without a token.

### 5. Add medication — `POST /api/medications`

```json
{ "name": "Aspirin", "dose": "500mg", "frequency": 2, "startTime": "08:00",
  "customGapHours": 4, "notes": "after food" }
```

| Field | Required | Rules |
| --- | --- | --- |
| `name` | yes | 1–100 characters |
| `dose` | yes | 1–50 characters |
| `frequency` | yes | integer 1–4 (doses per day) |
| `startTime` | yes | `HH:MM`, 24-hour format (`00:00`–`23:59`) |
| `customGapHours` | no | integer 0–12 (default `0`) |
| `notes` | no | up to 500 characters |

`201` → `{ "success": true, "message": "Medication added.", "data": { "medication": {...} } }` with
`doseTimes` computed server-side (e.g. `08:00` + frequency 2 → `["08:00","20:00"]`). `userId` is
taken from the token; a `userId` in the body is ignored. `400` lists every validation failure,
including when the body is not a JSON object (e.g. an array).

### 6. Get medication — `GET /api/medications/:id`

`200` → `{ "success": true, "message": "Medication loaded.", "data": { "medication": {...} } }`.
`400` invalid id, `404` unknown or not owned by the caller.

### 7. Update medication — `PUT /api/medications/:id`

Accepts any subset of the create fields (whitelisted). Returns `200` with the updated medication;
`doseTimes` is recomputed from the resulting `frequency` + `startTime`. `400` validation, `404`
unknown/foreign id, `401` without a token.

### 8. Delete medication — `DELETE /api/medications/:id`

`200` → `{ "success": true, "message": "Medication deleted.", "data": { "id": "..." } }`.
`400` invalid id, `404` unknown/foreign id.

### Cross-cutting errors

| Status | When | Shape |
| --- | --- | --- |
| `400` | validation, malformed JSON, invalid ObjectId, over-long password | `{ success: false, message, errors? }` |
| `401` | missing/invalid/expired token, bad credentials | `{ success: false, message }` |
| `404` | unknown route or record not owned | `{ success: false, message }` |
| `409` | duplicate username/email | `{ success: false, message }` |
| `413` | body larger than 50 kB | `{ success: false, message: "Request body is too large." }` |
| `429` | more than 10 login/signup requests per IP per 15 min | `{ success: false, message }` |
| `500` | unexpected server error | `{ success: false, message: "Internal server error." }` (production) |

CORS failures return `403` with `{ "success": false, "message": "Origin not allowed." }`.

## Security features

Established in Phase 2A and covered by regression tests in `tests/`:

- **Security headers** — `helmet()` sets CSP, `X-Content-Type-Options: nosniff`,
  `X-Frame-Options`, HSTS, `Referrer-Policy` and COOP. `X-Powered-By` is disabled.
- **CORS allow-list** — see [CORS configuration](#cors-configuration).
- **Rate limiting** — `/api/auth/login` and `/api/auth/signup` each allow **10 requests per IP per
  15 minutes** and then return `429`. The two endpoints have independent budgets; `/api/health`,
  `/api/auth/me` and medication routes are not limited. `trust proxy` is enabled in production so
  the limiter keys on the real client IP.
- **Password policy** — minimum 8 characters, maximum **72 UTF-8 bytes** (the bcrypt input limit),
  enforced on signup *and* login instead of silent truncation.
- **Mass-assignment protection** — `userId` always comes from the JWT; body fields are whitelisted.
- **Error hygiene** — stack traces and internal messages only in development.

Known gaps: no account lockout or CAPTCHA beyond per-IP rate limiting (the limiter store is
in-process, so multiple instances each keep their own budget), the JWT cannot be revoked before
expiry, and the frontend stores tokens in `localStorage`.

## Configuration

Copy `.env.example` to `.env` and fill it in. **Never commit the real `.env`** (it is git-ignored).

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No | HTTP port (default `5000`). Do not set on Render — the platform injects it. |
| `NODE_ENV` | Prod: yes | `development` or `production`. Production hides stacks, enforces the CORS allow-list and enables `trust proxy`. |
| `MONGODB_URI` | Yes | Full connection string including the database name (`.../medisync`). URL-encode special characters in the credentials. |
| `JWT_SECRET` | Yes | Long random string, unique per environment. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Changing it invalidates all existing tokens. |
| `CLIENT_URL` | Prod: yes | Comma-separated exact browser origins allowed by CORS. See below. |

`config/db.js` validates the URI's protocol and hostname and fails fast with a clear message
instead of hanging. A missing `JWT_SECRET` makes auth endpoints return `500` rather than issuing
unsigned/undefined tokens.

## CORS configuration

`CLIENT_URL` is a **comma-separated list of exact origins**. Each entry must be scheme + host +
optional port, with no path and no trailing slash. Spaces around commas are ignored; wildcards are
not supported.

```ini
CLIENT_URL=http://localhost:8080,http://127.0.0.1:8080,https://medisync2.onrender.com,https://<ce1-host>,https://<future-fe-host>
```

| Environment | Behaviour |
| --- | --- |
| production | Only listed origins are accepted. Anything else → `403 {"success":false,"message":"Origin not allowed."}` with no `Access-Control-Allow-Origin` header. |
| development, `CLIENT_URL` empty | Any origin is allowed (convenient for local work). |
| development, `CLIENT_URL` set | Only listed origins are accepted — useful for rehearsing production CORS. |
| any | Requests with **no** `Origin` header (curl, Postman, server-to-server) are allowed. |

Notes:

- Use the **exact** origin the browser sends. `https://ce1.example.com/` (trailing slash) and
  `https://ce1.example.com.evil.test` are both rejected.
- Serve the frontend over `http`, not `file://`: a `file://` page sends `Origin: null`, which is not
  a valid allow-list entry.
- Add every frontend origin that needs to call the API — local dev frontend, the CE1 static host
  and any future FE deployment. Do not use `*`; production CORS must stay restricted.
- On Render, the Blueprint (`render.yaml`) sets `CLIENT_URL`. Blueprint sync overwrites dashboard
  edits for that key, so add new origins to `render.yaml` (or remove the key from the Blueprint and
  manage it in the dashboard).

## Development setup

```bash
cd CE2
npm install
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
# fill in MONGODB_URI and JWT_SECRET, keep CLIENT_URL=http://localhost:8080
npm run dev               # nodemon, or: npm start
```

Check it is up:

```bash
curl -s http://localhost:5000/api/health
```

Optionally serve a frontend locally: `node dev-static-server.js 8080` (serves `../frontend`) or
`python -m http.server 8080 --directory ../CE1`. Its origin must be in `CLIENT_URL`.

## Production deployment (Render)

`render.yaml` is a Render Blueprint for the **CE2** backend:

| Setting | Value |
| --- | --- |
| Root Directory | `CE2` |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| `NODE_ENV` | `production` |
| `MONGODB_URI`, `JWT_SECRET` | `sync: false` — enter in the Render dashboard, never in git |
| `CLIENT_URL` | comma-separated allowed origins |

Steps:

1. **Commit and push `CE2/`** (this is a prerequisite: a Blueprint whose `rootDir` is not in the
   repository fails its build).
2. Render → **New → Blueprint**, connect the repository, apply `medisync2-api`.
3. In the dashboard set `MONGODB_URI` and `JWT_SECRET` (fresh, production-only values).
4. Set `CLIENT_URL` to the exact frontend origin(s); if the Blueprint manages it, edit
   `render.yaml` instead.
5. MongoDB Atlas → Network Access: allow Render egress (`0.0.0.0/0` on the free tier).
6. Verify `https://<service>.onrender.com/api/health` returns
   `data.databaseConnected: true`, then confirm `GET /` and a signup/login round-trip.

Deployment notes: with `NODE_ENV=production`, `npm install` skips `devDependencies`, so the test
tooling (`supertest`, `mongodb-memory-server`) is not installed on the server. Free instances sleep
after inactivity, so the first request after idle can be slow. `/api/health` returns `200` whenever
the process is up and reports database connectivity separately in
`data.databaseConnected` — a `200` with `databaseConnected: false` means the API is running but
cannot reach MongoDB.

## Testing

### `npm test` — automated suite (isolated, no credentials)

```bash
cd CE2
npm test
```

Node's built-in test runner with Supertest and **mongodb-memory-server**. Each run starts a
temporary MongoDB on a random local port and shuts it down afterwards. The suite:

- never reads `MONGODB_URI` and never loads `.env`
- never contacts MongoDB Atlas, and refuses to run if the resolved URI is not local
- needs no database credentials, no Atlas account and no running `mongod`
- generates an ephemeral `JWT_SECRET` per run (never printed)

Coverage (65 tests across 4 files):

| File | Covers |
| --- | --- |
| `tests/auth.test.js` | signup, duplicates, password policy (8 chars / 72 bytes), login, JWT validation, `/me` |
| `tests/medications.test.js` | CRUD, computed `doseTimes`, validation, mass assignment, cross-user isolation, 404/400 handling |
| `tests/security.test.js` | helmet headers, CORS allow/deny (including multi-origin lists), error disclosure, `413` |
| `tests/rate-limit.test.js` | login/signup limits, `429` envelope, limiter scope |

`npm run test:watch` re-runs the suite on file changes.

**Offline / restricted networks:** mongodb-memory-server downloads a MongoDB binary on first use.
To use an existing `mongod`:

```powershell
$env:MONGOMS_SYSTEM_BINARY = "C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe"
npm test
```

Validate syntax of any file with `node --check <file>`.

### `npm run smoke-test` — HTTP smoke test (local database)

```bash
npm run smoke-test
```

Boots the real server on port `5777` and checks health, auth, security headers, medication CRUD,
ownership isolation, Phase 2A regressions and the login limiter over HTTP (39 checks).

Database selection is explicit and safe:

- no `MONGODB_URI` → `mongodb://127.0.0.1:27017/medisync2_smoke_test` (local throwaway DB)
- a **local** `MONGODB_URI` → used unchanged
- a **remote** `MONGODB_URI` (Atlas) → **refused**, exit code `2`, unless you pass
  `npm run smoke-test -- --allow-remote-db`

`CLIENT_URL` is passed through unchanged; nothing secret is printed.

### `node e2e-browser.js` — OPTIONAL, not part of `npm test`

A headless-Chrome walkthrough of the original frontend. It is optional and **not verified by the
automated suite**:

- requires local Chrome and `puppeteer-core`, intentionally **not** a project dependency
  (`npm install --no-save puppeteer-core`)
- override the browser location with `CHROME_PATH` or `PUPPETEER_EXECUTABLE_PATH`
- if Chrome or puppeteer-core is missing it prints `BLOCKED (optional test)` and exits `2`
- it also refuses a remote database unless `--allow-remote-db` is passed
- it serves `../frontend` (the original frontend), not `CE1/`
