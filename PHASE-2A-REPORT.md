# MediSync2 — Phase 2A Report

**Phase:** 2A — CE2 backend hardening (security + correctness defects carried over from the Phase 1 audit)
**Deliverable touched:** `CE2/` only (`CE1/` left frozen as the original frontend)
**Baseline:** `backend/` (the audited original implementation, unchanged)
**Date:** 2026-12-10
**Status:** ✅ Complete — 68/68 verification checks pass

---

## 1. Scope

Phase 1 audited the original project and split it into two frozen deliverables:

- `CE1/` — hand-written HTML/CSS/vanilla JS frontend (frozen, not modified this phase)
- `CE2/` — Express + Mongoose MVC backend (the only folder changed in Phase 2A)

Phase 2A fixes the backend findings raised in the audit — missing HTTP security headers, a
CORS rejection that leaked configuration and answered with `500`, unlimited credential
guessing, a password policy weaker than bcrypt's own behaviour, and two validation defects
that returned wrong status codes or contradictory messages. No feature, route or
response shape was added or removed.

---

## 2. Changes

| ID | Finding | Fix | Files |
|---|---|---|---|
| 2A-1 | No security headers; `X-Powered-By` advertised Express | `helmet()` + `app.disable("x-powered-by")` | `CE2/server.js` |
| 2A-2 | Rejected origins got a `500` explaining `CLIENT_URL` and `NODE_ENV` | `403` with generic `"Origin not allowed."` | `CE2/server.js` |
| 2A-3 | Unlimited login/signup attempts (brute force) | 10 requests / 15 min / IP, separate budgets per endpoint | `CE2/middleware/rateLimitMiddleware.js` (new), `CE2/routes/authRoutes.js`, `CE2/package.json` |
| 2A-4 | Signup accepted 6-character passwords; login silently truncated >72-byte secrets | Minimum 8 characters, maximum 72 UTF-8 **bytes**, enforced on signup *and* login | `CE2/controllers/authController.js` |
| 2A-5 | Array/primitive JSON body on `POST /api/medications` threw → `500` | Explicit `input === null` guard → `400` with `"Request body must be a JSON object."` | `CE2/controllers/medicationController.js` |
| 2A-6 | Validation emitted contradictory errors (`"Frequency must be 1–4"` **and** `"Frequency is required"`) | `"is required"` only when the field is genuinely absent from the body | `CE2/controllers/medicationController.js` |
| 2A-7 | Error middleware leaked stacks whenever `NODE_ENV` was unset | Stack traces only when `NODE_ENV === "development"`; unset is treated as production | `CE2/middleware/errorMiddleware.js` |
| 2A-8 | Per-IP limiter would see the proxy IP as one client on Render | `app.set("trust proxy", 1)` in production only | `CE2/server.js` |
| 2A-9 | Setup error message pointed at the old `backend/.env.example` path | Message now names `CE2/.env.example` | `CE2/config/db.js` |

Dependencies added: `helmet@^8.3.1`, `express-rate-limit@^8.7.5` (with `package-lock.json`
refreshed). Both are the project's existing npm toolchain; there is no new build step.

### 2.1 Why each fix matters

**2A-1 — security headers.** `helmet()` now returns `Content-Security-Policy`,
`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Strict-Transport-Security`,
`Referrer-Policy` and `Cross-Origin-Opener-Policy`. This blocks MIME sniffing, framing and
referrer leakage on every response, including errors.

**2A-2 — CORS rejection.** The old handler replied `500 Origin not allowed by CORS. Add it to
CLIENT_URL (NODE_ENV=production).` — an unauthenticated client could map the server's
configuration and infrastructure from it, and a policy decision was reported as a server
fault. It is now `403` + `{"success":false,"message":"Origin not allowed."}` in the
documented envelope, with no `Access-Control-Allow-Origin` echoed back.

**2A-3 — credential rate limiting.** Two independent limiter instances, so exhausting the
login budget cannot lock a user out of signing up (and vice versa). Login and signup are
throttled; `/api/auth/me`, `/api/health` and the medication routes are not. The `429` body
reuses `{success, message}`, so clients that only understand the documented envelope can
still handle it, and `RateLimit`/`Retry-After` headers are sent.

**2A-4 — password policy.** bcrypt hashes only the first 72 bytes, so the old login path
silently compared truncated input — two different long passwords could authenticate the same
account. Over-length passwords are now rejected with `400` rather than truncated, and the
check is byte-based (`Buffer.byteLength`), so multi-byte characters cannot slip past a
character count.

**2A-5 / 2A-6 — validation correctness.** A client error is no longer reported as a server
error, and a present-but-invalid field no longer generates a second, contradictory message
next to its specific one. Genuinely omitted fields are still reported individually.

**2A-7 — error disclosure.** Treating an unset `NODE_ENV` as production means a deployment
that forgot the variable fails closed instead of publishing stack traces and internal paths.

---

## 3. Verification

`.freebuff/tmp/phase2a-http-test.js` boots `CE2/server.js` against an isolated throwaway
MongoDB (`127.0.0.1:27099`, not the project database) and asserts the fixes over real HTTP.
It prints status codes only — never tokens, passwords or connection strings.

Run:

```bash
mongod --dbpath /tmp/p2a-db --port 27099 --bind_ip 127.0.0.1 &
node .freebuff/tmp/phase2a-http-test.js
```

Result:

```
===== RESULT: 68 passed, 0 failed =====
```

| Area | Checks | Outcome |
|---|---|---|
| Security headers (`nosniff`, CSP, HSTS, referrer, COOP, no `X-Powered-By`) | 8 | pass |
| CORS: unknown origin `403`, generic body, no allow-origin echo, no config leak; allowed origin and no-`Origin` clients still work | 7 | pass |
| Limiter scope: `/api/health` ×12 and `/api/auth/me` ×11 never throttled | 2 | pass |
| Password policy: 7 chars `400`, 73 bytes `400`, 40 multi-byte chars (80 bytes) `400`, exactly 72 bytes `201`, normal login `200` | 12 | pass |
| M1: array body `400` (was `500`), string body `400` | 3 | pass |
| M2: specific errors present, no contradictory `"is required"`; omitted fields still reported | 6 | pass |
| Medication CRUD, server-side `doseTimes`, mass-assignment block, cross-user `404`s, invalid id `400`, JSON `404`, malformed JSON `400`, delete | 14 | pass |
| Error handling: dev keeps stack, production has none and a generic message | 8 | pass |
| Rate limiting: 10×`401` then `429`, documented envelope, retry-window message, `RateLimit` header, budgets independent, other endpoints unaffected | 8 | pass |

Not run this phase: `npm run smoke-test` and `node e2e-browser.js` (both need a live Atlas or
local database plus Chrome; `e2e-browser.js` also still lacks the `puppeteer-core`
dependency). Their assertions are covered more strictly by the HTTP harness above, but they
were not re-executed, so they are reported as unverified rather than passing.

---

## 4. Behaviour and compatibility notes

- No route was added, removed or renamed; all existing status codes and response shapes are
  preserved, so `CE1` and the Postman collection keep working.
- Three intentional behaviour changes, all new rejections of previously accepted bad input:
  passwords shorter than 8 characters (`400`), passwords over 72 bytes (`400`), and more than
  10 login or signup requests per IP per 15 minutes (`429`).
- `trust proxy` is set only when `NODE_ENV=production`, so local development is unaffected.
- If `NODE_ENV` is unset, error responses no longer include stack traces.

---

## 5. Open items (not part of Phase 2A)

1. **Client/server password rule mismatch.** `CE1/signup.js` still rejects at 6 characters
   (`"Password must be at least 6 characters."`), while the API now requires 8. A 6–7
   character password passes the client check and fails at the API with `400`. CE1 was frozen
   this phase, so the fix belongs to a later frontend phase.
2. **`CE2/README.md` is now stale.** Its Notes section still says "There is no rate limiting
   or account lockout on the auth routes yet," and the password rule is undocumented.
3. **`smoke-test.js` `MONGODB_URI` precedence.** Carried over unchanged; the script still lets
   an environment value override the intended test database.
4. **Remaining known gaps.** No account lockout or CAPTCHA beyond IP rate limiting (an
   attacker with many IPs is not stopped); the JWT still lives in `localStorage`, cannot be
   revoked before expiry and is `7d`; no automated CI pipeline.

---

## 6. Conclusion

All nine Phase 2A findings are fixed in `CE2/` and verified over real HTTP against a live
server and throwaway database: 68/68 checks pass, with no regression in authentication,
medication CRUD, ownership isolation or error handling. The backend now sends security
headers, refuses to explain its CORS configuration to unknown origins, throttles credential
guessing, enforces a bcrypt-safe password policy, and reports client errors as client errors.

The one user-visible risk introduced is the password-rule mismatch with the frozen `CE1`
frontend (item 1 in §5), which should be resolved before the next end-to-end demo.
