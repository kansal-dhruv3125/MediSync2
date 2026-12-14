const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const { buildApp, resetRateLimiters, bearer, signup, request } = require("./helpers/test-app");
const { startTestDb, stopTestDb, clearTestDb } = require("./helpers/test-db");

const app = buildApp();
const MAX_ATTEMPTS = 10;

before(async () => {
  await startTestDb();
});

beforeEach(async () => {
  await clearTestDb();
  resetRateLimiters();
});

after(async () => {
  await stopTestDb();
});

async function attemptLogin(identifier) {
  return request(app).post("/api/auth/login").send({ identifier, password: "WrongPassword1" });
}

describe("login rate limiting (Phase 2A regression)", () => {
  it("allows 10 attempts and blocks the 11th with 429", async () => {
    const { credentials } = await signup(app);

    const statuses = [];
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
      statuses.push((await attemptLogin(credentials.username)).status);
    }
    const blocked = await attemptLogin(credentials.username);

    assert.deepEqual(statuses, Array(MAX_ATTEMPTS).fill(401));
    assert.equal(blocked.status, 429);
  });

  it("returns the documented error envelope with a retry window", async () => {
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) await attemptLogin("someone");

    const res = await attemptLogin("someone");

    assert.equal(res.status, 429);
    assert.equal(res.body.success, false);
    assert.equal(typeof res.body.message, "string");
    assert.match(res.body.message, /15 minutes/);
    assert.ok(res.headers["ratelimit"] || res.headers["retry-after"]);
  });
});

describe("signup rate limiting", () => {
  it("has its own budget, so an exhausted login budget does not block signup", async () => {
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) await attemptLogin("someone");
    const blocked = await attemptLogin("someone");
    assert.equal(blocked.status, 429);

    const res = await request(app).post("/api/auth/signup").send({
      username: `after_limit_${Date.now()}`.slice(0, 30),
      email: `after_limit_${Date.now()}@test.com`,
      password: "Passw0rd123",
    });
    assert.equal(res.status, 201);
  });

  it("blocks the 11th signup attempt with 429", async () => {
    const statuses = [];
    for (let i = 0; i < MAX_ATTEMPTS + 1; i += 1) {
      const res = await request(app).post("/api/auth/signup").send({
        username: `burst_${Date.now()}_${i}`.slice(0, 30),
        email: `burst_${Date.now()}_${i}@test.com`,
        password: "Passw0rd123",
      });
      statuses.push(res.status);
    }

    assert.deepEqual(statuses.slice(0, MAX_ATTEMPTS), Array(MAX_ATTEMPTS).fill(201));
    assert.equal(statuses[MAX_ATTEMPTS], 429);
  });
});

describe("limiter scope", () => {
  it("never throttles the health endpoint", async () => {
    for (let i = 0; i < MAX_ATTEMPTS + 2; i += 1) {
      const res = await request(app).get("/api/health");
      assert.equal(res.status, 200);
    }
  });

  it("does not throttle /api/auth/me", async () => {
    const { token } = await signup(app);

    for (let i = 0; i < MAX_ATTEMPTS + 1; i += 1) {
      const res = await request(app).get("/api/auth/me").set(bearer(token));
      assert.equal(res.status, 200);
    }
  });

  it("does not throttle medication routes", async () => {
    const { token } = await signup(app);

    for (let i = 0; i < MAX_ATTEMPTS + 1; i += 1) {
      const res = await request(app).get("/api/medications").set(bearer(token));
      assert.equal(res.status, 200);
    }
  });
});
