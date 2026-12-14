# MediSync2 — Phase 3 Report (React Frontend Scaffold)

**Phase:** 3 — React + Vite scaffold in `FE/` (authentication only)
**Status:** ✅ Complete — build, routing, protected route and API integration verified; 65/65 backend tests still pass (untouched)
**Boundaries kept:** `backend/`, `frontend/`, `CE1/`, `CE2/` and `render.yaml` unmodified; no `.env` created; no medication CRUD; no commit/push; no Phase 4 work.

---

## A. Files created

All new files live under `FE/`:

| File | Purpose |
|---|---|
| `FE/package.json` | Scripts `dev`, `build`, `preview`; React/React Router/Vite dependencies |
| `FE/package-lock.json` | Locked dependency tree |
| `FE/vite.config.js` | React plugin, dev port 5173 (strict), preview port 4173 |
| `FE/index.html` | Vite HTML entry (`#root`, `/src/main.jsx`) |
| `FE/.env.example` | `VITE_API_BASE_URL=http://localhost:5000` with a warning that `VITE_*` is public |
| `FE/.gitignore` | Ignores `node_modules/`, `dist/`, real `.env*` files, keeps `.env.example` |
| `FE/README.md` | Setup, structure, auth architecture, API integration, XSS note, CORS requirement |
| `FE/src/main.jsx` | React root + `BrowserRouter` + global CSS |
| `FE/src/App.jsx` | Route table wrapped in `AuthProvider` |
| `FE/src/lib/api.js` | `apiRequest` fetch wrapper, `ApiError`, `authApi` (signup/login/me), env base URL |
| `FE/src/lib/validation.js` | Username/email/password rules, 8 chars + 72 UTF-8 bytes via `TextEncoder` |
| `FE/src/context/AuthContext.jsx` | `user`, `token`, `initializing`, `signup`, `login`, `logout`, session verification |
| `FE/src/components/ProtectedRoute.jsx` | Loading → dashboard or redirect to `/login` (remembers intended path) |
| `FE/src/components/PublicOnlyRoute.jsx` | Keeps authenticated users off `/login` and `/signup` (no redirect loops) |
| `FE/src/components/AuthLayout.jsx` | Split-screen auth shell (brand panel + form card) |
| `FE/src/components/LoadingScreen.jsx` | Centered spinner with `role="status"` |
| `FE/src/pages/LoginPage.jsx` | Identifier + password form, inline validation, API errors |
| `FE/src/pages/SignupPage.jsx` | Username/email/password/confirm, CE2-matching rules |
| `FE/src/pages/DashboardPage.jsx` | Placeholder dashboard: account card, "coming soon" cards, logout |
| `FE/src/styles/global.css` | Theme tokens, auth layout, forms, dashboard, responsive breakpoints |
| `PHASE-3-REPORT.md` | This report |

No folder outside `FE/` was created or edited. The temporary browser harness used for verification
was deleted.

## B. Dependencies installed

| Package | Version | Type |
|---|---|---|
| `react` | `^19.3.1` | runtime |
| `react-dom` | `^19.3.1` | runtime |
| `react-router-dom` | `^7.18.7` | runtime |
| `vite` | `^8.4.2` | dev |
| `@vitejs/plugin-react` | `^6.3.1` | dev |

- `npm install` reported **0 vulnerabilities** for both installs.
- JavaScript + JSX only — no TypeScript, no CSS framework, no state library, no extra UI kit.
- No dependency was added for HTTP (native `fetch`), storage (native `localStorage`) or validation.

## C. Folder structure

```
FE/
  .env.example
  .gitignore
  README.md
  index.html
  package.json
  package-lock.json
  vite.config.js
  public/                       (empty — static assets come later)
  src/
    main.jsx
    App.jsx
    components/
      AuthLayout.jsx
      LoadingScreen.jsx
      ProtectedRoute.jsx
      PublicOnlyRoute.jsx
    context/
      AuthContext.jsx
    lib/
      api.js
      validation.js
    pages/
      DashboardPage.jsx
      LoginPage.jsx
      SignupPage.jsx
    styles/
      global.css
```

The requested structure was used as-is. `components/` gained three small guards/layout pieces
(`ProtectedRoute`, `PublicOnlyRoute`, `LoadingScreen`, `AuthLayout`) and `lib/` gained
`validation.js`; no new top-level folders were introduced. `public/` is present but empty (Vite
serves it once assets exist).

## D. Authentication architecture

- **State owner:** `AuthProvider` (`src/context/AuthContext.jsx`) exposes
  `{ user, token, isAuthenticated, initializing, signup, login, logout }`. `useAuth()` throws if
  used outside the provider.
- **Persistence:** `localStorage` keys `medisync_token` and `medisync_user` (documented XSS caveat
  in code and README).
- **Session verification:** on load, a stored token is checked once with `GET /api/auth/me` before
  any protected content renders.
  - `401` → session cleared, user sent to `/login`.
  - network error → cached session kept (no surprise logout during an outage) and the API error
    surfaces on the next action.
  - an `AbortController` cancels verification on unmount, so StrictMode double-mounting cannot
    produce stale state.
- **Login / signup:** call the API, persist `{ user, token }`, update state, then navigate
  (`signup` signs the user in immediately because CE2 returns a token).
- **Logout:** clears both keys and state, then navigates to `/login` (replace, so Back does not
  return to the dashboard).
- **Route guards:**
  - `ProtectedRoute` shows `<LoadingScreen>` while `initializing`, otherwise `<Outlet />` or a
    redirect to `/login` with the attempted path in `location.state.from`.
  - `PublicOnlyRoute` waits for the same verification and redirects authenticated users to
    `/dashboard`, which is what prevents login↔dashboard redirect loops.
  - Unknown paths and `/` redirect to `/dashboard`; the guard decides login vs dashboard.
- **Password validation:** `validateSignup` / `validateLogin` mirror CE2 — 8+ characters, ≤72
  UTF-8 bytes, username 3–30 `a-z0-9_`, valid email, confirmation match. The server remains
  authoritative and its `errors[]` are displayed too.

## E. API integration details

`src/lib/api.js` is the only network layer:

- base URL: `import.meta.env.VITE_API_BASE_URL` with a `http://localhost:5000` development
  fallback; trailing slashes trimmed; **no production URL hardcoded**
- `apiRequest(path, { method, body, token, signal })` sets `Accept`/`Content-Type`, attaches
  `Authorization: Bearer <token>` when supplied, parses JSON, and throws `ApiError`
  (`status`, `errors[]`, `isUnauthorized`, `isNetworkError`) for non-2xx or unreachable servers
- `authApi.signup`, `authApi.login`, `authApi.me` map 1:1 to the CE2 contract
  (`POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`), reading
  `data.user` / `data.token`

CORS: CE2 only accepts browser origins listed in `CLIENT_URL`. For local development it must
include `http://localhost:5173` (documented in `FE/README.md` and `vite.config.js`).

**Live verification (real Chrome, real CE2, real network):** the app's own `api.js` was loaded by
the Vite dev server (origin `http://localhost:5173`) and exercised against a locally running CE2
(port 5000, local MongoDB). Result:

```json
{
  "baseUrl": "http://localhost:5000",
  "signup":   { "success": true, "user": "p3check_…", "hasToken": true },
  "me":       { "username": "p3check_…", "email": "p3check_…@test.com" },
  "login":    { "success": true, "hasToken": true },
  "wrongPassword": { "status": 401, "message": "Incorrect username/email or password." },
  "duplicate":     { "status": 409, "message": "This email is already registered." },
  "longPassword":  { "status": 400, "errors": ["Password must be at most 72 bytes (UTF-8)."] },
  "badToken":      { "status": 401, "isUnauthorized": true }
}
```

So the base URL, bearer header, envelope handling and every error path of the client are confirmed
against the actual API, including the CORS allow-list.

## F. Build and test results

| Check | Result |
|---|---|
| `npm install` (runtime + dev) | success, **0 vulnerabilities** |
| `npm run build` | success — 33 modules, `dist/index.html` 0.51 kB, CSS 6.95 kB, JS 272.73 kB (gzip 85.92 kB), built in ~312 ms |
| Env wiring: `VITE_API_BASE_URL=https://api.example.test npm run build` | bundle contains `https://api.example.test`; the localhost fallback is absent → env var genuinely used |
| `npm run dev` | Vite 8.4.2 ready in ~686 ms on `http://localhost:5173` |
| Chrome headless `/login` | renders "Welcome back", `#login-identifier`, `#login-password`, "Create an account" link |
| Chrome headless `/signup` | renders "Create your account", `#signup-username`, password hint "up to 72 bytes" |
| Chrome headless `/dashboard` while signed out | **redirected to login** (login heading present, dashboard heading absent) |
| Validation rules (Node, real module) | 7 chars → error; 8 chars → ok; 72 bytes → ok; 73 bytes → error; 40 × `é` (80 bytes) → error; confirm mismatch → error; valid → no errors |
| Live API integration through `api.js` | signup ✓, `/me` ✓, login ✓, wrong password `401` ✓, duplicate `409` ✓, 73-byte password `400` ✓, invalid token `401 isUnauthorized` ✓ |
| Backend regression safety | `cd CE2 && npm test` → **65/65 pass, 0 fail**, 16 suites (~5.8 s) with no backend file changed; original `backend/` + `frontend/` hashes 30/30 unchanged |
| Git hygiene | `FE/.env`, `.env.local`, `.env.production`, `dist/`, `node_modules/` all ignored; `.env.example` not ignored |
| Protected folders | no file in `CE1/`, `CE2/`, `backend/`, `frontend/` modified after 00:50 (Phase 3 began ~00:55); `render.yaml` untouched (mtime 00:43) |
| Services | dev server and test CE2 stopped; ports 5000/5173 closed; temp harness deleted |

Not run: no FE unit/e2e tests or linter were added (out of scope), and the React **forms were not
driven** by automation — the browser interaction test exercised the API client directly, not the
submit buttons.

## G. Remaining limitations

1. **No medication features.** Dashboard is a placeholder; list/add/edit/delete and the schedule
   engine are later phases (by instruction).
2. **React form submissions were not automated.** Pages render and routing is verified in Chrome,
   but typing into the forms and clicking Sign in/Sign up was not scripted. Live auth is verified at
   the API-client level only.
3. **JWT in `localStorage` → XSS exposure.** Any script on the origin can read the token; no
   server-side revocation and a 7-day expiry. Production should use `HttpOnly`/`Secure`/
   `SameSite` cookies with CSRF protection. Documented in code and README for the evaluation.
4. **No session refresh.** When the token expires the user is redirected to login on the next
   verification/401; there is no refresh flow.
5. **`BrowserRouter` needs SPA rewrites in production.** A static host must serve `index.html` for
   unknown paths (e.g. `/dashboard`, `/signup`), otherwise a direct reload returns 404. No hosting
   was configured in this phase.
6. **Build-time configuration.** `VITE_API_BASE_URL` is baked in at build time; changing the API
   URL requires a rebuild, and the deployed origin must be added to CE2's `CLIENT_URL`.
7. **No FE test suite, no linting, no coverage.** Only the production build and manual browser
   checks gate this phase.
8. **Local-only verification.** A throwaway account was created in the local
   `medisync2_phase3_check` database; no production Atlas was contacted and no `.env` was created
   (only `.env.example`).
9. **Accessibility and cross-browser:** semantic labels, `aria-invalid`, `role="alert"`,
   `aria-live` and focus styles are in place, but no automated accessibility audit or
   Firefox/Safari testing was performed.
