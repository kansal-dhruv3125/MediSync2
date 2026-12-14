# MediSync2 Evaluation Guide

This guide is based on the implemented CE1, CE2 and FE source and the completed Phase 1–5 verification evidence. It distinguishes verified behavior from limitations and unverified production areas.

## 1. Problem statement

MediSync2 addresses three practical medication-management problems:

1. remembering scheduled doses
2. seeing a chronological daily schedule
3. identifying close or custom-gap conflicts between medications

The application is educational and is not a medical device. The six interaction rules are hand-written examples and are not clinically validated.

## 2. Project objectives

The project demonstrates:

- a three-deliverable frontend/backend structure
- signup and login with JWT authentication
- per-user medication records
- server-authoritative schedule calculation
- a React frontend and an original-style browser frontend
- user-scoped Mongoose queries
- security headers, CORS and credential rate limiting
- unit, integration, smoke, browser and security verification

## 3. Deliverables

### CE1

CE1 is a static HTML/CSS/vanilla-JavaScript frontend:

- `index.html` is the dashboard
- `login.html` and `signup.html` are auth pages
- `script.js` contains schedule, rendering and CRUD behavior
- `rules.json` contains the six interaction rules
- `js/api.js` is the centralized API client
- `auth.js` manages local storage and session verification

CE1 calls CE2 and can be served as static files, but must be served over HTTP rather than `file://` because it fetchs `rules.json`.

CE1 currently validates a 6-character signup password, while CE2 requires 8 characters and FE mirrors CE2. This mismatch is a known limitation.

CE1 taken-dose state is also different: its storage key stringifies the user object and can become `[object Object]`, allowing accounts in one browser to share that bucket.

### CE2

CE2 is the evaluated Express/Mongoose REST API:

- `app.js` builds the Express application
- `server.js` loads environment, connects MongoDB and listens
- routes mount auth and medication endpoints under `/api`
- controllers validate and execute requests
- models define User and Medication
- middleware verifies JWTs and applies CORS, Helmet and rate limiting

CE2 owns authentication, medication ownership and server-computed `doseTimes`.

### FE

FE is a React 19/Vite frontend:

- protected and public-only route guards
- `AuthContext` state and verification
- medication create/read/update/delete hooks and components
- server-first schedule behavior
- local interaction-rule and taken-dose logic

FE and CE1 intentionally demonstrate two frontend implementations against the same CE2 API.

### Original folders

`backend/` and `frontend/` are preserved original project folders. They are outside the cleaned CE1/CE2/FE deliverables. Deployment configuration uses `CE2/`, not `backend/`.

## 4. Architecture and request flow

The request lifecycle is:

1. CE1 or FE sends a JSON fetch request.
2. CE2 parses JSON and applies Helmet/CORS middleware.
3. Auth routes handle signup, login or `/me`.
4. Medication routes run JWT middleware.
5. The middleware sets `req.user.id` from the verified token.
6. Controllers whitelist request fields.
7. Medication queries are scoped by the user ID.
8. Mongoose reads or writes MongoDB.
9. Centralized error middleware produces JSON responses.

Both frontends store `medisync_token` and `medisync_user` in browser local storage.

## 5. Database models

### User

The User model contains:

- unique lowercased username
- unique lowercased email
- password hash excluded from normal queries and JSON
- timestamps

Password hashes are created with bcrypt at 10 rounds.

### Medication

The Medication model contains:

- indexed `userId`
- name
- dose
- frequency 1–4
- start time in `HH:MM`
- custom gap 0–12 hours
- computed `doseTimes`
- notes
- timestamps

The model's JSON output changes `_id` to `id`.

## 6. API endpoints

| Method | Path | Authentication | Purpose |
|---|---|---|---|
| `GET` | `/` | None | Service metadata |
| `GET` | `/api/health` | None | API/database status |
| `POST` | `/api/auth/signup` | None | Create account and issue JWT |
| `POST` | `/api/auth/login` | None | Login and issue JWT |
| `GET` | `/api/auth/me` | Bearer | Return current user |
| `GET` | `/api/medications` | Bearer | List caller medications |
| `POST` | `/api/medications` | Bearer | Create medication |
| `GET` | `/api/medications/:id` | Bearer | Read one owned medication |
| `PUT` | `/api/medications/:id` | Bearer | Update one owned medication |
| `DELETE` | `/api/medications/:id` | Bearer | Delete one owned medication |

The full request and response contract is in [API-DOCUMENTATION.md](./API-DOCUMENTATION.md).

## 7. Authentication and JWT

Signup:

- normalizes username/email
- validates username and email
- requires at least 8 characters
- rejects passwords above 72 UTF-8 bytes
- rejects duplicate username/email
- creates a bcrypt hash
- returns a 7-day JWT

Login accepts `identifier`, `username`, or `email`. Unknown accounts and wrong passwords receive the same generic `401` response.

For protected routes, the client sends:

```http
Authorization: Bearer <jwt>
```

CE2 verifies the signature and expiry, then assigns `req.user.id`. `/me` additionally verifies that the token's account still exists.

FE verifies stored sessions by calling `/me` on startup. A `401` clears FE local storage. A network failure keeps a cached session rather than immediately logging the user out.

Logout is a browser-side removal of the token and cached user. CE2 does not maintain a server-side JWT revocation list.

## 8. Medication ownership and isolation

The server sets `userId` from `req.user.id`, never from the request body. List operations filter by user. Get/update/delete operations use both medication ID and user ID.

Unknown or another user's medication returns `404`, reducing record existence leakage. Invalid ObjectIds return `400`.

Verified browser and API evidence includes independent profiles where one user could not read, update or delete another user's medication.

## 9. Scheduling algorithm

The schedule formula is:

```text
gapMinutes = 1440 / frequency
dose[i] = (startMinutes + i * gapMinutes) modulo 1440
```

For frequency 3, a `22:00` start gives `22:00`, `06:00`, `14:00`.

CE2 computes `doseTimes` at create and recomputes it at update. FE uses returned server values first and locally computes only when server values are missing. CE1 also has the local schedule algorithm.

FE displays exact-minute doses in chronological order and can roll upcoming doses into tomorrow.

## 10. Interaction rules

The six rules come from `CE1/rules.json`:

- Aspirin/Ibuprofen: 4 hours
- Calcium/Iron: 2 hours
- Levothyroxine/Calcium: 4 hours
- Levothyroxine/Iron: 4 hours
- Ciprofloxacin/Calcium: 2 hours
- Warfarin/Aspirin: 6 hours

Matching is exact, case-insensitive and trimmed. It does not strip strength suffixes.

The shortest circular gap is calculated for every scheduled dose pair. A built-in warning appears below the rule threshold. Custom gaps use the larger gap of the two medications. FE de-duplicates repeated dose pairs.

These rules are not exhaustive or clinically validated.

## 11. Taken-dose tracking

FE stores records in:

```text
medisync_taken_doses_v1:<stable-user-id>
```

The value contains a local date and medication-ID/time dose keys. A new day starts with an empty dose list. Deleted or changed doses are pruned.

Taken-dose state is browser-local and is not sent to CE2 or synchronized across devices.

CE1 uses an older key based on stringifying the current user object, so it has the known shared-account bucket limitation.

## 12. Security measures

CE2 implements:

- Helmet headers
- CORS origin allow-list
- 50 KB JSON body limit
- separate 10-request-per-15-minute login/signup limiters
- bcrypt at 10 rounds
- JWT verification
- server-side owner assignment
- mass-assignment protection
- cross-user query scope
- centralized JSON error handling
- production stack-trace suppression

Remaining limitations include local-storage JWT exposure, in-process rate limiting, no revocation/refresh flow and no account lockout/CAPTCHA.

## 13. Running locally

### CE2

```powershell
cd CE2
npm install
Copy-Item .env.example .env
npm start
```

Fill `MONGODB_URI` and `JWT_SECRET` in the local `.env`. For local browser frontends, set `CLIENT_URL` to the exact origins.

### FE

```powershell
cd FE
npm install
Copy-Item .env.example .env
npm run dev
```

FE uses `http://localhost:5000` by default. Set `VITE_API_BASE_URL` if a different API origin is needed.

### CE1

Serve CE1 over HTTP:

```powershell
python -m http.server 8080 --directory CE1
```

Then open `http://localhost:8080/index.html`. CE2 must allow `http://localhost:8080` in `CLIENT_URL`.

## 14. Verification commands

```powershell
cd CE2
npm test
npm run smoke-test

cd ..\FE
npm test
npm run build
```

Verified results:

- CE2: 65/65
- FE: 47/47
- smoke: 39/39
- FE build: passed
- JavaScript syntax: 37/37
- browser E2E: 33/33
- security: 30/30
- browser isolation: 9/9
- local SPA routing: 12/12

Detailed evidence is in [TESTING-REPORT.md](./TESTING-REPORT.md).

## 15. Practical demonstration sequence

1. Start CE2 and confirm `/api/health`.
2. Start FE and open `/signup`.
3. Create a test account.
4. Add Aspirin at `08:00` with frequency 2.
5. Add Ibuprofen at `10:00`.
6. Show the `08:00`, `20:00` and `10:00`, `22:00` schedules.
7. Show the Aspirin/Ibuprofen warning.
8. Mark and undo a dose.
9. Refresh and show FE session and taken-state behavior.
10. Edit and delete a medication.
11. Open CE1 and explain its frozen implementation and password mismatch.
12. Explain the CE2 model and ownership behavior.
13. Logout and show the protected-route redirect.

For a two-profile demonstration:

1. Sign in as User A in one browser profile.
2. Sign in as User B in another.
3. Create a medication in each profile.
4. Show each dashboard sees only its own record.
5. Attempt User B's token against User A's ID.
6. Show `404`.
7. Logout User A and show that User B remains signed in.

## 16. Likely viva questions

### Why is CE2 authoritative for schedules?

CE2 computes and stores `doseTimes`, preventing a client from sending derived schedule values as the source of truth.

### How is user isolation enforced?

The JWT supplies `req.user.id`. Medication list queries filter by that ID, and get/update/delete use both `_id` and `userId`.

### Why does another user's record return 404 instead of 403?

The implementation deliberately avoids revealing whether a record exists. The source controller returns `404` for unknown and foreign records.

### What does the JWT contain?

The implementation signs the user ID and uses a 7-day expiry. No refresh token or server-side revocation list exists.

### How do passwords protect against bcrypt truncation?

CE2 rejects passwords above 72 UTF-8 bytes rather than silently letting bcrypt compare only the first 72 bytes.

### How is midnight handled?

Total minutes are wrapped modulo 1440. The example `22:00` plus frequency 3 produces `22:00`, `06:00`, `14:00`.

### How are interaction warnings calculated?

FE and CE1 convert dose times to minutes, calculate the shortest circular gap and warn when it is shorter than a built-in or custom minimum.

### Why might a medicine name not match a rule?

The implementation requires exact trimmed, case-insensitive names. `Aspirin 500mg` does not match `Aspirin`.

### Why are taken doses not synchronized?

FE stores them in browser local storage and CE2 has no taken-dose model or endpoint.

### How does logout work?

FE and CE1 remove the local token/user. There is no server-side logout token revoke operation.

### What happens if MongoDB is down?

CE2 startup exits if the database cannot be reached during startup. The `/api/health` endpoint reports server status separately from database status.

### Why does a production CORS rejection return 403?

The app configures an origin callback that rejects unlisted origins and converts the CORS error to a generic JSON `403`.

### Why is the health endpoint not a database-failure health probe?

The implemented `/api/health` intentionally returns `200` whenever the process is running and reports `databaseConnected` separately.

### What are the rate limits?

Login and signup have independent 10-request-per-15-minute per-IP budgets. `/me`, health and medication routes do not use these auth limiters.

### Is the project fully production-ready?

No. It still has local-storage JWT exposure, in-memory rate limiting, browser-local taken doses and no clinical validation. Production deployment was not verified in this session.

## 17. Known limitations

- interaction rules are educational and not clinically validated
- exact-name matching misses strength variants
- no reminders or notifications
- no server-side taken-dose synchronization
- no account deletion, password reset or email verification
- no refresh token or JWT revocation
- no lint or component-test tooling in FE
- no full automated accessibility compliance test
- no pagination
- no production deployment verification
- no production SPA routing verification

## 18. Future improvements

Reasonable future work includes:

- HTTP-only secure cookies with CSRF protection
- refresh tokens or server-side token revocation
- server-side taken-dose records
- stronger interaction datasets
- password-reset and email verification
- pagination
- dependency-based component testing
- CI automation
- Lighthouse/axe verification
- production deployment and hosting verification

