/**
 * Centralized API client for the MediSync2 CE2 backend.
 *
 * Base URL comes from VITE_API_BASE_URL (see .env.example); the localhost
 * fallback only keeps `npm run dev` usable before a .env is created. No
 * production URL is hardcoded.
 *
 * Backend contract (CE2):
 *   success -> { success: true,  message, data }
 *   failure -> { success: false, message, errors?: string[] }
 */

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
).replace(/\/+$/, "");

/**
 * Error thrown for every failed request.
 * - status 0  : network/unreachable
 * - status 400: validation (`errors` holds the messages)
 * - status 401: missing/invalid/expired token or bad credentials
 * - status 409: duplicate username/email
 * - status 429: rate limited
 */
export class ApiError extends Error {
  constructor(message, status = 0, errors = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = Array.isArray(errors) ? errors : [];
  }

  get isUnauthorized() {
    return this.status === 401;
  }

  get isNetworkError() {
    return this.status === 0;
  }
}

/**
 * Low-level fetch wrapper: JSON in/out, bearer token, normalized errors.
 *
 * @param {string} path      Path beginning with "/", e.g. "/api/auth/login"
 * @param {object} [options]
 * @param {"GET"|"POST"|"PUT"|"PATCH"|"DELETE"} [options.method]
 * @param {unknown} [options.body]  Serialized as JSON when defined
 * @param {string|null} [options.token]  Sent as "Authorization: Bearer <token>"
 * @param {AbortSignal} [options.signal]
 * @returns {Promise<{success: boolean, message: string, data?: any}>}
 */
export async function apiRequest(path, { method = "GET", body, token, signal } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new ApiError(
      "Cannot reach the MediSync2 API. Check your connection and try again.",
      0
    );
  }

  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    throw new ApiError(
      payload?.message || `Request failed with status ${response.status}.`,
      response.status,
      payload?.errors
    );
  }

  return payload;
}

/** Auth endpoints. */
export const authApi = {
  /** POST /api/auth/signup -> data: { user, token } */
  signup: ({ username, email, password }) =>
    apiRequest("/api/auth/signup", {
      method: "POST",
      body: { username, email, password },
    }),

  /** POST /api/auth/login -> data: { user, token } */
  login: ({ identifier, password }) =>
    apiRequest("/api/auth/login", {
      method: "POST",
      body: { identifier, password },
    }),

  /** GET /api/auth/me -> data: { user } */
  me: (token, signal) => apiRequest("/api/auth/me", { token, signal }),
};

/**
 * Medication endpoints — every call is scoped to the token's user by CE2.
 * The server computes `doseTimes`; ownership is never taken from the body, so
 * `userId` is deliberately not accepted here.
 */
export const medicationsApi = {
  /** GET /api/medications -> data: { medications: [] } */
  getMedications: (token, signal) => apiRequest("/api/medications", { token, signal }),

  /** GET /api/medications/:id -> data: { medication } */
  getMedication: (id, token, signal) =>
    apiRequest(`/api/medications/${encodeURIComponent(id)}`, { token, signal }),

  /** POST /api/medications -> data: { medication } */
  addMedication: (medication, token) =>
    apiRequest("/api/medications", {
      method: "POST",
      token,
      body: toMedicationPayload(medication),
    }),

  /** PUT /api/medications/:id -> data: { medication } */
  updateMedication: (id, medication, token) =>
    apiRequest(`/api/medications/${encodeURIComponent(id)}`, {
      method: "PUT",
      token,
      body: toMedicationPayload(medication),
    }),

  /** DELETE /api/medications/:id -> data: { id } */
  deleteMedication: (id, token) =>
    apiRequest(`/api/medications/${encodeURIComponent(id)}`, {
      method: "DELETE",
      token,
    }),
};

/**
 * Sends only the fields CE2 whitelists. Derived values (`doseTimes`) and
 * ownership (`userId`) are always decided server-side.
 */
function toMedicationPayload(medication = {}) {
  const payload = {
    name: medication.name,
    dose: medication.dose,
    frequency: medication.frequency,
    startTime: medication.startTime,
  };

  if (medication.customGapHours !== undefined && medication.customGapHours !== null) {
    payload.customGapHours = medication.customGapHours;
  }
  if (medication.notes !== undefined && medication.notes !== null) {
    payload.notes = medication.notes;
  }

  return payload;
}

export { API_BASE_URL };
