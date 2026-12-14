# MediSync2 Project Architecture

This document describes the architecture that is implemented in the current MediSync2 source tree. It is not a claim that the complete Phase 5 verification is finished.

## 1. Project overview and purpose

MediSync2 is an educational medication-scheduling project. It provides account signup and login, per-user medication records, a 24-hour daily dose schedule, spacing warnings and browser-local taken-dose tracking.

The project contains three separately examinable deliverables:

- **CE1**: an HTML/CSS/vanilla-JavaScript frontend
- **CE2**: an Express/Mongoose backend
- **FE**: a React/Vite frontend

Both CE1 and FE call CE2. The application is not a medical device and the interaction warnings are not clinically validated.

## 2. Deliverable responsibilities

### CE1: classic frontend

[CE1](../CE1/) is a dependency-free static frontend:

- HTML pages for login, signup and the dashboard
- Vanilla JavaScript API and session helpers
- [CE1/rules.json](../CE1/rules.json) for six hand-written interaction rules
- Locally implemented schedule and interaction calculations
- Medication CRUD calls to CE2
- Taken-dose state in local storage

CE1 resolves the API base URL in this order:

1. `window.MEDISYNC_API_URL`
2. `localStorage["medisync_api_url"]`
3. `http://localhost:5000` for localhost/loopback hosts
4. `https://medisync2-api.onrender.com` for deployed pages

This behavior is implemented in [CE1/js/api.js](../CE1/js/api.js). Its signup page currently applies a 6-character password minimum, while CE2 requires 8 characters. This mismatch is known and is not hidden in the architecture.

CE1 also differs from FE in taken-dose storage: CE1 builds a key from stringifying the user object, so accounts on one browser can share the resulting `[object Object]` bucket. FE uses the server user ID instead.

### CE2: backend API

[CE2](../CE2/) is the backend deliverable built with Express 5 and Mongoose 9:

- [CE2/app.js](../CE2/app.js) creates the Express app, middleware and routes
- [CE2/server.js](../CE2/server.js) loads environment variables, connects to MongoDB and listens for HTTP requests
- [CE2/routes](../CE2/routes/) defines auth and medication routes
- [CE2/controllers](../CE2/controllers/) owns request validation and response behavior
- [CE2/models](../CE2/models/) defines the User and Medication schemas
- [CE2/middleware](../CE2/middleware/) owns JWT verification, CORS/error behavior and credential rate limiting

CE2 is authoritative for authentication, medication ownership and server-computed `doseTimes`.

### FE: React frontend

[FE](../FE/) is a React 19 and Vite frontend:

- React Router routes for login, signup and the protected dashboard
- `AuthContext` for session state and server verification
- `medicationsApi` for medication CRUD
- Pure schedule, interaction and taken-dose modules
- Components for medication forms/cards, schedule timeline, upcoming doses and warnings

The React frontend uses `VITE_API_BASE_URL` when configured, with `http://localhost:5000` as its development fallback. FE uses server `doseTimes` first and only performs local calculation as a fallback.

## 3. Preserved original folders

[backend](../backend/) is the original backend implementation.

[frontend](../frontend/) is the original browser implementation.

The folders are preserved because they represent the project state before the CE1/CE2 deliverable cleanup and later frontend work. CE1 and CE2 are based on cleaned or hardened copies; the reports explicitly keep the original folders outside the evaluated deliverables. Deployment configuration points to CE2, not `backend/`.

## 4. Complete current folder structure

```text
MediSync2/
├── CE1/
│   ├── index.html
│   ├── login.html
│   ├── signup.html
│   ├── style.css
│   ├── auth.js
│   ├── login.js
│   ├── signup.js
│   ├── script.js
│   ├── rules.json
│   ├── js/
│   │   └── api.js
│   └── README.md
├── CE2/
│   ├── app.js
│   ├── server.js
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── tests/
│   ├── scripts/
│   ├── .env.example
│   ├── smoke-test.js
│   ├── e2e-browser.js
│   └── README.md
├── FE/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── data/
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── pages/
│   │   └── styles/
│   ├── tests/
│   ├── .env.example
│   ├── vite.config.js
│   └── README.md
├── backend/
├── frontend/
├── postman/
├── docs/
│   ├── PROJECT-ARCHITECTURE.md
│   └── API-DOCUMENTATION.md
├── render.yaml
└── README.md
```

The `docs/` directory is limited to this documentation pair at present.

## 5. Frontend-to-backend request flow

Both frontends follow the same general request path:

1. The browser makes a JSON `fetch` request to CE2.
2. CE2 applies JSON parsing, Helmet headers, CORS policy and route middleware.
3. Public auth routes execute signup or login.
4. Protected medication routes run [requireAuth](../CE2/middleware/authMiddleware.js).
5. The JWT middleware extracts `Authorization: Bearer <token>` and assigns `req.user.id`.
6. Medication controllers whitelist accepted fields and set ownership from `req.user.id`.
7. Mongoose reads or writes MongoDB.
8. A centralized error handler converts known errors to a JSON response.

Both frontends store the token and cached user in `localStorage` under:

- `medisync_token`
- `medisync_user`

Because local storage is accessible to JavaScript in the same origin, XSS exposure is a known limitation.

## 6. Express application and server startup

[CE2/app.js](../CE2/app.js) exports `createApp()`. The factory:

- builds a fresh Express app
- disables `X-Powered-By`
- applies Helmet
- parses JSON with a 50 KB limit
- applies CORS
- exposes `GET /` and `GET /api/health`
- mounts routes under `/api`
- adds JSON 404 and centralized error handlers

The factory does not connect to MongoDB or open a listener. This allows tests and imports to create an app independently.

[CE2/server.js](../CE2/server.js) is the direct-start entry point:

- loads `.env` through `dotenv`
- reads `PORT`, defaulting to `5000`
- reads `NODE_ENV`, defaulting to `development`
- creates the app
- calls [config/db.js](../CE2/config/db.js) to connect to MongoDB
- starts the HTTP listener only when `server.js` is executed directly

Startup fails with exit code `1` if `MONGODB_URI` is missing, malformed or unreachable. MongoDB connection validation uses `mongodb://` or `mongodb+srv://`, accepts a 10-second server-selection timeout and defaults to database name `medisync` only when the URI has no database path.

When run directly, SIGTERM and SIGINT trigger graceful shutdown:

- stop accepting connections
- wait for in-flight requests
- close the Mongoose connection
- exit `0` after closure
- force exit `1` after a 10-second timeout

## 7. MongoDB models

### User

[CE2/models/User.js](../CE2/models/User.js) defines:

- `username`: required, unique, trimmed, lowercased, 3–30 characters and matched by `^[a-z0-9_]+$`
- `email`: required, unique, trimmed, lowercased and matched by a basic email pattern
- `passwordHash`: required and excluded from normal queries and JSON with `select: false`
- Mongoose timestamps

The JSON representation changes `_id` to `id` and removes `_id`, `__v` and `passwordHash`.

### Medication

[CE2/models/Medication.js](../CE2/models/Medication.js) defines:

- `userId`: required indexed `ObjectId` referencing `User`
- `name`: required, trimmed, maximum 100 characters
- `dose`: required, trimmed, maximum 50 characters
- `frequency`: required integer 1–4
- `startTime`: required `HH:MM` value
- `customGapHours`: integer 0–12, default `0`
- `doseTimes`: array of `HH:MM` strings
- `notes`: trimmed, maximum 500 characters, default `""`
- Mongoose timestamps

The JSON representation changes `_id` to `id` and removes `_id` and `__v`.

## 8. Authentication and logout flow

### Signup

[CE2/controllers/authController.js](../CE2/controllers/authController.js):

- normalizes username and email to lower case
- requires a 3–30-character username using `a-z`, `0-9` and `_`
- requires a basic valid email shape
- requires a password of at least 8 characters and at most 72 UTF-8 bytes
- rejects duplicate username or email
- hashes the password with bcrypt and 10 rounds
- issues a JWT expiring after 7 days
- returns the public user and token

CE1's signup UI only checks 6 characters. FE checks the same 8-character and 72-byte rules as CE2, and the server remains authoritative.

### Login

CE2 accepts `identifier`, `username`, or `email` as the login identifier and the password in the request body. It performs a case-insensitive lookup against username and email.

Unknown users and wrong passwords receive the same generic `401` message. Passwords above 72 UTF-8 bytes are rejected rather than being compared in bcrypt's silent-truncation range.

### JWT verification

[CE2/middleware/authMiddleware.js](../CE2/middleware/authMiddleware.js) requires `Authorization: Bearer <token>`. It verifies the token with `JWT_SECRET` and assigns the user ID from the token payload to `req.user.id`.

Missing, malformed or expired tokens receive `401`. `GET /api/auth/me` also loads the user and returns `401` if the account no longer exists.

### FE session verification

[FE/src/context/AuthContext.jsx](../FE/src/context/AuthContext.jsx) owns the FE session:

- reads a stored token and cached user on startup
- calls `GET /api/auth/me`
- clears the session on `401`
- keeps the cached session on network failure
- stores login/signup results
- logout removes both local-storage keys

Public-only and protected routes prevent signed-in users from reaching login/signup and signed-out users from reaching `/dashboard`.

### CE1 session verification

CE1 stores the same token and user keys, verifies them through `GET /api/auth/me`, clears the session on `401`, preserves the session on network failure and redirects to `login.html`.

CE1 logout clears the two keys and redirects to `login.html`.

## 9. Medication ownership and isolation

Medication operations use the authenticated ID rather than a client-supplied owner:

- `userId` is never derived from the FE or CE1 body
- create operations set `userId` to `req.user.id`
- list operations filter by `userId`
- get/update/delete operations use `_id` plus `userId`

Another user's or an unknown medication ID returns `404`, rather than revealing that the record exists. A non-24-character ObjectId returns `400`.

Request fields are whitelisted. In particular, `doseTimes` and `userId` are ignored or not accepted from a medication mutation body.

## 10. Scheduling algorithm

The implemented algorithm, used by CE2 and ported to FE and CE1, is:

```text
gapMinutes = 1440 / frequency
doseTime[i] = (startMinutes + i * gapMinutes) modulo 1440
```

Frequencies 1–4 divide 1440 evenly:

- 1 dose: 1440 minutes
- 2 doses: 720 minutes
- 3 doses: 480 minutes
- 4 doses: 360 minutes

The result is wrapped across midnight. For example:

- `22:00`, frequency `3` produces `22:00`, `06:00`, `14:00`
- `08:00`, frequency `4` produces `08:00`, `14:00`, `20:00`, `02:00`

CE2 computes `doseTimes` during create and recomputes it during update. Its stored value is authoritative.

FE creates a chronological daily schedule from the medication records, sorts by minute and medication name, and de-duplicates repeated medication-ID/time pairs. It displays exact minutes while grouping them under an hour.

Upcoming doses begin at the current minute and append tomorrow's schedule so the list rolls over midnight.

CE1's implementation similarly recomputes dose times and renders hourly rows, but the CE1 README documents an older display limitation: an exact 08:30 dose can appear under an 08:00 row.

## 11. Interaction-rule implementation

The source rule set contains six entries in [CE1/rules.json](../CE1/rules.json) and [FE/src/data/interactionRules.js](../FE/src/data/interactionRules.js).

CE1 loads `rules.json` in the browser and compares medication names. FE copies the rule objects verbatim into JavaScript.

The implementation:

- trims medication names
- compares names case-insensitively
- requires exact name equality
- compares every dose pair
- uses the shortest circular distance between two clock times
- creates a warning when the gap is shorter than the rule's minimum gap

The custom-gap behavior compares every pair of medications and uses the larger `customGapHours` value from the two records. The FE implementation de-duplicates warnings by medication-ID/time pair and gives a built-in rule explanation priority over a custom-gap explanation for the same pair.

Limitations:

- only the six hard-coded pairs are covered
- exact-name matching does not recognize strengths or variants such as `Aspirin 500mg`
- no dose-strength, patient, clinical or pharmacokinetic logic is represented
- the rule notes are educational and are not clinically validated
- the rules do not replace pharmacist or doctor advice

## 12. Taken-dose tracking

### FE

FE stores taken doses under:

```text
medisync_taken_doses_v1:<stable-user-id>
```

The value is:

```json
{
  "date": "YYYY-MM-DD",
  "doses": ["<medicationId>|<HH:MM>"]
}
```

The `date` key prevents marks from carrying into a different calendar day. FE prunes IDs that are no longer in the current schedule, so deleted medications or changed dose times lose stale marks.

Taken-dose state is not sent to CE2 and is not synchronized across browsers or devices.

### CE1

CE1 has browser-local taken-dose state. Its storage key is based on stringifying `getCurrentUser()`, producing `[object Object]` for the user object rather than a stable server ID. CE1 taken doses can therefore be shared between accounts on the same browser.

## 13. Security measures

The implemented CE2 security measures are:

- Helmet security headers
- disabled `X-Powered-By`
- CORS origin allow-list in production
- separate 10-attempt-per-15-minute limiters for signup and login
- default in-process limiter storage
- bcrypt password hashing with 10 rounds
- minimum 8-character and maximum 72-UTF-8-byte password enforcement
- JWT HS256 signing and 7-day expiry
- bearer-token verification
- server-side owner assignment
- medication field whitelisting
- cross-user record lookup using both ID and `userId`
- centralized JSON error handling
- production-only stack-trace suppression
- a 50 KB request-body limit
- production `trust proxy` set to one proxy hop

Additional limitations remain:

- the JWT is stored in local storage
- no refresh token or server-side revocation is implemented
- credential limiting is per process rather than distributed
- no account lockout or CAPTCHA is implemented
- no password-reset or account-deletion flow is implemented

## 14. Deployment architecture and environment

The [render.yaml](../render.yaml) blueprint currently configures a Render web service with:

- service name `medisync2-api`
- Node runtime
- `rootDir: CE2`
- `npm install` build command
- `npm start` start command
- `/api/health` health check
- `NODE_ENV=production`

`MONGODB_URI` and `JWT_SECRET` are marked `sync: false` and must be supplied through the Render environment. `CLIENT_URL` is an exact-origin setting.

The source also documents these environment variables:

| Variable | Used by | Required behavior |
|---|---|---|
| `MONGODB_URI` | CE2 | Required for startup |
| `JWT_SECRET` | CE2 | Required for issuing and verifying JWTs |
| `PORT` | CE2 | Optional, default `5000` |
| `NODE_ENV` | CE2 | Optional; unset is treated differently by CORS/error startup paths depending on the current code |
| `CLIENT_URL` | CE2 | Comma-separated exact browser origins |
| `VITE_API_BASE_URL` | FE | Optional API base URL, no trailing slash |

FE can be built into static files. BrowserRouter requires the host to rewrite unknown paths to `index.html`. CE1 can be served as static files, but it must be served over HTTP rather than `file://` because it fetches `rules.json`.

Real deployment success is not verified by source inspection alone. In particular, Render/Atlas connectivity and a live deployed service were not verified during this documentation audit.

## 15. Known limitations and future improvements

Known source-backed limitations include:

- interaction rules are a small, unvalidated educational rule set
- exact-name matching can miss medicine names with strengths or variants
- JWTs in local storage are exposed to XSS
- no refresh tokens or server-side revocation
- FE taken-dose state is browser-local
- CE1 taken-dose state may be shared across accounts on one browser
- no reminders, notifications, medication history or adherence reporting
- no password reset, email verification or account deletion
- no pagination for medication lists
- rate limiting is in-memory and process-local
- FE has no lint/type-check/component-test setup in the supplied configuration
- the FE build is environment-dependent because `VITE_API_BASE_URL` is baked into the bundle
- CE1 still has the 6-versus-8-character signup mismatch

Potential future improvements should be phased and verified rather than claimed as current behavior. Those improvements include HTTP-only secure cookies with CSRF protection, refresh or revocation support, server-side adherence storage, stronger interaction data, pagination, CI/test automation and production accessibility testing.

