/**
 * Shared test configuration and small request helpers.
 *
 * Importing this module ensures the API has a JWT secret for the run. The
 * secret is generated per process and never printed, so no credential is
 * exposed by the test output.
 */
const crypto = require("crypto");
const request = require("supertest");

const { createApp } = require("../../app");
const { loginLimiter, signupLimiter } = require("../../middleware/rateLimitMiddleware");

if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
}
// Tests are ordinary development-mode runs unless a test overrides this.
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = "development";
}

/** Builds the app for a given configuration. Defaults to a development app. */
function buildApp(options = {}) {
  return createApp({ nodeEnv: process.env.NODE_ENV, clientUrl: "", ...options });
}

/**
 * Clears the in-process rate-limit counters.
 *
 * The limiter instances are module-level singletons, so without this the
 * signup budget consumed by one test would leak into the next. Keyed by the
 * client IP, which supertest reports as a loopback address.
 */
function resetRateLimiters() {
  const keys = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];
  for (const key of keys) {
    loginLimiter.resetKey(key);
    signupLimiter.resetKey(key);
  }
}

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

let counter = 0;

/** Creates a user through the API and returns { res, token, user, credentials }. */
async function signup(app, overrides = {}) {
  counter += 1;
  const credentials = {
    username: overrides.username || `user_${Date.now()}_${counter}`.slice(0, 30),
    email: overrides.email || `user_${Date.now()}_${counter}@test.com`,
    password: overrides.password || "Passw0rd123",
  };
  const res = await request(app).post("/api/auth/signup").send(credentials);
  return {
    res,
    credentials,
    token: res.body?.data?.token,
    user: res.body?.data?.user,
  };
}

/** A valid medication payload; override individual fields as needed. */
function medicationPayload(overrides = {}) {
  return {
    name: "Aspirin",
    dose: "500mg",
    frequency: 2,
    startTime: "08:00",
    customGapHours: 4,
    ...overrides,
  };
}

module.exports = {
  buildApp,
  resetRateLimiters,
  bearer,
  signup,
  medicationPayload,
  request,
};
