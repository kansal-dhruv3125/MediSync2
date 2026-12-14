# MediSync2 — FE (React + Vite)

React frontend for MediSync2. Phase 3 delivered authentication; **Phase 4 adds medication
management, the daily schedule, interaction warnings and taken-dose tracking.**

Built with JavaScript + JSX (no TypeScript), React 19, React Router 7 and Vite. No UI framework,
no state library, no HTTP library.

## Quick start

```bash
cd FE
npm install
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
npm run dev               # http://localhost:5173
```

With the repository base configured, the local app is available at
`http://localhost:5173/MediSync2/`. Hash routes are appended to that URL, for example
`http://localhost:5173/MediSync2/#/login`.

The backend (CE2) must run at the URL in `VITE_API_BASE_URL` (default `http://localhost:5000`), and
its `CLIENT_URL` must include this origin:

```ini
# CE2/.env
CLIENT_URL=http://localhost:8080,http://localhost:5173
```

CORS is restricted on the API, so a missing origin appears as a CORS error in the browser console.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server on port 5173 |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the build on port 4173 |
| `npm test` | Node test runner for the pure logic modules (47 tests) |

## Environment variables

Only `VITE_`-prefixed variables reach the browser, and everything in them is public — never put a
secret in a `VITE_` variable.

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | CE2 API base URL, no trailing slash |

Real `.env` files are git-ignored; `.env.example` is committed. No production URL is hardcoded.
For GitHub Pages builds, set the repository variable `VITE_API_BASE_URL` to the real Render HTTPS
base URL. The deployment workflow uses a safe placeholder until that value is configured.
Do not put JWT secrets, database credentials or API keys in `VITE_*` variables.

## GitHub Pages routing

FE uses `HashRouter` rather than `BrowserRouter`. This keeps `/login`, `/signup` and
`/dashboard` working on GitHub Pages, where direct server-side route rewrites are unavailable.
The public URL has the form `https://kansal-dhruv3125.github.io/MediSync2/#/login`.

ProtectedRoute and PublicOnlyRoute behavior are unchanged. The trade-off is that route paths appear
after `#` instead of as normal URL paths. Direct refresh of a hash route is handled entirely by
the browser and does not require a server rewrite.

## Folder structure

```
FE/
  index.html
  vite.config.js
  .env.example
  src/
    main.jsx                 React root, HashRouter, global CSS
    App.jsx                  Route table + AuthProvider
    components/
      AuthLayout.jsx         Split-screen shell for login/signup
      InteractionWarnings.jsx  Rule-based warnings panel
      LoadingScreen.jsx      Session-check / loading state
      MedicationCard.jsx     Details / edit / confirmed delete
      MedicationForm.jsx     Add & edit form with validation
      ProtectedRoute.jsx     Requires a verified session
      PublicOnlyRoute.jsx    Keeps signed-in users off login/signup
      ScheduleTimeline.jsx   24-hour schedule with taken toggles
      UpcomingDoses.jsx      Next doses from now, into tomorrow
    context/
      AuthContext.jsx        user, token, login, signup, logout, verification
    data/
      interactionRules.js    Six rules copied verbatim from CE1/rules.json
    hooks/
      useMedications.js      Load + CRUD, refetch after every mutation
      useNow.js              Ticking clock (upcoming doses, day rollover)
      useTakenDoses.js       Per-user, per-day taken state
    lib/
      api.js                 Fetch wrapper, ApiError, auth + medication endpoints
      interactions.js        Rule matching, custom gaps, de-duplication
      medicationValidation.js  Form rules mirroring CE2
      schedule.js            Dose calculation, daily schedule, upcoming doses
      takenDoses.js          localStorage persistence + pruning
      validation.js          Auth form rules
    pages/
      LoginPage.jsx
      SignupPage.jsx
      DashboardPage.jsx      Stats, schedule, upcoming, warnings, medication list
    styles/
      global.css
  tests/
    schedule.test.js
    interactions.test.js
    takenDoses.test.js
```

## Medication API integration

`src/lib/api.js` exposes `medicationsApi` with the exact CE2 contract:

| Method | Endpoint | Returns |
| --- | --- | --- |
| `getMedications(token)` | `GET /api/medications` | `data.medications[]` |
| `getMedication(id, token)` | `GET /api/medications/:id` | `data.medication` |
| `addMedication(data, token)` | `POST /api/medications` | `data.medication` |
| `updateMedication(id, data, token)` | `PUT /api/medications/:id` | `data.medication` |
| `deleteMedication(id, token)` | `DELETE /api/medications/:id` | `data.id` |

- Bearer token comes from `AuthContext`; a `401` clears the session and returns to login.
- Only whitelisted fields are sent: `name`, `dose`, `frequency`, `startTime`, `customGapHours`,
  `notes`. `userId` and `doseTimes` are never sent — the server owns ownership and the schedule.
- `ApiError` carries `status`, `errors[]` and `isUnauthorized`; validation messages from CE2 are
  shown next to the form.

## Scheduling

`src/lib/schedule.js` is a direct port of CE1's algorithm:

```
gap = 1440 / frequency minutes
dose i = startTime + i * gap, wrapped modulo 1440
```

- **Server values win.** CE2 computes and stores `doseTimes`; the UI uses them as the source of
  truth and only falls back to the local calculation when a record has none.
- Frequencies 1–4 divide the day evenly, so every dose lands on a whole minute.
- Midnight is handled by wrapping: `22:00` + 3 doses → `22:00, 06:00, 14:00`.
- The timeline is sorted chronologically and grouped by hour for readability, but each dose shows
  its **exact** time (CE1 bucketed doses by hour, so an 08:30 dose appeared under 08:00).
- Duplicate doses (same medication id + time) are collapsed; the dose id is
  `<medicationId>|<HH:MM>`.
- "Upcoming doses" starts from the current minute and rolls into tomorrow, labelled Today/Tomorrow.

## Interaction warnings

`src/lib/interactions.js` uses the six rules copied verbatim from `CE1/rules.json`
(`src/data/interactionRules.js`) — no rule, note or recommendation is invented.

- A rule matches when a medication's name equals `drugA`/`drugB` case-insensitively after trimming.
  This is CE1's behaviour: `"Aspirin 500mg"` does **not** match the `Aspirin` rule, and strengths
  are never stripped because that could create false matches.
- Every pair of scheduled doses is compared using the shortest circular gap (23:00 vs 01:00 = 2h).
- A warning appears when the gap is shorter than the rule's `minGapHours`.
- `customGapHours` adds the user's own minimum spacing between any two medications, using the
  larger of the two values (CE1 behaviour).
- Each dose pair is reported **once**: if a built-in rule and a custom gap both apply, the rule's
  explanation is shown.
- The rule's own note is displayed verbatim, with a disclaimer that the rules are educational and
  not clinically validated.

## Taken-dose tracking

`src/lib/takenDoses.js` + `src/hooks/useTakenDoses.js`:

```
key   : medisync_taken_doses_v1:<user.id>
value : { "date": "YYYY-MM-DD", "doses": ["<medicationId>|<HH:MM>", ...] }
```

- Keyed by the **stable user id** from the API, so accounts on one browser never share state
  (CE1 stringified the user object, producing one `[object Object]` bucket for everyone).
- Scoped to the calendar day: a new day starts empty.
- Records are pruned against the current schedule, so doses of deleted medications or changed
  times disappear instead of lingering.
- Pruning waits until the medication list has loaded, so a refresh cannot wipe today's marks.
- **Limitation:** this state is browser-local. It is not sent to the API and does not sync across
  devices or browsers.

## Authentication

`AuthProvider` owns `user`, `token` and `initializing`; a stored token is verified with
`GET /api/auth/me` before any protected page renders. `ProtectedRoute` shows a loader then the
dashboard or `/login`; `PublicOnlyRoute` sends signed-in users to `/dashboard` (no redirect loops).
Logout clears the session and returns to login.

**Security note — JWT in localStorage (XSS):** any script on this origin can read the token, and it
cannot be revoked before its 7-day expiry. A production app should use `HttpOnly`, `Secure`,
`SameSite` cookies with CSRF protection. Documented in `AuthContext.jsx` for the evaluation.

## Tests

```bash
npm test
```

Node's built-in test runner covers the pure logic (47 tests):

| File | Covers |
| --- | --- |
| `tests/schedule.test.js` | frequencies 1–4, midnight wrap, ordering, de-duplication, server `doseTimes` preference, upcoming doses across midnight |
| `tests/interactions.test.js` | rule provenance, matching, non-matching names, no duplicate warnings, custom gaps, rule precedence |
| `tests/takenDoses.test.js` | per-user keys, day rollover, malformed storage, toggle, pruning deleted medications |

UI behaviour (signup, add/edit/delete, taken persistence, logout, protected route) was verified in
headless Chrome against a running CE2; see the Phase 4 report for the exact results.

## Known limitations

- Taken-dose state is browser-local and not synced.
- Interaction rules are a small hardcoded set, not clinically validated.
- No medication history, reminders or notifications.
- GitHub Pages uses `HashRouter`; route paths appear after `#` instead of normal URL paths.
- `VITE_API_BASE_URL` is baked in at build time; changing the API URL requires a rebuild.
- No frontend linting or component-level tests; only the pure logic is unit-tested.
