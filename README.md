<div align="center">

# 💊 MediSync2 — Medication Dosage & Interaction Scheduler

**Full-stack medication scheduling, 24-hour timeline planning, and drug-spacing awareness application.**

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![JWT](https://img.shields.io/badge/Auth-JWT%20%2B%20bcrypt-000000?logo=jsonwebtokens&logoColor=white)](https://jwt.io/)
[![Render](https://img.shields.io/badge/Deploy-Render%20Blueprint-46E3B7?logo=render&logoColor=black)](./render.yaml)

[GitHub Repository](https://github.com/kansal-dhruv3125/MediSync2) · [API Documentation](#-api-documentation) · [Installation & Setup](#-installation-and-setup) · [Deployment Guide](#-deployment-guide)

</div>

> **Educational Project Notice:** MediSync2 is a college/portfolio full-stack project, **not a medical device**. Drug interaction checks are driven by six predefined, non-clinical spacing rules and exact-name matching. See the [Medical Disclaimer](#-disclaimer).

---

## 📑 Table of Contents

1. [About the Project](#-about-the-project)
2. [Key Features](#-key-features)
3. [Technology Stack](#-technology-stack)
4. [System Architecture](#-system-architecture)
5. [Project Folder Structure](#-project-folder-structure)
6. [Installation and Setup](#-installation-and-setup)
7. [Environment Variables](#-environment-variables)
8. [Application Workflow](#-application-workflow)
9. [API Documentation](#-api-documentation)
10. [Database Design](#-database-design)
11. [Testing](#-testing)
12. [Deployment Guide](#-deployment-guide)
13. [Security Implementation](#-security-implementation)
14. [Limitations and Future Enhancements](#-limitations-and-future-enhancements)
15. [Disclaimer](#-disclaimer)
16. [Author and Contribution](#-author-and-contribution)

---

## 📖 About the Project

**MediSync2** is a full-stack medication management and scheduling platform built around a hardened Express 5 + MongoDB REST API (`CE2/`) and two interchangeable client implementations: a modern **React 19 + Vite** single-page application (`FE/`) and a dependency-free **HTML/CSS/Vanilla JavaScript** frontend (`CE1/`).

### The Problem It Solves

Managing multiple daily medications introduces three practical challenges:

1. **Remembering exact dose intervals** across a 24-hour cycle (including doses that wrap past midnight).
2. **Maintaining safe spacing between medications** that should not be taken at the same time (for example, Calcium and Iron, or Warfarin and Aspirin).
3. **Keeping a clean, personal, chronological view** of upcoming and completed doses for the day.

### Intended Users

- Individuals tracking multiple daily medications or supplements.
- Caregivers organizing daily dosage schedules.
- Recruiters, reviewers, and developers evaluating full-stack MVC architecture, JWT authentication, input hardening, and React/Vanilla JS frontend engineering.

---

## ✨ Key Features

All features listed below are verified directly against the codebase:

- **User Registration & Login:** Accounts require a unique `username` (3–30 alphanumeric/underscore characters), a valid unique `email`, and a `password`. Users can log in with either their **username or email**.
- **Secure Password Hashing:** Passwords are hashed using `bcryptjs` (10 salt rounds) with a minimum of 8 characters and a strict **72-byte UTF-8 maximum** enforced on both signup and login to prevent silent bcrypt truncation.
- **JWT-Based Authentication:** Login and signup issue signed HS256 JSON Web Tokens (7-day expiry). Protected routes validate the `Authorization: Bearer <token>` header, and clients verify stored sessions against `GET /api/auth/me` on startup.
- **Personalized Medication Management (CRUD):** Authenticated users can create, view, edit, and delete medications (`name`, `dose`, `frequency`, `startTime`, optional `customGapHours`, and optional `notes`).
- **Authoritative 24-Hour Schedule Generation:** For frequencies `1–4` doses/day starting at `startTime` (`HH:MM`), dose times are spaced evenly across 1,440 minutes and wrapped cleanly past midnight. `CE2` computes and persists `doseTimes` server-side so stored records remain authoritative.
- **Chronological Timeline & Upcoming Doses:** `FE/` builds a chronological 24-hour schedule sorted by time and medication name, displays an **Upcoming Doses** panel that rolls over into tomorrow after the day's last dose, and refreshes live with a minute ticker (`useNow`). `CE1/` renders an hourly schedule grid and highlights the current hour.
- **Rule-Based Drug Interaction Warnings:** Checks scheduled dose pairs using the shortest circular 24-hour distance against six predefined interaction rules (`CE1/rules.json` and `FE/src/data/interactionRules.js`).
- **Custom Minimum Time-Gap Configuration:** Users can configure `customGapHours` (`0–12` hours) on any medication; both `FE` and `CE1` flag dose pairs across medications that fall closer than the required gap (de-duplicated so a pair is reported once).
- **Taken / Pending Dose Tracking:**
  - `FE/` lets users toggle each scheduled dose between **Taken** and **Pending**, persisted per user and per calendar day in browser `localStorage` (`medisync_taken_doses_v1:<userId>`) and automatically pruned when medications or dose times change.
  - `CE1/` persists taken-dose state in browser `localStorage` (`takenDoses_*`).
- **Strict User-Specific Data Protection:** Every medication query is scoped by `userId` extracted from the verified JWT (`Medication.findOne({ _id, userId })`). Attempting to access another user's record returns `404` without leaking record existence.

---

## 🛠 Technology Stack

| Category | Technologies & Purpose |
| --- | --- |
| **React Frontend (`FE/`)** | React 19, React Router DOM 7 (`HashRouter`), Vite 8 (`@vitejs/plugin-react`), plain CSS with design tokens |
| **Classic Frontend (`CE1/`)** | HTML5, CSS3, Vanilla JavaScript (zero build step, `fetch` API wrapper) |
| **Backend (`CE2/`)** | Node.js (18+ recommended), Express 5 (`express@^5.3.0`), MVC architecture (`routes` → `controllers` → `models`) |
| **Database** | MongoDB / MongoDB Atlas via Mongoose 9 (`mongoose@^9.11.4`, `strictQuery: true`) |
| **Auth & Security** | `jsonwebtoken` (HS256, 7d expiry), `bcryptjs` (10 rounds), `helmet`, `cors` (allow-list), `express-rate-limit` |
| **Development Tools** | `dotenv`, `nodemon`, `vite`, Node/PowerShell Atlas password helper scripts (`CE2/scripts/`) |
| **Testing Tools** | Node built-in test runner (`node:test`), `supertest`, `mongodb-memory-server`, HTTP smoke test (`CE2/smoke-test.js`), optional Chrome/Puppeteer E2E script (`CE2/e2e-browser.js`) |
| **Deployment** | Render Blueprint ([`render.yaml`](./render.yaml)) for `CE2` API; static hosting / GitHub Pages (`base: "/MediSync2/"`) for `FE` and `CE1` |

---

## 🏗 System Architecture

MediSync2 separates presentation (`FE/` and `CE1/`) from persistence and authorization (`CE2/`). Neither frontend connects to MongoDB directly; every state-changing operation routes through the centralized `apiRequest` client to the Express REST API.

```mermaid
flowchart LR
    U["User (Browser)"] --> FE["Frontend Client (FE React + Vite / CE1 Vanilla JS)"]
    FE --> API["API Helper (FE/src/lib/api.js | CE1/js/api.js)"]
    API -->|"HTTPS / JSON + Bearer JWT"| EXP["Express 5 App (CE2/app.js - Helmet, CORS, 50kb JSON)"]
    EXP --> RT["Routes (CE2/routes/ - /api/auth and /api/medications)"]
    RT --> MW["Middleware (rateLimitMiddleware and requireAuth)"]
    MW --> CTRL["Controllers (CE2/controllers/ - auth and medication)"]
    CTRL --> MOD["Mongoose Models (User and Medication)"]
    MOD --> DB[("MongoDB / MongoDB Atlas")]
```

### Authentication Flow

1. User submits signup or login credentials from `FE` (`/signup` or `/login`) or `CE1` (`signup.html` or `login.html`).
2. `CE2` applies per-IP rate limiting (`10` attempts / `15` minutes per endpoint), validates fields, checks `bcryptjs` hash, and returns `{ user, token }`.
3. Client stores the JWT in `localStorage` (`medisync_token`) and cached user (`medisync_user`).
4. On subsequent loads, `AuthContext` (`FE`) or `verifySession()` (`CE1`) calls `GET /api/auth/me` with `Authorization: Bearer <token>`. A `401` clears the local session and redirects to login.

### Medication Management Flow

1. User opens the Dashboard (`FE`: `/dashboard`, `CE1`: `index.html`) and submits a medication form.
2. Client validates inputs locally and sends `POST /api/medications` or `PUT /api/medications/:id` with the Bearer JWT.
3. `requireAuth` extracts `req.user.id` from the JWT; `medicationController` whitelists allowed fields (`name`, `dose`, `frequency`, `startTime`, `customGapHours`, `notes`), ignores any client-supplied `userId`, and computes `doseTimes` server-side.
4. Client refetches `GET /api/medications` after mutations so UI state stays synchronized with MongoDB, then evaluates interaction warnings and daily schedule locally.

---

## 📂 Project Folder Structure

> **Repository Note:** Earlier legacy folders (`backend/`, `frontend/`, `postman/`, and `docs/`) were removed from the repository history so the active codebase consists cleanly of the three deliverables (`CE1/`, `CE2/`, `FE/`) and root deployment/configuration files.

```text
MediSync2/
├── CE1/                                # Classic HTML/CSS/Vanilla JS frontend (no build step)
│   ├── js/
│   │   └── api.js                      # Base URL resolution, apiRequest(), ApiError, 401 hook
│   ├── auth.js                         # localStorage session helpers & verifySession()
│   ├── index.html                      # Main dashboard shell
│   ├── login.html / login.js           # Login view and handler
│   ├── signup.html / signup.js         # Signup view and handler
│   ├── rules.json                      # 6 predefined drug-interaction spacing rules
│   ├── script.js                       # Schedule engine, interaction checks, CRUD UI
│   ├── style.css                       # Application styles
│   └── README.md                       # CE1-specific documentation
│
├── CE2/                                # Hardened Express 5 + MongoDB REST API
│   ├── config/
│   │   └── db.js                       # MongoDB URI validation & Mongoose connection
│   ├── controllers/
│   │   ├── authController.js           # signup, login, me (bcrypt + JWT)
│   │   └── medicationController.js     # Whitelisted CRUD, ownership checks, computeDoseTimes()
│   ├── middleware/
│   │   ├── authMiddleware.js           # Bearer JWT verification (sets req.user.id)
│   │   ├── errorMiddleware.js          # JSON 404 & centralized error handler
│   │   └── rateLimitMiddleware.js      # Per-IP limiters (10 req / 15 min) on login & signup
│   ├── models/
│   │   ├── User.js                     # Unique lowercase username/email, passwordHash (select:false)
│   │   └── Medication.js               # User-scoped medication schema + toJSON transform
│   ├── routes/
│   │   ├── index.js                    # Mounts /auth and /medications under /api
│   │   ├── authRoutes.js               # /api/auth/signup, /login, /me
│   │   └── medicationRoutes.js         # /api/medications/* (all protected by requireAuth)
│   ├── scripts/
│   │   ├── enter-atlas-password.js     # Interactive Atlas URI URL-encoder (Node)
│   │   └── enter-atlas-password.ps1    # Interactive Atlas URI URL-encoder (PowerShell)
│   ├── tests/
│   │   ├── helpers/
│   │   │   ├── test-app.js             # App instance helper for isolated tests
│   │   │   └── test-db.js              # mongodb-memory-server lifecycle helpers
│   │   ├── auth.test.js                # Auth, validation, duplicate, JWT & password tests
│   │   ├── medications.test.js         # CRUD, doseTimes, mass-assignment & isolation tests
│   │   ├── rate-limit.test.js          # Login/signup 429 rate-limit tests
│   │   └── security.test.js            # Helmet headers, CORS allow-list, error hygiene & 413 tests
│   ├── .env.example                    # Backend environment template
│   ├── .gitignore                      # Ignores .env* and node_modules
│   ├── app.js                          # createApp() Express factory (no side effects on import)
│   ├── server.js                       # Entry point: dotenv, connectDB(), listen(), graceful shutdown
│   ├── smoke-test.js                   # End-to-end HTTP smoke test against a local DB
│   ├── dev-static-server.js            # Legacy static dev server helper (points to ../frontend)
│   ├── e2e-browser.js                  # Optional headless-Chrome E2E script (points to ../frontend)
│   ├── package.json                    # Scripts and dependencies
│   └── README.md                       # CE2-specific documentation
│
├── FE/                                 # Modern React 19 + Vite 8 frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── AuthLayout.jsx          # Split-screen auth shell
│   │   │   ├── InteractionWarnings.jsx # Displays rule & custom-gap spacing warnings
│   │   │   ├── LoadingScreen.jsx       # Shown while verifying stored JWT session
│   │   │   ├── MedicationCard.jsx      # Medication details, edit trigger, confirmed delete
│   │   │   ├── MedicationForm.jsx      # Add/edit form with client-side validation
│   │   │   ├── ProtectedRoute.jsx      # Redirects unauthenticated visitors to /login
│   │   │   ├── PublicOnlyRoute.jsx     # Redirects signed-in users to /dashboard
│   │   │   ├── ScheduleTimeline.jsx    # 24-hour chronological schedule with Taken toggles
│   │   │   └── UpcomingDoses.jsx       # Next 4 doses from current time (rolls into tomorrow)
│   │   ├── context/
│   │   │   └── AuthContext.jsx         # Auth state, login, signup, logout, /me verification
│   │   ├── data/
│   │   │   └── interactionRules.js     # 6 interaction rules mirrored verbatim from CE1/rules.json
│   │   ├── hooks/
│   │   │   ├── useMedications.js       # Fetches & mutates medications via CE2 API
│   │   │   ├── useNow.js               # Minute-interval clock for live upcoming doses & rollover
│   │   │   └── useTakenDoses.js        # Syncs per-user daily taken state with localStorage
│   │   ├── lib/
│   │   │   ├── api.js                  # apiRequest(), ApiError, authApi, medicationsApi
│   │   │   ├── interactions.js         # findInteractionWarnings() (rule + custom gap checks)
│   │   │   ├── medicationValidation.js # Medication input rules mirroring CE2
│   │   │   ├── schedule.js             # computeDoseTimes(), buildDailySchedule(), getUpcomingDoses()
│   │   │   ├── takenDoses.js           # localStorage read/write/toggle/prune helpers
│   │   │   └── validation.js           # Signup/login validation helpers
│   │   ├── pages/
│   │   │   ├── DashboardPage.jsx       # Stats, upcoming doses, timeline, warnings, med cards
│   │   │   ├── LoginPage.jsx           # Login page
│   │   │   └── SignupPage.jsx          # Signup page
│   │   ├── styles/
│   │   │   └── global.css              # Design tokens and responsive layout styles
│   │   ├── App.jsx                     # Route configuration + AuthProvider
│   │   └── main.jsx                    # React root with HashRouter
│   ├── tests/
│   │   ├── interactions.test.js        # Interaction & custom-gap logic tests
│   │   ├── schedule.test.js            # Dose math, sorting & midnight rollover tests
│   │   └── takenDoses.test.js          # Per-user key, day reset & pruning tests
│   ├── .env.example                    # Frontend environment template (VITE_API_BASE_URL)
│   ├── .gitignore                      # Ignores node_modules/, dist/, .env*
│   ├── index.html                      # Vite HTML entry
│   ├── package.json                    # Scripts and React/Vite dependencies
│   ├── vite.config.js                  # Vite config (port 5173, base: "/MediSync2/")
│   └── README.md                       # FE-specific documentation
│
├── .gitignore                          # Root ignores (node_modules, .env, keys, logs, /backend/.env)
├── render.yaml                         # Render Blueprint for CE2 backend deployment
└── README.md                           # This file
```

---

## 💻 Installation and Setup

### Prerequisites

- **Node.js 18+** (tested on Node 22 / 26) and **npm**
- **MongoDB** (either a local `mongod` instance or a free **MongoDB Atlas** cluster)
- **Git**

### 1. Clone the Repository

```bash
git clone https://github.com/kansal-dhruv3125/MediSync2.git
cd MediSync2
```

### 2. Set Up and Start the Backend (`CE2/`)

```bash
cd CE2
npm install
cp .env.example .env    # PowerShell: Copy-Item .env.example .env
```

Edit `CE2/.env` with your MongoDB connection string, a generated JWT secret, and allowed frontend origins:

```bash
# Generate a strong JWT_SECRET:
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

> **MongoDB Atlas Tip:** If your Atlas database password contains special characters (`@`, `:`, `/`, `?`, `#`, `[`, `]`, `%`), run `npm run enter-password:node` (or `npm run enter-password` on Windows PowerShell) inside `CE2/` to URL-encode the URI safely into `CE2/.env`.

Start the API server:

```bash
npm run dev    # Runs with nodemon for development
# or
npm start      # Runs node server.js
```

Verify the server is running and connected to MongoDB:

```bash
curl http://localhost:5000/api/health
```

Expected response includes `"databaseConnected": true`.

### 3. Set Up and Start the React Frontend (`FE/`)

Open a **second terminal** from the repository root:

```bash
cd FE
npm install
cp .env.example .env    # PowerShell: Copy-Item .env.example .env
npm run dev
```

Vite serves the app on port `5173` with `base: "/MediSync2/"`:
- Open `http://localhost:5173/MediSync2/#/login` (or `http://localhost:5173/MediSync2/`).
- Ensure `CE2/.env` includes `http://localhost:5173` in `CLIENT_URL` (for example: `CLIENT_URL=http://localhost:5173,http://localhost:8080`) so CORS allows browser requests.

### 4. Optional: Run the Classic Vanilla JS Frontend (`CE1/`)

`CE1/` requires no build step or `npm install`. Serve it over HTTP (not `file://`, because `rules.json` is loaded via `fetch` and `Origin: null` fails CORS):

```bash
# From the repository root:
python -m http.server 8080 --directory CE1
# or: npx serve CE1 -l 8080
```

Open `http://localhost:8080/index.html` (make sure `http://localhost:8080` is listed in `CLIENT_URL` inside `CE2/.env`).

---

## 🔐 Environment Variables

Never commit `.env` files to Git. Both `CE2/.env.example` and `FE/.env.example` are provided as safe templates.

### Backend (`CE2/.env`)

| Variable | Purpose | Example Placeholder | Required |
| --- | --- | --- | --- |
| `PORT` | HTTP port bound by `server.js` (do not set manually on Render; platform injects it) | `5000` | No (defaults to `5000`) |
| `NODE_ENV` | `development` shows stack traces & relaxes CORS if `CLIENT_URL` is empty; `production` hides stacks, enforces `CLIENT_URL`, and enables `trust proxy` | `development` | Recommended (`production` in prod) |
| `MONGODB_URI` | Full MongoDB / Atlas connection string including database name (defaults to `medisync` if omitted in path) | `mongodb+srv://<user>:<encoded_password>@<cluster-host>/medisync` | **Yes** (process exits with code `1` if missing/invalid) |
| `JWT_SECRET` | Secret key for signing/verifying HS256 JWTs | `<96-char-hex-string>` | **Yes** (auth returns `500` if missing) |
| `CLIENT_URL` | Comma-separated exact browser origins (`scheme://host[:port]`, no trailing slash or wildcards) allowed by CORS | `http://localhost:5173,http://localhost:8080` | **Yes in production** (browser requests from unlisted origins get `403`) |

### React Frontend (`FE/.env`)

| Variable | Purpose | Example Placeholder | Required |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Base URL of the `CE2` API (no trailing slash). Inlined into the browser bundle at build time — **never store secrets in `VITE_*` variables**. | `http://localhost:5000` | No in local dev (defaults to `http://localhost:5000`); **Yes for production builds** |

---

## 🔄 Application Workflow

1. **User Registration (`POST /api/auth/signup`):**
   - `FE` (`SignupPage.jsx`) or `CE1` (`signup.js`) validates inputs locally and sends `{ username, email, password }`.
   - `CE2` normalizes `username` and `email` to lowercase, checks uniqueness with case-insensitive collation, hashes `password` with `bcryptjs` (10 rounds), creates the `User` document, and returns `{ user, token }`.
2. **User Login (`POST /api/auth/login`):**
   - User submits `{ identifier, password }` (`identifier` can be username or email).
   - `CE2` fetches the user with `.select("+passwordHash")`, compares hashes via `bcrypt.compare`, and returns a 7-day JWT. Both unknown user and wrong password return an identical `401` message.
3. **Session Persistence & Route Guards:**
   - `FE` stores `medisync_token` and `medisync_user` in `localStorage`. On load, `AuthProvider` calls `GET /api/auth/me`; `ProtectedRoute` restricts `/dashboard` to verified sessions, while `PublicOnlyRoute` redirects signed-in users away from `/login` and `/signup`.
4. **Adding a Medication (`POST /api/medications`):**
   - User enters `name`, `dose`, `frequency` (`1–4`), `startTime` (`HH:MM`), `customGapHours` (`0–12`), and optional `notes`.
   - `CE2`'s `medicationController` whitelists fields, attaches `userId: req.user.id` from the JWT, and runs `computeDoseTimes(frequency, startTime)`.
5. **Schedule Calculation:**
   - `gapMinutes = 1440 / frequency`. Each dose `i` (`0 <= i < frequency`) is `(startMinutes + i * gapMinutes) mod 1440`, formatted as `HH:MM`.
   - For example, `startTime = "09:30"` and `frequency = 3` yields `["09:30", "17:30", "01:30"]`.
6. **Interaction & Custom-Gap Evaluation:**
   - Both `FE` (`src/lib/interactions.js`) and `CE1` (`script.js`) compare every dose pair across distinct medications using `circularGapHours(timeA, timeB) = min(|a - b|, 1440 - |a - b|) / 60`.
   - Built-in rules match exact names case-insensitively (`trim().toLowerCase()`); custom gaps enforce `max(medA.customGapHours, medB.customGapHours)`. Built-in rule explanations take precedence over custom-gap messages for the same dose pair so warnings are never duplicated.
7. **Updating & Deleting Medications (`PUT` / `DELETE /api/medications/:id`):**
   - `CE2` checks valid 24-hex ObjectId (`400` if invalid) and ownership (`findOne({ _id, userId })`, returning `404` if missing or owned by another user). Updates recompute `doseTimes` and save.
   - `FE` (`useMedications.js`) and `CE1` refetch `GET /api/medications` after mutations, and `FE` (`useTakenDoses.js`) prunes deleted or rescheduled dose keys from `localStorage`.

---

## 📡 API Documentation

All API routes are served from `CE2/`. Responses follow a consistent JSON envelope:

```json
{
  "success": true,
  "message": "Human-readable status message.",
  "data": {}
}
```

Validation errors include `"errors": ["..."]` alongside `"success": false`.

### Health & Metadata

| Method | Endpoint | Auth | Purpose | Expected Response |
| --- | --- | --- | --- | --- |
| `GET` | `/` | None | Service info & available route prefixes | `200` `{ success: true, data: { name, environment, endpoints } }` |
| `GET` | `/api/health` | None | Liveness & MongoDB connection check | `200` `{ success: true, data: { status: "ok", database, databaseConnected, uptimeSeconds } }` |

### Authentication (`/api/auth`)

| Method | Endpoint | Auth | Purpose | Expected Response |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/signup` | None (Rate-limited: 10/15m) | Register user (`username`, `email`, `password`) | `201` `{ success: true, data: { user, token } }`; `400` validation; `409` duplicate; `429` rate limit |
| `POST` | `/api/auth/login` | None (Rate-limited: 10/15m) | Authenticate via `identifier` (or `username`/`email`) + `password` | `200` `{ success: true, data: { user, token } }`; `400` missing/overlong pw; `401` invalid credentials; `429` rate limit |
| `GET` | `/api/auth/me` | Bearer JWT | Return current authenticated user | `200` `{ success: true, data: { user } }`; `401` missing/invalid/expired token or deleted user |

### Medications (`/api/medications`)

All medication endpoints require `Authorization: Bearer <token>` and operate exclusively on records owned by `req.user.id`.

| Method | Endpoint | Auth | Purpose | Expected Response |
| --- | --- | --- | --- | --- |
| `GET` | `/api/medications` | Bearer JWT | List caller's medications (newest first) | `200` `{ success: true, data: { medications: [...] } }`; `401` unauthorized |
| `POST` | `/api/medications` | Bearer JWT | Create medication; server computes `doseTimes` | `201` `{ success: true, data: { medication } }`; `400` validation / non-object body |
| `GET` | `/api/medications/:id` | Bearer JWT | Fetch one owned medication by ID | `200` `{ success: true, data: { medication } }`; `400` invalid ObjectId; `404` not found / not owned |
| `PUT` | `/api/medications/:id` | Bearer JWT | Partially update whitelisted fields & recompute `doseTimes` | `200` `{ success: true, data: { medication } }`; `400` validation / invalid ID; `404` not found / not owned |
| `DELETE` | `/api/medications/:id` | Bearer JWT | Delete owned medication | `200` `{ success: true, data: { id } }`; `400` invalid ID; `404` not found / not owned |

### Standard Error Codes

| Status | Meaning |
| --- | --- |
| `400` | Validation failed, malformed JSON, non-object JSON body, invalid MongoDB ObjectId, or password > 72 UTF-8 bytes |
| `401` | Missing/invalid/expired JWT or incorrect login credentials |
| `403` | Origin rejected by CORS allow-list |
| `404` | Unknown route, non-existent medication, or medication belonging to another user |
| `409` | Duplicate `username` or `email` |
| `413` | Request body exceeds `50kb` |
| `429` | More than 10 login or signup attempts from one IP within 15 minutes |
| `500` | Unexpected server error (stack traces hidden unless `NODE_ENV=development`) |

---

## 🗄 Database Design

MediSync2 uses two Mongoose collections in MongoDB (`users` and `medications`), with a one-to-many relationship (`User` 1 ── * `Medication`).

### `User` (`CE2/models/User.js`)

| Field | Type | Constraints & Notes |
| --- | --- | --- |
| `username` | `String` | Required, unique, trimmed, lowercase, 3–30 chars, regex `/^[a-z0-9_]+$/` |
| `email` | `String` | Required, unique, trimmed, lowercase, email regex |
| `passwordHash` | `String` | Required, `select: false` (excluded from queries by default) |
| `createdAt` / `updatedAt` | `Date` | Managed automatically via Mongoose `timestamps` |

`userSchema` defines a `toJSON` transform that maps `_id` → `id` and strips `_id`, `__v`, and `passwordHash`.

### `Medication` (`CE2/models/Medication.js`)

| Field | Type | Constraints & Notes |
| --- | --- | --- |
| `userId` | `ObjectId` (`ref: "User"`) | Required, indexed, assigned exclusively from `req.user.id` |
| `name` | `String` | Required, trimmed, max 100 chars |
| `dose` | `String` | Required, trimmed, max 50 chars (e.g., `"500mg"`) |
| `frequency` | `Number` | Required, integer `1–4` doses/day |
| `startTime` | `String` | Required, 24-hour `"HH:MM"` (`/^([01]\d|2[0-3]):([0-5]\d)$/`) |
| `customGapHours` | `Number` | Integer `0–12`, default `0` |
| `doseTimes` | `[String]` | Derived array of `"HH:MM"` strings computed server-side, default `[]` |
| `notes` | `String` | Trimmed, max 500 chars, default `""` |
| `createdAt` / `updatedAt` | `Date` | Managed automatically via Mongoose `timestamps` |

`medicationSchema` defines a `toJSON` transform that maps `_id` → `id` and strips `_id` and `__v`.

---

## 🧪 Testing

### 1. Frontend Pure-Logic Unit Tests (`FE/tests/`)

Covers 47 unit tests across schedule calculation, midnight rollover, interaction rules, custom spacing gaps, and per-user taken-dose `localStorage` pruning:

```bash
cd FE
node --test tests/interactions.test.js tests/schedule.test.js tests/takenDoses.test.js
```

> **Node 26 Note:** `package.json` defines `"test": "node --test tests/"`. On Node v26+, passing explicit test file paths (`tests/*.test.js` or individual filenames) avoids directory-as-module resolution errors.

### 2. Backend Automated Integration & Security Tests (`CE2/tests/`)

Uses `node:test`, `supertest`, and `mongodb-memory-server` (no `.env` or live Atlas credentials needed) across four files:
- `auth.test.js` — signup, duplicate conflicts, 8-char / 72-byte password policy, login, JWT checks, `/me`.
- `medications.test.js` — CRUD, server-computed `doseTimes`, mass-assignment rejection, cross-user `404` isolation.
- `security.test.js` — Helmet headers, CORS allow-list (multi-origin), error hygiene, `413` payload cap.
- `rate-limit.test.js` — 10 req/15 min login/signup limiters and `429` envelope.

```bash
cd CE2
node --test tests/auth.test.js tests/medications.test.js tests/rate-limit.test.js tests/security.test.js
# Or on Node versions supporting directory globbing in --test:
npm test
```

If running in an offline environment where `mongodb-memory-server` cannot download its binary, point `MONGOMS_SYSTEM_BINARY` to a local `mongod` executable.

### 3. API Smoke Test (`CE2/smoke-test.js`)

Boots `CE2/server.js` on port `5777` and verifies health, auth, security headers, medication CRUD, cross-user isolation, input validation, and rate limiting over real HTTP against a local throwaway database (`mongodb://127.0.0.1:27017/medisync2_smoke_test`):

```bash
cd CE2
npm run smoke-test
```

Remote (Atlas) URIs are refused by default (`exit 2`) unless you explicitly pass `npm run smoke-test -- --allow-remote-db`.

### 4. Optional Browser E2E Script (`CE2/e2e-browser.js`) & Postman Note

- `CE2/e2e-browser.js` is an optional Puppeteer + Chrome script (`npm install --no-save puppeteer-core`, then `node e2e-browser.js`). Note that both `CE2/e2e-browser.js` and `CE2/dev-static-server.js` reference `../frontend`, a legacy folder that has been removed from the repository; use `FE/` (`npm run dev`) or `CE1/` (`python -m http.server 8080 --directory CE1`) for active frontend testing.
- **Postman Collection:** No `.postman_collection.json` file is currently present in the repository (the `postman/` directory was removed in repository cleanup). Any HTTP client (Postman, Insomnia, `curl`) can test the API directly using the endpoints in [API Documentation](#-api-documentation).

---

## 🚀 Deployment Guide

### Backend Deployment on Render (`render.yaml`)

[`render.yaml`](./render.yaml) defines a Render Blueprint for `medisync2-api`:

| Blueprint Setting | Value |
| --- | --- |
| `rootDir` | `CE2` |
| `buildCommand` | `npm install` |
| `startCommand` | `npm start` |
| `healthCheckPath` | `/api/health` |
| `NODE_ENV` | `production` |
| `MONGODB_URI`, `JWT_SECRET` | `sync: false` (configured securely in Render Dashboard, never committed) |
| `CLIENT_URL` | `https://kansal-dhruv3125.github.io` (comma-separated allowed browser origins) |

**Steps:**
1. In **MongoDB Atlas → Network Access**, allow Render egress (e.g., `0.0.0.0/0` for Render free-tier dynamic IPs) and create a database user.
2. In **Render → New → Blueprint**, connect this repository and apply `render.yaml`.
3. Set `MONGODB_URI` and a production `JWT_SECRET` in the Render environment dashboard.
4. Update `CLIENT_URL` in `render.yaml` if additional frontend origins are added (Blueprint sync overrides dashboard edits for blueprint-managed keys).
5. Verify `https://<your-render-service>.onrender.com/api/health` returns `databaseConnected: true`.

### Frontend Deployment (`FE/` & `CE1/`)

- **`FE/` (React + Vite):**
  - Configured with `HashRouter` and `base: "/MediSync2/"` in `FE/vite.config.js` so routes (`/#/login`, `/#/signup`, `/#/dashboard`) work cleanly on GitHub Pages and static hosts without server-side URL rewrites.
  - Build with your deployed API URL baked in at build time:
    ```bash
    cd FE
    VITE_API_BASE_URL=https://<your-render-service>.onrender.com npm run build
    ```
  - Deploy the generated `FE/dist/` directory to GitHub Pages, Netlify, Vercel, or Cloudflare Pages.
- **`CE1/` (Static HTML/JS):**
  - Deploy the `CE1/` directory as static files. `CE1/js/api.js` resolves the API base URL in order: `window.MEDISYNC_API_URL` → `localStorage.medisync_api_url` → `http://localhost:5000` (on localhost) → `https://medisync2-api.onrender.com` (otherwise). Add the deployed origin to `CLIENT_URL` in `CE2`.

---

## 🔒 Security Implementation

### Implemented Security Measures

- **Password Hashing (`bcryptjs`):** 10 salt rounds; `passwordHash` has `select: false` in `User.js` and is stripped in `toJSON` and `publicUser()`. Passwords exceeding 72 UTF-8 bytes are rejected on both signup and login.
- **JWT Verification (`authMiddleware.js`):** Requires `Authorization: Bearer <token>` on all `/api/medications` routes and `/api/auth/me`; fails closed with `500` if `JWT_SECRET` is unset.
- **User-Scoped Authorization:** `Medication` queries always filter by `{ _id, userId: req.user.id }`. Cross-user access yields `404`.
- **Mass-Assignment Protection:** `parseMedicationInput()` whitelists allowed body keys; `userId` and `doseTimes` are controlled exclusively server-side.
- **Input & Payload Guards:** Strict schema validation, `express.json({ limit: "50kb" })` (`413` on oversized payloads), and non-object body rejection (`400` instead of `500`).
- **HTTP Hardening & Rate Limiting:** `helmet()` security headers (`X-Powered-By` disabled), per-IP rate limiting (`10` attempts / `15` minutes) on `/api/auth/login` and `/api/auth/signup` with `trust proxy: 1` in production.
- **CORS Allow-List:** Production mode rejects any `Origin` not explicitly listed in `CLIENT_URL` with `403`.
- **Error & Secret Hygiene:** Stack traces are returned only when `NODE_ENV=development`; `.env` files and credentials are git-ignored.

### Recommended Future Security Hardening

- Replace `localStorage` JWT storage with `HttpOnly`, `Secure`, `SameSite` cookies paired with CSRF protection to mitigate XSS token theft.
- Add short-lived access tokens, refresh-token rotation, and server-side token revocation on logout/password change.
- Back `express-rate-limit` with a shared store (e.g., Redis) if scaling across multiple backend instances.

---

## ⚠ Limitations and Future Enhancements

### Current Limitations

- **Educational Interaction Rules Only:** Only 6 hardcoded drug pairs exist, and matching is exact case-insensitive string equality (e.g., `"Aspirin 500mg"` will **not** match the `"Aspirin"` rule).
- **Browser-Local Taken State:** In `FE/`, taken/pending dose marks live in `localStorage` (`medisync_taken_doses_v1:<userId>`) and do not sync across browsers or devices.
- **Frozen `CE1/` Quirks:** `CE1/` preserves the original implementation intentionally, including hour-bucketed schedule rows (`08:30` appears in the `08:00` row) and `takenDoses_[object Object]` key serialization in `CE1/script.js`.
- **No Active Notifications:** The app displays upcoming doses in the UI while open; it does not send push notifications, emails, or SMS alerts.

### Planned Future Enhancements *(Not Yet Implemented)*

- Persistent server-side medication adherence logs and history charts.
- Push, email, or SMS dose reminders via background job queues or Web Push APIs.
- Integration with a clinically maintained drug-interaction API/dataset with fuzzy/generic ingredient normalization.
- `HttpOnly` cookie authentication with refresh tokens and account-recovery flows.
- Progressive Web App (PWA) offline support for mobile schedule access.

---

## 🚨 Disclaimer

> **Medical Disclaimer:** MediSync2 is strictly an **educational software engineering project** and is **not** a certified medical device or clinical decision-support system. The six predefined drug-interaction rules (`CE1/rules.json` and `FE/src/data/interactionRules.js`) are **not clinically validated**, not comprehensive, and do not account for dosage strength, patient history, allergies, or concurrent conditions. Always consult a qualified physician or licensed pharmacist regarding medication schedules and drug interactions.

---

## 👤 Author and Contribution

- **Repository Owner:** Dhruv Kansal ([`@kansal-dhruv3125`](https://github.com/kansal-dhruv3125))
- **Commit Contributors Observed in Git History:** Dhruv Kansal, `krrish3424beai24-spec`, `rudrakshxgupta`

### Contributing

1. Fork the repository and create a feature branch (`git checkout -b feature/your-feature`).
2. Keep frontend (`FE/`, `CE1/`) and backend (`CE2/`) changes well-tested using the commands in [Testing](#-testing).
3. Never commit `.env` files, database credentials, or secrets.
4. Open a pull request with a clear description of your changes.
