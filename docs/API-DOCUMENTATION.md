# MediSync2 API Documentation

This document describes the API behavior implemented in CE2 source code. It does not claim live deployment or completed Phase 5 verification.

## 1. Base URL and environment

### Development

CE2 defaults to port `5000`:

```text
http://localhost:5000
```

All API paths below are prefixed with `/api` except the service metadata endpoint `/` and the health endpoint `/api/health`.

### FE configuration

FE uses `VITE_API_BASE_URL` and otherwise falls back to:

```text
http://localhost:5000
```

This is compiled into the FE bundle. The variable must be set before `npm run build` for a static production build.

### CE1 configuration

CE1 resolves the API base URL in this order:

1. `window.MEDISYNC_API_URL`
2. `localStorage["medisync_api_url"]`
3. `http://localhost:5000` for localhost/loopback
4. `https://medisync2-api.onrender.com` for a deployed frontend

The CE1 and FE frontend origins must be allowed through `CLIENT_URL` for browser requests.

## 2. Response envelope

Normal successful and error responses use:

```json
{
  "success": true,
  "message": "A human-readable message.",
  "data": {}
}
```

Validation and other array-valued errors may add:

```json
{
  "success": false,
  "message": "Validation failed.",
  "errors": ["Error message."]
}
```

Do not send or document real tokens or credentials in API examples.

## 3. Endpoint summary

| Method | Path | Authentication | Purpose |
|---|---|---|---|
| `GET` | `/` | None | Service metadata |
| `GET` | `/api/health` | None | API and database status |
| `POST` | `/api/auth/signup` | None | Create a user account and return a JWT |
| `POST` | `/api/auth/login` | None | Authenticate a user and return a JWT |
| `GET` | `/api/auth/me` | Bearer token | Get the current user |
| `GET` | `/api/medications` | Bearer token | List the caller's medications |
| `POST` | `/api/medications` | Bearer token | Create a medication |
| `GET` | `/api/medications/:id` | Bearer token | Get one owned medication |
| `PUT` | `/api/medications/:id` | Bearer token | Update one owned medication |
| `DELETE` | `/api/medications/:id` | Bearer token | Delete one owned medication |

## 4. JWT Bearer authentication

Protected requests send:

```http
Authorization: Bearer <jwt>
```

CE2 signs JWTs with `JWT_SECRET` and gives them a 7-day expiry. The token payload contains the user ID.

Missing or invalid bearer tokens return `401`. CE2 does not implement refresh tokens or server-side JWT revocation.

## 5. Service metadata

### `GET /`

Authentication: none.

Success response:

```json
{
  "success": true,
  "message": "Welcome to the MediSync2 API.",
  "data": {
    "name": "MediSync2 API",
    "environment": "development",
    "endpoints": [
      "/api/health",
      "/api/auth",
      "/api/medications"
    ]
  }
}
```

The `environment` field is `NODE_ENV` or `development` if it is unset.

## 6. Health endpoint

### `GET /api/health`

Authentication: none.

Success when the API process is running:

```json
{
  "success": true,
  "message": "API is running and connected to the database.",
  "data": {
    "status": "ok",
    "server": "ok",
    "environment": "development",
    "database": "connected",
    "databaseConnected": true,
    "uptimeSeconds": 12
  }
}
```

When MongoDB is disconnected, the response remains HTTP `200` but reports the database status separately:

```json
{
  "success": true,
  "message": "API is running, but MongoDB is not connected.",
  "data": {
    "status": "ok",
    "server": "ok",
    "environment": "production",
    "database": "disconnected",
    "databaseConnected": false,
    "uptimeSeconds": 12
  }
}
```

Other possible database state strings are `connected`, `connecting`, `disconnecting` and `uninitialized`.

## 7. Signup

### `POST /api/auth/signup`

Authentication: none. The endpoint is rate limited.

Request body:

```json
{
  "username": "alice_01",
  "email": "alice@example.com",
  "password": "ExamplePass123"
}
```

Validation:

- `username` is required
- username length is 3–30 characters
- username may contain only lowercase-compatible `a-z`, `0-9` and `_`
- username and email are trimmed and normalized to lowercase
- `email` is required and must match the source's basic email pattern
- `password` is required
- password length is at least 8 characters
- password length is at most 72 UTF-8 bytes

Success status: `201`

```json
{
  "success": true,
  "message": "Account created successfully.",
  "data": {
    "user": {
      "id": "<user-id>",
      "username": "alice_01",
      "email": "alice@example.com",
      "createdAt": "<timestamp>"
    },
    "token": "<jwt>"
  }
}
```

Duplicate username or email: `409`

```json
{
  "success": false,
  "message": "This username is already taken."
}
```

Or:

```json
{
  "success": false,
  "message": "This email is already registered."
}
```

Validation failure: `400`

```json
{
  "success": false,
  "message": "Validation failed.",
  "errors": [
    "Username must be 3-30 characters.",
    "Password must be at most 72 bytes (UTF-8)."
  ]
}
```

## 8. Login

### `POST /api/auth/login`

Authentication: none. The endpoint is rate limited.

Request body:

```json
{
  "identifier": "alice_01",
  "password": "ExamplePass123"
}
```

CE2 also accepts `username` or `email` instead of `identifier`.

The identifier is trimmed and lowercased. Passwords above 72 UTF-8 bytes are rejected.

Success status: `200`

```json
{
  "success": true,
  "message": "Logged in successfully.",
  "data": {
    "user": {
      "id": "<user-id>",
      "username": "alice_01",
      "email": "alice@example.com",
      "createdAt": "<timestamp>"
    },
    "token": "<jwt>"
  }
}
```

Missing identifier or password: `400`

```json
{
  "success": false,
  "message": "Validation failed.",
  "errors": [
    "Username or email is required."
  ]
}
```

Unknown account or incorrect password: `401`

```json
{
  "success": false,
  "message": "Incorrect username/email or password."
}
```

## 9. Current user

### `GET /api/auth/me`

Authentication: required.

```http
Authorization: Bearer <jwt>
```

Success status: `200`

```json
{
  "success": true,
  "message": "Authenticated user.",
  "data": {
    "user": {
      "id": "<user-id>",
      "username": "alice_01",
      "email": "alice@example.com",
      "createdAt": "<timestamp>"
    }
  }
}
```

Missing or invalid token:

```json
{
  "success": false,
  "message": "Authentication required. Please log in."
}
```

An expired or malformed token receives `401` with the session-invalid message. If a valid token references an account that no longer exists, CE2 returns `401` and `"Account not found for this session. Please log in again."`

## 10. Medication field rules

The medication request fields are:

| Field | Create required | Update | Rules |
|---|---:|---:|---|
| `name` | Yes | Optional | String, 1–100 characters after trimming |
| `dose` | Yes | Optional | String, 1–50 characters after trimming |
| `frequency` | Yes | Optional | Integer 1–4 |
| `startTime` | Yes | Optional | Exact `HH:MM`, `00:00`–`23:59` |
| `customGapHours` | No | Optional | Integer 0–12, default `0` |
| `notes` | No | Optional | String, maximum 500 characters after trimming |

Create operations require `name`, `dose`, `frequency`, and `startTime`. For update operations, any whitelisted field subset is accepted.

`userId` and `doseTimes` are not set from request bodies. `doseTimes` is derived by CE2. Unknown fields are not copied onto the medication record.

## 11. Medication schedule

CE2 derives `doseTimes` using:

```text
gapMinutes = 1440 / frequency
dose[i] = (startTimeMinutes + i * gapMinutes) modulo 1440
```

Examples:

- frequency `2`, start `08:00` -> `["08:00","20:00"]`
- frequency `3`, start `22:00` -> `["22:00","06:00","14:00"]`
- frequency `4`, start `08:00` -> `["08:00","14:00","20:00","02:00"]`

Create and update both return the stored medication including recomputed `doseTimes`.

## 12. Medication object

A medication response uses the Mongoose JSON shape with `id` instead of `_id`:

```json
{
  "id": "<medication-id>",
  "userId": "<owner-user-id>",
  "name": "Aspirin",
  "dose": "500mg",
  "frequency": 2,
  "startTime": "08:00",
  "customGapHours": 4,
  "doseTimes": ["08:00", "20:00"],
  "notes": "After breakfast",
  "createdAt": "<timestamp>",
  "updatedAt": "<timestamp>"
}
```

The `userId` is included in API output, but clients must not use it to change ownership.

## 13. List medications

### `GET /api/medications`

Authentication: required.

Success status: `200`

```json
{
  "success": true,
  "message": "Medications loaded.",
  "data": {
    "medications": [
      {
        "id": "<medication-id>",
        "userId": "<owner-user-id>",
        "name": "Aspirin",
        "dose": "500mg",
        "frequency": 2,
        "startTime": "08:00",
        "customGapHours": 4,
        "doseTimes": ["08:00", "20:00"],
        "notes": "After breakfast",
        "createdAt": "<timestamp>",
        "updatedAt": "<timestamp>"
      }
    ]
  }
}
```

The list is sorted by newest first and contains only medications owned by the authenticated user.

## 14. Create medication

### `POST /api/medications`

Authentication: required.

Request body:

```json
{
  "name": "Aspirin",
  "dose": "500mg",
  "frequency": 2,
  "startTime": "08:00",
  "customGapHours": 4,
  "notes": "After breakfast"
}
```

Success status: `201`

```json
{
  "success": true,
  "message": "Medication added.",
  "data": {
    "medication": {
      "id": "<medication-id>",
      "userId": "<owner-user-id>",
      "name": "Aspirin",
      "dose": "500mg",
      "frequency": 2,
      "startTime": "08:00",
      "customGapHours": 4,
      "doseTimes": ["08:00", "20:00"],
      "notes": "After breakfast",
      "createdAt": "<timestamp>",
      "updatedAt": "<timestamp>"
    }
  }
}
```

Validation failure: `400`

```json
{
  "success": false,
  "message": "Validation failed.",
  "errors": [
    "Medication name is required.",
    "Dose is required.",
    "Frequency must be an integer between 1 and 4.",
    "First dose time must be in 24h \"HH:MM\" format."
  ]
}
```

An array or primitive JSON body is rejected as `"Request body must be a JSON object."`

## 15. Get one medication

### `GET /api/medications/:id`

Authentication: required.

Success status: `200`

```json
{
  "success": true,
  "message": "Medication loaded.",
  "data": {
    "medication": {
      "id": "<medication-id>",
      "userId": "<owner-user-id>",
      "name": "Aspirin",
      "dose": "500mg",
      "frequency": 2,
      "startTime": "08:00",
      "customGapHours": 4,
      "doseTimes": ["08:00", "20:00"],
      "notes": "After breakfast",
      "createdAt": "<timestamp>",
      "updatedAt": "<timestamp>"
    }
  }
}
```

Invalid ID:

```json
{
  "success": false,
  "message": "Invalid medication ID."
}
```

Status: `400`.

Unknown or foreign medication: `404`

```json
{
  "success": false,
  "message": "Medication not found."
}
```

## 16. Update medication

### `PUT /api/medications/:id`

Authentication: required.

Request body example:

```json
{
  "dose": "250mg",
  "startTime": "09:00",
  "frequency": 3
}
```

The controller updates only whitelisted fields. It then recomputes `doseTimes` from the resulting `frequency` and `startTime`.

Success status: `200`

```json
{
  "success": true,
  "message": "Medication updated.",
  "data": {
    "medication": {
      "id": "<medication-id>",
      "userId": "<owner-user-id>",
      "name": "Aspirin",
      "dose": "250mg",
      "frequency": 3,
      "startTime": "09:00",
      "customGapHours": 4,
      "doseTimes": ["09:00", "17:00", "01:00"],
      "notes": "After breakfast",
      "createdAt": "<timestamp>",
      "updatedAt": "<timestamp>"
    }
  }
}
```

Invalid ID: `400`; unknown or foreign medication: `404`; field validation failure: `400`.

## 17. Delete medication

### `DELETE /api/medications/:id`

Authentication: required.

Success status: `200`

```json
{
  "success": true,
  "message": "Medication deleted.",
  "data": {
    "id": "<medication-id>"
  }
}
```

Invalid ID: `400`; unknown or foreign medication: `404`.

## 18. Ownership behavior

All medication routes are protected by JWT middleware.

- create sets `userId` from `req.user.id`
- list filters by `req.user.id`
- get/update/delete resolve `_id` plus `req.user.id`
- another user's medication returns `404`
- an invalid MongoDB ObjectId returns `400`
- `userId` and `doseTimes` in the request body are not accepted as client ownership/schedule values

This prevents one authenticated user from reading, modifying or deleting another user's medication through a known ID.

## 19. CORS behavior

CORS is configured in [CE2/app.js](../CE2/app.js).

`CLIENT_URL` is a comma-separated list of exact browser origins. An origin must include scheme and host, optionally port, and must not contain a path or trailing slash.

Behavior:

- requests without an `Origin` header are allowed
- development with an empty `CLIENT_URL` allows any origin
- development with `CLIENT_URL` set allows only matching origins
- production allows only origins in `CLIENT_URL`
- unknown production origins receive `403`

Unknown-origin CORS response:

```json
{
  "success": false,
  "message": "Origin not allowed."
}
```

The CORS failure is not documented as an HTTP `500`. No `Access-Control-Allow-Origin` header is added for a rejected origin.

## 20. Rate limiting

The signup and login endpoints have separate in-process limiter instances.

- window: 15 minutes
- limit: 10 requests per IP
- each endpoint has its own budget
- the limiters do not apply to `/api/auth/me`
- the limiters do not apply to `/api/health`
- the limiters do not apply to medication routes

The `429` response uses:

```json
{
  "success": false,
  "message": "Too many authentication attempts. Please try again in 15 minutes."
}
```

The limiter store is process-local. A distributed deployment with multiple API instances would not share the same budget. In production, CE2 enables trust of one proxy hop so `X-Forwarded-For` can be used for per-IP rate limiting.

## 21. Cross-cutting HTTP errors

| Status | Source behavior |
|---|---|
| `400` | Validation failure, malformed JSON, invalid medication ObjectId or body not accepted as a JSON object |
| `401` | Missing, malformed, expired or wrong-secret JWT; bad credentials; account missing for the JWT |
| `403` | Browser origin rejected by production CORS |
| `404` | Unknown route or medication record not owned by the caller |
| `409` | Duplicate username or email |
| `413` | JSON body larger than 50 KB or the parser's configured body limit |
| `429` | Credential endpoint exceeded its 10-request-per-15-minute limiter |
| `500` | Unexpected server error or missing JWT configuration |

Malformed JSON:

```json
{
  "success": false,
  "message": "Invalid JSON in request body."
}
```

Unknown route:

```json
{
  "success": false,
  "message": "Route not found: GET /api/unknown"
}
```

Too-large body:

```json
{
  "success": false,
  "message": "Request body is too large."
}
```

Production unexpected error:

```json
{
  "success": false,
  "message": "Internal server error."
}
```

When `NODE_ENV=development`, centralized error handling can include the error stack. Unset `NODE_ENV` is treated as production by the error middleware and does not include the stack.

## 22. Environment and deployment references

CE2 environment variables:

| Variable | Source behavior |
|---|---|
| `MONGODB_URI` | Required; must be a valid MongoDB URI |
| `JWT_SECRET` | Required for signup/login/JWT verification |
| `PORT` | Optional; default `5000` |
| `NODE_ENV` | Optional; `development` or `production` controls CORS and error behavior |
| `CLIENT_URL` | Optional comma-separated exact browser origins |

The source also uses `VITE_API_BASE_URL` in FE. Real `.env` values and credentials are intentionally omitted from this document.

The Render deployment behavior is described by [render.yaml](../render.yaml): CE2 is the service root, the health probe is `/api/health`, `MONGODB_URI` and `JWT_SECRET` are dashboard-provided values, and `NODE_ENV=production`.
