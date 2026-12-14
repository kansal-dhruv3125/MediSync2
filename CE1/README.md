# MediSync2 — CE1 (Frontend, HTML/CSS/Vanilla JavaScript)

Static, dependency-free frontend for MediSync2, a medication scheduling and drug-interaction
checker. This folder is the CE1 deliverable: hand-written HTML, CSS and vanilla JavaScript with
no framework and no build step, talking to the CE2 REST API.

## Contents

| File | Purpose |
| --- | --- |
| `index.html` | Main application shell: schedule view, medication list, interactions panel |
| `login.html` / `login.js` | Sign-in form, calls `POST /api/auth/login` |
| `signup.html` / `signup.js` | Registration form, calls `POST /api/auth/signup` |
| `js/api.js` | Shared API client: base-URL resolution, `apiRequest`, `ApiError`, 401 handling |
| `auth.js` | Token/session helpers: `requireLogin`, `redirectIfLoggedIn`, `verifySession` |
| `script.js` | Scheduling engine, rendering, tab switching and medication CRUD |
| `style.css` | All styling (no CSS framework) |
| `rules.json` | Drug-interaction rule data (6 interaction pairs) |

`dom.js` from the original `frontend/` folder was intentionally **not** copied: no page ever
loaded it, and it re-declares constants (`form`, etc.) that already exist in `script.js`, so
loading both would throw `Identifier 'form' has already been declared`.

## How the pages fit together

- **Authentication.** `login.html` and `signup.html` post credentials to the API. On success the
  JWT is stored in `localStorage` under `medisync_token` and the user object under
  `medisync_user`. `index.html` calls `requireLogin()` first and redirects to `login.html` when
  there is no token.
- **Scheduling.** `script.js` builds daily dose times from each medication's `startTime`,
  `frequency` and optional `customGapHours`, then renders them into hourly rows and highlights the
  current hour.
- **Interactions.** `rules.json` is fetched at page load and compared against the active
  medication names; matches surface as warnings in the interactions panel.
- **Taken state.** Doses marked as taken are persisted in `localStorage`.

## API integration

All network calls go through `apiRequest()` in `js/api.js`, which attaches the bearer token and
normalises errors into `ApiError`. A `401` response fires `window.MedisyncOnUnauthorized`, which
clears the session and returns the user to the login page.

The base URL is resolved in this order:

1. `window.MEDISYNC_API_URL` (set before `js/api.js` loads)
2. `localStorage["medisync_api_url"]`
3. `http://localhost:5000` when the page is served from localhost
4. `https://medisync2-api.onrender.com` (deployed API) otherwise

Endpoints used: `GET /api/health`, `POST /api/auth/signup`, `POST /api/auth/login`,
`GET /api/auth/me`, `GET /api/medications`, `POST /api/medications`,
`GET /api/medications/:id`, `PUT /api/medications/:id`, `DELETE /api/medications/:id`.

## Running locally

There is nothing to build or install. Serve this folder over HTTP (not `file://`, or the
`rules.json` fetch will be blocked) and open `index.html`:

```bash
python -m http.server 8080 --directory CE1
# then open http://localhost:8080/index.html
```

The CE2 API must be running at `http://localhost:5000` (or set `medisync_api_url` in
`localStorage` / `window.MEDISYNC_API_URL` to point elsewhere). `CLIENT_URL` in the CE2 `.env`
must include this page's origin, e.g. `http://localhost:8080`, or the browser will block the
requests via CORS.

## Known limitations

Carried over from the audited original and **not** changed in this phase, since CE1 is frozen as
the original implementation:

- `const TAKEN_KEY = "takenDoses_" + getCurrentUser();` stringifies the user object, producing the
  key `takenDoses_[object Object]`, so all users on one browser share taken-dose state.
- Doses are bucketed by hour, so an 08:30 dose is displayed under the 08:00 row.
- Interaction matching requires an exact (case-insensitive) name match, so `"Aspirin 500mg"` does
  not match the `Aspirin` rule.
- The JWT lives in `localStorage`, so it is readable by any script on the origin and there is no
  server-side revocation.
