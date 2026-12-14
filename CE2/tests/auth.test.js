const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

const { buildApp, resetRateLimiters, bearer, signup, request } = require("./helpers/test-app");
const { startTestDb, stopTestDb, clearTestDb } = require("./helpers/test-db");
const User = require("../models/User");

const app = buildApp();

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

describe("POST /api/auth/signup", () => {
  it("creates an account and returns a token", async () => {
    const { res, credentials } = await signup(app);

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(typeof res.body.data.token, "string");
    assert.ok(res.body.data.token.length > 20);
    assert.equal(res.body.data.user.username, credentials.username);
    assert.equal(res.body.data.user.email, credentials.email);
    assert.ok(res.body.data.user.id);
  });

  it("never returns or stores a plaintext password", async () => {
    const { res, credentials } = await signup(app);

    assert.ok(!JSON.stringify(res.body).toLowerCase().includes("passwordhash"));
    assert.ok(!JSON.stringify(res.body).includes(credentials.password));

    const stored = await User.findOne({ username: credentials.username }).select("+passwordHash");
    assert.notEqual(stored.passwordHash, credentials.password);
    assert.match(stored.passwordHash, /^\$2[aby]\$/); // bcrypt hash
  });

  it("normalizes username and email to lowercase", async () => {
    const { res } = await signup(app, { username: "MixedCase_User", email: "MixedCase@Test.com" });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.user.username, "mixedcase_user");
    assert.equal(res.body.data.user.email, "mixedcase@test.com");
  });

  it("rejects a duplicate email with 409", async () => {
    const { credentials } = await signup(app);
    const again = await request(app).post("/api/auth/signup").send({
      username: "someone_else",
      email: credentials.email,
      password: "Passw0rd123",
    });

    assert.equal(again.status, 409);
    assert.match(again.body.message, /email is already registered/i);
  });

  it("rejects a duplicate username with 409", async () => {
    const { credentials } = await signup(app);
    const again = await request(app).post("/api/auth/signup").send({
      username: credentials.username,
      email: "different@test.com",
      password: "Passw0rd123",
    });

    assert.equal(again.status, 409);
    assert.match(again.body.message, /username is already taken/i);
  });

  it("rejects missing fields with a validation error envelope", async () => {
    const res = await request(app).post("/api/auth/signup").send({});

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, "Validation failed.");
    assert.ok(res.body.errors.some((e) => /Username is required/.test(e)));
    assert.ok(res.body.errors.some((e) => /Email is required/.test(e)));
    assert.ok(res.body.errors.some((e) => /Password is required/.test(e)));
  });

  it("rejects an invalid username, invalid email and short password", async () => {
    const res = await request(app).post("/api/auth/signup").send({
      username: "no",
      email: "not-an-email",
      password: "short1",
    });

    assert.equal(res.status, 400);
    assert.ok(res.body.errors.some((e) => /3-30 characters/.test(e)));
    assert.ok(res.body.errors.some((e) => /valid email/.test(e)));
    assert.ok(res.body.errors.some((e) => /at least 8 characters/.test(e)));
  });

  it("rejects a 7-character password (Phase 2A minimum)", async () => {
    const res = await request(app).post("/api/auth/signup").send({
      username: "shortpw",
      email: "shortpw@test.com",
      password: "1234567",
    });

    assert.equal(res.status, 400);
    assert.ok(res.body.errors.some((e) => /at least 8 characters/.test(e)));
  });

  it("rejects a 73-byte password (Phase 2A bcrypt limit)", async () => {
    const res = await request(app).post("/api/auth/signup").send({
      username: "longpw",
      email: "longpw@test.com",
      password: "a".repeat(73),
    });

    assert.equal(res.status, 400);
    assert.ok(res.body.errors.some((e) => /at most 72 bytes/.test(e)));
  });

  it("rejects a multi-byte password over 72 bytes despite being under 72 characters", async () => {
    const res = await request(app).post("/api/auth/signup").send({
      username: "multibyte",
      email: "multibyte@test.com",
      password: "\u00e9".repeat(40), // 40 characters, 80 UTF-8 bytes
    });

    assert.equal(res.status, 400);
    assert.ok(res.body.errors.some((e) => /at most 72 bytes/.test(e)));
  });

  it("accepts a password of exactly 72 bytes", async () => {
    const res = await request(app).post("/api/auth/signup").send({
      username: "exact72",
      email: "exact72@test.com",
      password: "a".repeat(72),
    });

    assert.equal(res.status, 201);
  });
});

describe("POST /api/auth/login", () => {
  it("logs in with the username", async () => {
    const { credentials } = await signup(app);
    const res = await request(app).post("/api/auth/login").send({
      identifier: credentials.username,
      password: credentials.password,
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(typeof res.body.data.token, "string");
    assert.equal(res.body.data.user.username, credentials.username);
  });

  it("logs in with the email", async () => {
    const { credentials } = await signup(app);
    const res = await request(app).post("/api/auth/login").send({
      identifier: credentials.email,
      password: credentials.password,
    });

    assert.equal(res.status, 200);
  });

  it("returns the same generic 401 for a wrong password and an unknown account", async () => {
    const { credentials } = await signup(app);

    const wrongPassword = await request(app).post("/api/auth/login").send({
      identifier: credentials.username,
      password: "WrongPassword1",
    });
    const unknownUser = await request(app).post("/api/auth/login").send({
      identifier: "nobody_here",
      password: "WrongPassword1",
    });

    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownUser.status, 401);
    assert.equal(wrongPassword.body.message, unknownUser.body.message);
    assert.match(wrongPassword.body.message, /Incorrect username\/email or password/);
  });

  it("rejects a missing identifier or password with 400", async () => {
    const noIdentifier = await request(app).post("/api/auth/login").send({ password: "Passw0rd123" });
    const noPassword = await request(app).post("/api/auth/login").send({ identifier: "someone" });

    assert.equal(noIdentifier.status, 400);
    assert.equal(noPassword.status, 400);
  });

  it("rejects an over-long password with 400 instead of silently truncating it", async () => {
    const { credentials } = await signup(app);
    const res = await request(app).post("/api/auth/login").send({
      identifier: credentials.username,
      password: "a".repeat(100),
    });

    assert.equal(res.status, 400);
    assert.ok(res.body.errors.some((e) => /at most 72 bytes/.test(e)));
  });

  it("accepts the correct 72-byte password it was created with", async () => {
    const password = "b".repeat(72);
    await signup(app, { username: "exactlogin", email: "exactlogin@test.com", password });

    const res = await request(app).post("/api/auth/login").send({
      identifier: "exactlogin",
      password,
    });
    assert.equal(res.status, 200);
  });
});

describe("GET /api/auth/me (JWT authentication)", () => {
  it("rejects a request without a token", async () => {
    const res = await request(app).get("/api/auth/me");

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /Authentication required/);
  });

  it("rejects a malformed token", async () => {
    const res = await request(app).get("/api/auth/me").set(bearer("not.a.jwt"));

    assert.equal(res.status, 401);
    assert.match(res.body.message, /invalid or has expired/);
  });

  it("rejects a token signed with a different secret", async () => {
    const { user } = await signup(app);
    const forged = jwt.sign({ id: user.id }, "a-different-secret", { expiresIn: "1h" });

    const res = await request(app).get("/api/auth/me").set(bearer(forged));
    assert.equal(res.status, 401);
  });

  it("rejects an expired token", async () => {
    const { user } = await signup(app);
    const expired = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: -10 });

    const res = await request(app).get("/api/auth/me").set(bearer(expired));
    assert.equal(res.status, 401);
  });

  it("returns the authenticated user for a valid token", async () => {
    const { token, user } = await signup(app);
    const res = await request(app).get("/api/auth/me").set(bearer(token));

    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.id, user.id);
    assert.equal(res.body.data.user.username, user.username);
    assert.ok(!JSON.stringify(res.body).toLowerCase().includes("passwordhash"));
  });

  it("rejects a valid token whose account no longer exists", async () => {
    const { token, user } = await signup(app);
    await User.deleteOne({ _id: user.id });

    const res = await request(app).get("/api/auth/me").set(bearer(token));
    assert.equal(res.status, 401);
    assert.match(res.body.message, /Account not found/);
  });
});
