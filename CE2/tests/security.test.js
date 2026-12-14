const { describe, it, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const { buildApp, resetRateLimiters, request } = require("./helpers/test-app");
const { startTestDb, stopTestDb, clearTestDb } = require("./helpers/test-db");

const devApp = buildApp({ nodeEnv: "development", clientUrl: "" });
const prodApp = buildApp({ nodeEnv: "production", clientUrl: "http://allowed.local, https://app.example" });

before(async () => {
  await startTestDb();
});

beforeEach(async () => {
  await clearTestDb();
  resetRateLimiters();
});

afterEach(() => {
  process.env.NODE_ENV = "development";
});

after(async () => {
  await stopTestDb();
});

let counter = 0;
function uniqueSignup() {
  counter += 1;
  return {
    username: `sec_${Date.now()}_${counter}`.slice(0, 30),
    email: `sec_${Date.now()}_${counter}@test.com`,
    password: "Passw0rd123",
  };
}

describe("security headers (Phase 2A regression)", () => {
  it("sets the expected helmet headers on a normal response", async () => {
    const res = await request(devApp).get("/api/health");

    assert.equal(res.status, 200);
    assert.equal(res.headers["x-powered-by"], undefined);
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.ok(res.headers["x-frame-options"] || /frame-ancestors/.test(res.headers["content-security-policy"] || ""));
    assert.ok(res.headers["content-security-policy"]);
    assert.ok(res.headers["strict-transport-security"]);
    assert.ok(res.headers["referrer-policy"]);
    assert.ok(res.headers["cross-origin-opener-policy"]);
  });

  it("sets the same headers on error responses", async () => {
    const res = await request(devApp).get("/api/does-not-exist");

    assert.equal(res.status, 404);
    assert.equal(res.headers["x-powered-by"], undefined);
    assert.equal(res.headers["x-content-type-options"], "nosniff");
  });
});

describe("CORS", () => {
  it("rejects an unknown origin with a generic 403 (Phase 2A regression)", async () => {
    const res = await request(prodApp).get("/api/health").set("Origin", "https://evil.example");

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, "Origin not allowed.");
    assert.equal(res.headers["access-control-allow-origin"], undefined);
  });

  it("does not disclose CLIENT_URL or NODE_ENV in the rejection", async () => {
    // The error middleware reads NODE_ENV at request time, so align it with the app.
    process.env.NODE_ENV = "production";
    const res = await request(prodApp).get("/api/health").set("Origin", "https://evil.example");

    assert.doesNotMatch(res.text, /CLIENT_URL|NODE_ENV|allowed\.local|app\.example/);
    assert.equal(res.body.stack, undefined);
  });

  it("allows a configured origin and echoes it back", async () => {
    const allowed = await request(prodApp).get("/api/health").set("Origin", "http://allowed.local");
    const second = await request(prodApp).get("/api/health").set("Origin", "https://app.example");

    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers["access-control-allow-origin"], "http://allowed.local");
    assert.equal(second.headers["access-control-allow-origin"], "https://app.example");
  });

  it("allows non-browser clients that send no Origin header", async () => {
    const res = await request(prodApp).get("/api/health");
    assert.equal(res.status, 200);
  });

  it("accepts a comma-separated origin list for dev, CE1 and a future frontend", async () => {
    const listApp = buildApp({
      nodeEnv: "production",
      clientUrl: "http://localhost:8080, https://ce1.example.com,https://fe.example.com",
    });

    for (const origin of ["http://localhost:8080", "https://ce1.example.com", "https://fe.example.com"]) {
      const res = await request(listApp).get("/api/health").set("Origin", origin);
      assert.equal(res.status, 200, `origin ${origin} should be allowed`);
      assert.equal(res.headers["access-control-allow-origin"], origin);
    }

    // Origins are matched exactly: a lookalike suffix and a trailing slash are not accepted.
    const lookalike = await request(listApp).get("/api/health").set("Origin", "https://ce1.example.com.evil.test");
    const trailingSlash = await request(listApp).get("/api/health").set("Origin", "https://ce1.example.com/");
    assert.equal(lookalike.status, 403);
    assert.equal(trailingSlash.status, 403);
  });

  it("allows any origin in development when CLIENT_URL is unset", async () => {
    const res = await request(devApp).get("/api/health").set("Origin", "http://localhost:8080");
    assert.equal(res.status, 200);
    assert.equal(res.headers["access-control-allow-origin"], "http://localhost:8080");
  });
});

describe("error disclosure", () => {
  const originalSecret = process.env.JWT_SECRET;

  afterEach(() => {
    process.env.JWT_SECRET = originalSecret;
  });

  it("includes a stack trace in development", async () => {
    process.env.NODE_ENV = "development";
    delete process.env.JWT_SECRET;
    const originalError = console.error;
    console.error = () => {};
    try {
      const res = await request(buildApp({ nodeEnv: "development" })).post("/api/auth/signup").send(uniqueSignup());

      assert.equal(res.status, 500);
      assert.ok(res.body.stack, "development responses should carry a stack for debugging");
    } finally {
      console.error = originalError;
    }
  });

  it("hides the stack and the message in production", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.JWT_SECRET;
    const originalError = console.error;
    console.error = () => {};
    try {
      const res = await request(prodApp).post("/api/auth/signup").send(uniqueSignup());

      assert.equal(res.status, 500);
      assert.equal(res.body.message, "Internal server error.");
      assert.equal(res.body.stack, undefined);
      assert.doesNotMatch(res.text, /JWT_SECRET|at [A-Za-z]:\\/);
    } finally {
      console.error = originalError;
    }
  });

  it("rejects an oversized body with 413", async () => {
    const res = await request(devApp)
      .post("/api/auth/signup")
      .send({ ...uniqueSignup(), notes: "x".repeat(60 * 1024) });

    assert.equal(res.status, 413);
    assert.match(res.body.message, /too large/i);
  });
});
