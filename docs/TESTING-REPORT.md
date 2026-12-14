# MediSync2 Testing Report

This report records verification evidence for Phases 1–5 that is supported by source code, phase reports or commands run during the current audit. It is not a claim that the complete application, production deployment or automated accessibility compliance has been verified.

## 1. Verification summary

| Area | Evidence | Result |
|---|---|---|
| CE2 automated suite | `npm test` in `CE2/` | 65 passed, 0 failed, 0 skipped, exit `0` |
| FE logic suite | `npm test` in `FE/` | 47 passed, 0 failed, 0 skipped, exit `0` |
| CE2 smoke test | `npm run smoke-test` against local MongoDB | 39/39 checks passed, exit `0` |
| JavaScript syntax | `node --check` over plain CE2/FE `.js` files | 37 checked, 0 failures, exit `0` |
| FE production build | `npm run build` in `FE/` | 46 modules transformed, exit `0` |
| Phase 5 browser E2E | Existing temporary CDP harness | 33 passed, 0 failed, exit `0` |
| Phase 5 security harness | Existing temporary HTTP harness | 30 passed, 0 failed, exit `0` |
| Browser isolation | Two independent Chrome profiles | 9 passed, 0 failed, exit `0` |
| Local SPA routing | Direct navigation and refresh in Vite | 12 passed, 0 failed, exit `0` |

## 2. CE2 automated tests

Command:

```powershell
cd CE2
npm test
```

Fresh result:

- Tests: 65
- Suites: 16
- Passed: 65
- Failed: 0
- Cancelled: 0
- Skipped: 0
- Exit code: `0`
- Duration: approximately 8.087 seconds

The suite uses isolated `mongodb-memory-server` test infrastructure for the CE2 API. It covers authentication, JWT behavior, medication CRUD, server-computed `doseTimes`, mass assignment, cross-user isolation, validation, Helmet headers, CORS, rate limiting and error disclosure.

## 3. FE logic tests

Command:

```powershell
cd FE
npm test
```

Fresh result:

- Tests: 47
- Suites: 13
- Passed: 47
- Failed: 0
- Cancelled: 0
- Skipped: 0
- Exit code: `0`
- Duration: approximately 169 ms

Coverage includes schedule calculation, midnight wrapping, server `doseTimes` preference, chronological schedules, upcoming doses, six-rule interaction provenance, custom gaps, taken-dose keys, day rollover, malformed storage and pruning.

## 4. CE2 smoke test

Command:

```powershell
cd CE2
npm run smoke-test
```

The test used the following local database:

```text
mongodb://127.0.0.1:27017/medisync2_smoke_test
```

Fresh result:

- Checks: 39
- Passed: 39
- Failed: 0
- Exit code: `0`

The smoke test verified health, root metadata, signup/login, `/me`, Helmet headers, medication CRUD, server schedules, mass assignment, ownership isolation, malformed JSON, unknown routes and login rate limiting.

No Atlas or production database was used.

## 5. JavaScript syntax and build

Plain JavaScript syntax was checked with `node --check` for files under CE2 and FE:

- JavaScript files checked: 37
- Syntax failures: 0
- Exit code: `0`

The FE build command was:

```powershell
cd FE
npm run build
```

Fresh result:

- Vite: `8.4.2`
- Modules transformed: 46
- Generated files:
  - `dist/index.html`
  - `dist/assets/index-jtiFI7xV.css`
  - `dist/assets/index-FUz4712S.js`
- Exit code: `0`

The exact asset hash may change on a rebuild. FE JSX was transformed by the successful Vite build.

## 6. Browser E2E verification

Temporary harness:

```text
.freebuff/tmp/qa-e2e.js
```

Command:

```powershell
node .freebuff\tmp\qa-e2e.js
```

The initial run exited `1` before assertions because it reused stale authentication in the harness's temporary Chrome profile and timed out at the `/`-to-login redirect. The temporary profile's local/session storage was cleared, and the unchanged harness was rerun successfully:

- Passed: 33
- Failed: 0
- Exit code: `0`

Coverage included:

1. App opening and login redirect
2. Signup and dashboard navigation
3. Signed-in user display
4. `GET /api/auth/me`
5. Empty medication state
6. Medication creation and `08:00`/`20:00` schedule
7. Medication details
8. Interaction warning
9. Medication edit
10. Mark taken
11. Taken state across refresh
12. Undo taken
13. Rapid double submit
14. Duplicate medication names
15. Frequency-3 midnight wrap
16. Taken-dose pruning after delete
17. Inline validation errors
18. Backend unavailable error
19. Retry recovery
20. Invalid-session clearing
21. Login
22. Four responsive viewport checks
23. Form control labels
24. Button accessible names
25. Document language
26. Body contrast check
27. Muted-text contrast check
28. Logout
29. Keyboard focus visibility
30. Protected dashboard redirect

The harness prints 33 assertions because it includes separate viewport and responsive checks under the numbered run.

Screenshots were generated under `.freebuff/tmp/`, but screenshots are visual evidence only and do not replace assertions or test summaries.

## 7. Security verification

Temporary harness:

```text
.freebuff/tmp/qa-security.js
```

Command:

```powershell
node .freebuff\tmp\qa-security.js
```

Fresh result:

- Passed: 30
- Failed: 0
- Exit code: `0`

Coverage included:

- Independent account creation
- Cross-user medication read/update/delete isolation
- Unauthenticated medication rejection
- Malformed, wrong-secret and expired JWT rejection
- Deleted-account token rejection
- `/me` user secrecy
- 7-character password rejection
- 73-byte password rejection
- Duplicate username rejection
- Incorrect-password rejection
- Successful login
- Password/hash omission from login response
- Unknown-origin CORS rejection
- Configured-origin CORS acceptance
- Requests without an `Origin` header
- CORS preflight rejection
- Helmet security headers
- Login and signup rate limiting
- Independent signup budget
- Standard `429` envelope
- Health/404 secret and leak checks
- Server-log secret scan

The server-log scan in this harness could only inspect `/tmp` paths that were absent on the Windows environment. It was not used as the basis for a runtime-log success claim. Actual runtime log inspection is documented below.

## 8. Runtime log inspection

A dedicated local CE2 process was started on port `5788` with:

- Local database `medisync2_phase5_logcheck`
- `NODE_ENV=development`
- A test-only JWT secret
- `CLIENT_URL=http://localhost:5173`

Representative requests produced:

| Request | HTTP status |
|---|---|
| Signup | `201` |
| Incorrect login | `401` |
| Health | `200` |
| Medication creation | `201` |
| Invalid medication ID | `400` |

The runtime log was saved only under:

```text
.freebuff/tmp/phase5-local-server.log
```

The 423-byte log was scanned for password literals, JWTs, credential-bearing MongoDB URIs, the test JWT secret and bcrypt hashes. No such values were detected.

The temporary server was stopped after verification.

## 9. Simultaneous browser-session isolation

Temporary harness:

```text
.freebuff/tmp/phase5-browser-isolation.js
```

Command:

```powershell
node .freebuff\tmp\phase5-browser-isolation.js
```

Fresh result:

- Passed: 9
- Failed: 0
- Exit code: `0`

Two independent Chrome profiles were used to create separate local accounts and medications. Browser A could not see Browser B's medication; Browser B could not see, read, update or delete Browser A's medication. Logging out Browser A did not log out Browser B, and Browser B remained authenticated after refresh.

This evidence is browser-level session isolation in the local environment. It does not verify a production deployment.

## 10. Local SPA routing

Temporary harness:

```text
.freebuff/tmp/phase5-spa-routes.js
```

Command:

```powershell
node .freebuff\tmp\phase5-spa-routes.js
```

Fresh local Vite result:

- Passed: 12
- Failed: 0
- Exit code: `0`

Direct navigation and refresh behavior:

| State | `/login` | `/signup` | `/dashboard` |
|---|---|---|---|
| Signed out | Remains `/login` | Remains `/signup` | Redirects to `/login` |
| Signed in | Redirects to `/dashboard` | Redirects to `/dashboard` | Remains `/dashboard` |

This verifies Vite only. Production static-host routing was not deployed or tested.

## 11. Build-output secret inspection

`FE/dist` contained three build files:

- `index.html`
- one CSS asset
- one JavaScript asset

Inspection found:

- no `.env` file
- no private-key file
- no MongoDB credential/URI pattern
- no JWT-secret reference
- no API-key assignment pattern

Secret values are not listed in this report.

## 12. Manual accessibility checks

The manual/browser-harness category is separate from automated accessibility auditing:

- every form control had a label: passed
- every button had an accessible name: passed
- document language was `en`: passed
- body text contrast: `14.30:1`, passed the harness threshold
- muted text contrast: `5.08:1`, passed the harness threshold
- keyboard focus was visible in the login flow

These checks do not constitute full WCAG compliance.

## 13. Automated accessibility tooling

At the time of verification:

- `axe-core` was unavailable in CE2 and FE
- Lighthouse was unavailable locally
- `@axe-core/playwright` was unavailable
- No global Lighthouse or axe command was found
- No Lighthouse or axe module was found in the bounded Chrome installation/resource search

As a result, **axe/Lighthouse automated scanning was not performed** for login, signup or dashboard.

No package was installed and no package or lock file was changed.

## 14. Local versus production verification

Verified locally:

- CE2 unit/integration behavior
- FE logic and production build
- local smoke test
- local browser E2E
- local security harness
- local browser-session isolation
- local Vite direct routing
- local runtime log secrecy

Not verified:

- Render deployment
- Atlas production data
- live production HTTPS/CORS behavior
- deployed frontend routing
- production availability or uptime
- deployed SPA rewrite behavior
- full automated accessibility compliance
- real clinical validity of interaction rules

## 15. Limitations

- The browser automation scripts are temporary and located outside CE1/CE2/FE.
- The harnesses use local database state and local test accounts.
- Browser isolation used separate profiles, but it is not a distributed-session or production test.
- The runtime log scan is not a substitute for centralized secret or audit-log tooling.
- No account lockout, CAPTCHA or server-side JWT revocation is implemented.
- Taken-dose state is browser-local and not synchronized.
- The interaction rules are educational, small and not clinically validated.
- The automated suite does not include a component test framework or a full accessibility checker.

