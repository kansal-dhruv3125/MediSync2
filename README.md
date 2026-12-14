# 💊 MediSync2 — Medication Dosage & Interaction Scheduler

MediSync2 is an educational full-stack medication management project. A user signs up,
signs in, and keeps a list of medicines. From each medicine's first dose time and daily
frequency the app generates a 24-hour schedule, shows the next doses, warns when doses of
two known medicines fall too close together, and lets the user tick doses off as taken.

> ⚠️ **Disclaimer:** MediSync2 is a college project, **not a medical device**. The
> interaction warnings come from six hand-written rules in a small data file
> (`CE1/rules.json`, mirrored in `FE/src/data/interactionRules.js`). They are **not
> clinically validated**, not exhaustive, and not a substitute for a pharmacist or doctor.

---

## Table of contents

- [Problem statement](#problem-statement)
- [Features](#features)
- [Technology stack](#technology-stack)
- [Architecture and data flow](#architecture-and-data-flow)
- [The three deliverables: CE1, CE2, FE](#the-three-deliverables-ce1-ce2-fe)
- [Folder structure](#folder-structure)
- [Local installation](#local-installation)
- [Environment variables](#environment-variables)
- [API overview](#api-overview)
- [Testing](#testing)
- [Deployment](#deployment)
- [Known limitations](#known-limitations)
- [Documentation index](#documentation-index)

---

## Problem statement

People who take several medicines a day have three practical problems: remembering
*when* each dose is due, keeping enough *time between* medicines that interfere with each
other, and simply *seeing* the whole day at a glance. Paper lists and phone alarms solve
none of these together, and they cannot warn about spacing.

MediSync2 addresses the first two problems at an educational scale: a schedule computed
from simple inputs (first dose time + doses per day), a single chronological day view, and
spacing warnings from a small, honest, explicitly non-clinical rule set.

---

## Features

**Accounts and sessions**

- Sign up with username + email + password (bcrypt hash, 10 rounds; passwords 8+ characters
  and at most 72 UTF-8 bytes — the bcrypt input limit).
- Log in with username **or** email; the API returns a JWT.
- Session verified against `GET /api/auth/me` on every page load, so a stale or tampered
  token sends the user back to the login page instead of showing an empty dashboard.
- Log out clears the session; the dashboard is not reachable afterwards.

**Medications (per user, stored in MongoDB)**

- Add, edit and delete medicines (name, dose, frequency 1–4, first dose time, optional
  custom gap, optional notes).
- Dose times are computed by the **backend** (`doseTimes`) so the stored record is
  authoritative; the frontend recomputes them only as a fallback.
- Every record is scoped to `userId`; a request for someone else's medication returns
  `404`, never the record.

**Schedule and warnings**

- 24-hour timeline in chronological order, grouped by hour, with exact minutes preserved.
- "Upcoming doses" view that rolls over midnight into tomorrow.
- Interaction warnings for the six built-in rule pairs, plus the user's own minimum gap
  (`customGapHours`, 0–12 h) between any two medicines.
- Mark / undo a dose as taken; the mark survives a refresh (stored per user in this browser).

**Quality**

- 65 backend tests, 47 frontend logic tests, an API smoke test, and Phase 5 end-to-end,
  security and browser verification checks (see
  [`docs/TESTING-REPORT.md`](docs/TESTING-REPORT.md)).

  Automated axe/Lighthouse accessibility scanning was not available and was not performed.

---

## Technology stack

| Layer | Technology |
| --- | --- |
| CE1 (frontend deliverable) | HTML5, CSS3, vanilla JavaScript, no build step |
| FE (React frontend) | React 19, React Router 7, Vite 8, plain CSS |
| CE2 (backend deliverable) | Node.js, Express 5, MVC-style layout |
| Database | MongoDB (local for development, MongoDB Atlas for a deployment) via Mongoose 9 |
| Auth | JWT (`jsonwebtoken`, 7-day expiry) + `bcryptjs` |
| Backend hardening | `helmet`, `cors` allow-list, `express-rate-limit` |
| Testing | `node --test` (backend + frontend logic), `supertest`, `mongodb-memory-server`, smoke test, Chrome DevTools Protocol harnesses |
| Deployment | Render (backend blueprint in `render.yaml`), any static host (frontends) |

No CSS framework, no state-management library and no test framework dependency were added:
the project uses what ships with Node, React and Express.

---

## Architecture and data flow

```
 ┌───────────────────────────────┐        ┌──────────────────────────────┐
 │  CE1 (HTML/CSS/JS, no build)   │        │  FE (React + Vite)           │
 │  index / login / signup        │        │  /login /signup /dashboard   │
 └───────────────┬───────────────┘        └───────────────┬──────────────┘
                 │  fetch + Bearer JWT                    │  fetch + Bearer JWT
                 └───────────────┬────────────────────────┘
                                 ▼
                 ┌────────────────────────────────┐
                 │  CE2 — Express 5 REST API      │
                 │  routes → controllers → models  │
                 │  JWT middleware, rate limiting, │
                 │  CORS allow-list, error handler │
                 └───────────────┬────────────────┘
                                 ▼
                 ┌────────────────────────────────┐
                 │  MongoDB: users, medications   │
                 └────────────────────────────────┘
```

One request, end to end:

1. The browser sends `fetch` with `Authorization: Bearer <jwt>`.
2. Express parses JSON, applies security headers and the CORS allow-list.
3. `requireAuth` verifies the token signature and loads the user; failures return `401`.
4. The controller whitelists input fields, validates them, and calls Mongoose scoped by
   `req.user.id`.
5. The controller responds with a `{ success, message, data }` envelope; errors bubble to
   one central error handler that never leaks stack traces in production.

The frontend never computes anything the server owns: after every create/update/delete it
refetches the list, so the UI cannot drift from the database.

---

## The three deliverables: CE1, CE2, FE

The project is deliberately organised as three separately examinable pieces.

| Folder | What it is | Why it is separate |
| --- | --- | --- |
| **`CE1/`** | The original hand-written frontend: `index.html`, `login.html`, `signup.html`, `style.css`, `rules.json` and vanilla JS modules including `js/api.js` (base URL + fetch helper) and `script.js` (schedule engine, rendering, CRUD). | Shows the scheduling and rule logic without any framework. It runs from any static server and calls the same CE2 API. |
| **`CE2/`** | The backend copy used for evaluation: Express app factory, MVC folders, JWT auth, rate limiting, CORS allow-list, central error handling, 65 tests, smoke test. | It is a frozen, hardened, self-contained API deliverable. `render.yaml` points here. |
| **`FE/`** | The React rewrite of the same product: routing, auth context, API client, schedule/taken-dose logic (ported from CE1 with tests), components and pages. | Demonstrates the same features in a component framework, with a componentised UI and a test suite for the pure logic. |

`backend/` and `frontend/` are the **original** project folders. They are kept exactly as
they were and are not part of the evaluated CE1/CE2/FE set: `CE2/` and `CE1/` are their
cleaned-up deliverables. `backend/.env` is git-ignored and holds real credentials — it is
never copied into CE2 or FE.

### How CE1 and FE resolve the API URL

- **CE1** (`CE1/js/api.js`): `window.MEDISYNC_API_URL` → `localStorage.medisync_api_url` →
  `http://localhost:5000` on localhost → `https://medisync2-api.onrender.com` otherwise.
- **FE** (`FE/src/lib/api.js`): `import.meta.env.VITE_API_BASE_URL`, falling back to
  `http://localhost:5000` in development. Vite inlines this at **build** time.

---

## Folder structure

```text
MediSync2/
├── CE1/                     frontend deliverable (no build step)
│   ├── index.html           dashboard shell
│   ├── login.html / signup.html
│   ├── js/api.js            base URL resolution, apiRequest, ApiError
│   ├── auth.js              session helpers (requireLogin, verifySession)
│   ├── script.js            schedule engine, rendering, medication CRUD
│   ├── login.js / signup.js
│   ├── rules.json           6 interaction rules
│   ├── style.css
│   └── README.md
├── CE2/                     backend deliverable
│   ├── server.js            dotenv, DB connect, listen, graceful shutdown
│   ├── app.js               Express app factory (middleware, routes, errors)
│   ├── config/db.js
│   ├── controllers/         authController.js, medicationController.js
│   ├── models/              User.js, Medication.js
│   ├── routes/              authRoutes.js, medicationRoutes.js, index.js
│   ├── middleware/          authMiddleware.js, errorMiddleware.js, rateLimitMiddleware.js
│   ├── tests/               65 tests (node --test + supertest)
│   ├── smoke-test.js        API checks against a running instance
│   ├── .env.example
│   └── README.md
├── FE/                      React frontend
│   ├── src/
│   │   ├── pages/           LoginPage, SignupPage, DashboardPage
│   │   ├── components/      MedicationForm, MedicationCard, ScheduleTimeline,
│   │   │                    UpcomingDoses, InteractionWarnings, guards, layout
│   │   ├── context/         AuthContext.jsx
│   │   ├── hooks/           useMedications, useTakenDoses, useNow
│   │   ├── lib/             api.js, schedule.js, interactions.js, takenDoses.js,
│   │   │                    validation.js, medicationValidation.js
│   │   ├── data/            interactionRules.js (copy of CE1 rules.json)
│   │   └── styles/global.css
│   ├── tests/               schedule, interactions, takenDoses (47 tests)
│   ├── vite.config.js
│   └── .env.example
├── docs/                    architecture, API, testing and evaluation documents
├── backend/ frontend/       ORIGINAL project folders (unchanged, not evaluated)
├── postman/                 Postman collection
├── render.yaml              Render blueprint (rootDir: CE2)
└── README.md                this file
```

---

## Local installation

Requirements: **Node.js 18+** (tested on Node 22/26) and **MongoDB** running locally, or a
MongoDB Atlas connection string.

```bash
# 1. Backend (CE2)
cd CE2
npm install
cp .env.example .env          # then fill MONGODB_URI and JWT_SECRET
npm start                     # http://localhost:5000

# 2. React frontend (FE) — in a second terminal
cd FE
npm install
cp .env.example .env          # VITE_API_BASE_URL=http://localhost:5000
npm run dev                   # http://localhost:5173

# 3. Classic frontend (CE1) — in a third terminal, no install needed
npx serve CE1 -l 8080         # or any static file server
```

For CE1 on `http://localhost:8080` and FE on `http://localhost:5173`, CE2 must allow both
browser origins:

```bash
CLIENT_URL=http://localhost:8080,http://localhost:5173
```

Useful checks: `curl http://localhost:5000/api/health` should report
`"databaseConnected": true`.

### Environment variables

**CE2 (`CE2/.env`)**

| Variable | Required | Meaning |
| --- | --- | --- |
| `MONGODB_URI` | yes | Full connection string, database name included. The API refuses to start without it. |
| `JWT_SECRET` | yes | Long random string, unique per environment. Changing it invalidates all issued tokens. |
| `PORT` | no | Defaults to `5000`. Hosting platforms inject their own. |
| `NODE_ENV` | no | `development` (default) or `production`. Production hides error details, enforces the CORS allow-list and trusts one proxy hop. |
| `CLIENT_URL` | production | Comma-separated exact browser origins allowed to call the API. Unknown origins get `403`. |

**FE (`FE/.env`)**

| Variable | Required | Meaning |
| --- | --- | --- |
| `VITE_API_BASE_URL` | no | CE2 base URL, no trailing slash. Defaults to `http://localhost:5000`. Only `VITE_*` values reach the browser bundle — never put secrets here. |

Never commit `.env` files. Only the `.env.example` templates belong in git.

---

## API overview

Base URL: `http://localhost:5000/api`. All responses use
`{ "success": boolean, "message": string, "data"?: object, "errors"?: string[] }`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | – | Liveness and database status |
| `POST` | `/auth/signup` | – | Create an account, returns user + token (rate limited) |
| `POST` | `/auth/login` | – | Username **or** email + password, returns user + token (rate limited) |
| `GET` | `/auth/me` | Bearer | Current user for the supplied token |
| `GET` | `/medications` | Bearer | The caller's medications, newest first |
| `POST` | `/medications` | Bearer | Create one; the server computes `doseTimes` |
| `GET` | `/medications/:id` | Bearer | One medication owned by the caller |
| `PUT` | `/medications/:id` | Bearer | Partial update; `doseTimes` recomputed |
| `DELETE` | `/medications/:id` | Bearer | Delete one owned medication |

Status codes: `200` / `201` success, `400` validation, `401` missing/invalid/expired token or
wrong credentials, `403` origin not allowed, `404` unknown route or not your record, `409`
duplicate username/email, `413` body too large, `429` too many auth attempts (10 per 15
minutes per IP), `500` unexpected error.

Request and response examples, field rules and curl snippets:
[`docs/API-DOCUMENTATION.md`](docs/API-DOCUMENTATION.md).

---

## Testing

```bash
# Backend unit/integration tests (65) — in-memory MongoDB, no external DB needed
cd CE2 && npm test

# Backend smoke test against a running API (creates and deletes its own user)
cd CE2 && npm run smoke-test

# Frontend logic tests (47) — schedule maths, interaction matching, taken-dose pruning
cd FE && npm test

# Frontend production build
cd FE && npm run build
```

Phase 5 verification drove a real Chrome session through 33 E2E assertions, ran a 30-check
security harness, verified two-browser-profile isolation with 9 assertions, and verified local
Vite SPA routing with 12 assertions. It also covered 1440 / 1024 / 768 / 390 px layouts and
basic manual accessibility checks. Exact results, commands and limitations:
[`docs/TESTING-REPORT.md`](docs/TESTING-REPORT.md).

Automated axe/Lighthouse scanning was not performed because neither checker was available
locally and no dependency was installed.

---

## Deployment

**Nothing is deployed.** This section describes the intended path and its prerequisites.

**Backend (CE2) on Render** — `render.yaml` is a blueprint with `rootDir: CE2`,
`buildCommand: npm install`, `startCommand: npm start`, health check `/api/health`, and
`NODE_ENV=production`. Two values must be set in the dashboard and are deliberately marked
`sync: false` so they are never stored in git: `MONGODB_URI` and `JWT_SECRET`. `CLIENT_URL`
must list every browser origin that will call the API. Deployment is blocked only by the
repository state: the blueprint fails while `CE2/` is not committed to the repository.

**Database** — MongoDB Atlas free tier. Create a database user, allow the Render egress
addresses (or `0.0.0.0/0` for a demo), and copy the SRV connection string into
`MONGODB_URI` with the database name before any query parameters.

**Frontends** — `FE` is a static build (`npm run build` → `FE/dist`) deployable to any
static host; because it uses `BrowserRouter`, the host needs a rewrite of unknown paths to
`/index.html`. `VITE_API_BASE_URL` is baked in at build time, so set it before building.
CE1 is plain static files; add its origin to `CLIENT_URL`.

---

## Known limitations

- **Not clinically validated.** Six rule pairs, exact name matching (a medicine entered as
  "Aspirin 500mg" does not match the "Aspirin" rule), no dose-strength or patient-factor
  logic. Educational use only.
- **JWT in `localStorage`.** Readable by any script on the origin (XSS), 7-day expiry, no
  server-side revocation or refresh-token rotation. HttpOnly cookies with CSRF protection
  would be the production choice.
- **Taken-dose state is browser-local** (`medisync_taken_doses_v1:<userId>`), not synced
  across devices and cleared if browser storage is cleared.
- **Schedule model is simple:** one daily pattern per medicine (`gap = 1440 / frequency`
  minutes), no as-needed medicines, no courses, no weekly patterns, no time zones.
- **No password reset, email verification, or account deletion.**
- **Rate limiting is per IP in memory**, so it resets on restart and is per instance.
- `VITE_API_BASE_URL` is fixed at build time; changing the API host requires a rebuild.
- The frontend has **no lint/type checking and no component-level tests** — only the pure
  logic modules are covered by automated tests. UI behaviour was verified manually and with
  CDP harnesses.
- **`CE1/signup.js` still enforces the old 6-character minimum**, while `CE2` and `FE`
  require 8. CE1 was preserved as an evaluation deliverable, so this known inconsistency was
  left in place rather than quietly altered before review.
- No refresh tokens, no audit log, no admin interface, no pagination (a user with hundreds
  of medicines loads them all).

---

## Documentation index

| Document | Contents |
| --- | --- |
| [`docs/PROJECT-ARCHITECTURE.md`](docs/PROJECT-ARCHITECTURE.md) | Layers, request lifecycle, data model, scheduling and interaction algorithms, security design |
| [`docs/API-DOCUMENTATION.md`](docs/API-DOCUMENTATION.md) | Every endpoint with payloads, responses and error cases |
| [`docs/TESTING-REPORT.md`](docs/TESTING-REPORT.md) | Test strategy, suite counts, Phase 5 E2E/security/responsive/accessibility results, how to reproduce |
| [`docs/EVALUATION-GUIDE.md`](docs/EVALUATION-GUIDE.md) | Viva-oriented explanation of every design decision and limitation |
| [`PHASE-5-REPORT.md`](PHASE-5-REPORT.md) | Final local Phase 5 verification report (counts, evidence, limitations and readiness) |
