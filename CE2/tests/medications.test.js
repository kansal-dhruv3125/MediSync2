const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const {
  buildApp,
  resetRateLimiters,
  bearer,
  signup,
  medicationPayload,
  request,
} = require("./helpers/test-app");
const { startTestDb, stopTestDb, clearTestDb } = require("./helpers/test-db");

const app = buildApp();
let token;

before(async () => {
  await startTestDb();
});

beforeEach(async () => {
  await clearTestDb();
  resetRateLimiters();
  ({ token } = await signup(app));
});

after(async () => {
  await stopTestDb();
});

describe("POST /api/medications", () => {
  it("creates a medication and computes doseTimes server-side", async () => {
    const res = await request(app).post("/api/medications").set(bearer(token)).send(medicationPayload());

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.medication.name, "Aspirin");
    assert.deepEqual(res.body.data.medication.doseTimes, ["08:00", "20:00"]);
  });

  it("computes four evenly spaced doses", async () => {
    const res = await request(app)
      .post("/api/medications")
      .set(bearer(token))
      .send(medicationPayload({ frequency: 4, startTime: "06:00" }));

    assert.deepEqual(res.body.data.medication.doseTimes, ["06:00", "12:00", "18:00", "00:00"]);
  });

  it("takes userId from the token, not the request body (mass assignment)", async () => {
    const { user } = await signup(app);
    const res = await request(app)
      .post("/api/medications")
      .set(bearer(token))
      .send({ ...medicationPayload(), userId: user.id, _id: "000000000000000000000000" });

    assert.equal(res.status, 201);
    assert.notEqual(res.body.data.medication.userId, user.id);
    assert.notEqual(res.body.data.medication.id, "000000000000000000000000");
  });

  it("rejects every omitted required field individually", async () => {
    const res = await request(app).post("/api/medications").set(bearer(token)).send({});

    assert.equal(res.status, 400);
    assert.equal(res.body.message, "Validation failed.");
    assert.equal(res.body.errors.length, 4);
    assert.ok(res.body.errors.some((e) => /name is required/i.test(e)));
    assert.ok(res.body.errors.some((e) => /Dose is required/i.test(e)));
    assert.ok(res.body.errors.some((e) => /frequency is required/i.test(e)));
    assert.ok(res.body.errors.some((e) => /First dose time is required/i.test(e)));
  });

  it("reports present-but-invalid fields without contradictory 'required' errors (Phase 2A regression)", async () => {
    const res = await request(app)
      .post("/api/medications")
      .set(bearer(token))
      .send({ name: "X", dose: "1mg", frequency: 9, startTime: "25:99" });

    assert.equal(res.status, 400);
    const errors = res.body.errors.join(" | ");
    assert.match(errors, /between 1 and 4/);
    assert.match(errors, /HH:MM/);
    assert.doesNotMatch(errors, /frequency is required/i);
    assert.doesNotMatch(errors, /dose time is required/i);
  });

  it("returns 400 (not 500) for a JSON array body (Phase 2A regression)", async () => {
    const res = await request(app).post("/api/medications").set(bearer(token)).send([]);

    assert.equal(res.status, 400);
    assert.equal(res.body.message, "Validation failed.");
    assert.ok(res.body.errors.some((e) => /must be a JSON object/.test(e)));
  });

  it("returns 400 for a non-object JSON string body", async () => {
    const res = await request(app)
      .post("/api/medications")
      .set(bearer(token))
      .set("Content-Type", "application/json")
      .send(JSON.stringify("just a string"));

    assert.equal(res.status, 400);
  });

  it("rejects out-of-range gap, over-long name and over-long notes", async () => {
    const badGap = await request(app)
      .post("/api/medications")
      .set(bearer(token))
      .send(medicationPayload({ customGapHours: 13 }));
    const longName = await request(app)
      .post("/api/medications")
      .set(bearer(token))
      .send(medicationPayload({ name: "x".repeat(101) }));
    const longNotes = await request(app)
      .post("/api/medications")
      .set(bearer(token))
      .send(medicationPayload({ notes: "x".repeat(501) }));

    assert.equal(badGap.status, 400);
    assert.equal(longName.status, 400);
    assert.equal(longNotes.status, 400);
  });

  it("requires authentication", async () => {
    const res = await request(app).post("/api/medications").send(medicationPayload());
    assert.equal(res.status, 401);
  });
});

describe("GET /api/medications", () => {
  it("lists only the authenticated user's medications", async () => {
    const other = await signup(app);
    await request(app).post("/api/medications").set(bearer(token)).send(medicationPayload());
    await request(app)
      .post("/api/medications")
      .set(bearer(other.token))
      .send(medicationPayload({ name: "Ibuprofen" }));

    const mine = await request(app).get("/api/medications").set(bearer(token));
    const theirs = await request(app).get("/api/medications").set(bearer(other.token));

    assert.equal(mine.status, 200);
    assert.equal(mine.body.data.medications.length, 1);
    assert.equal(mine.body.data.medications[0].name, "Aspirin");
    assert.equal(theirs.body.data.medications.length, 1);
    assert.equal(theirs.body.data.medications[0].name, "Ibuprofen");
  });

  it("requires authentication", async () => {
    const res = await request(app).get("/api/medications");
    assert.equal(res.status, 401);
  });
});

describe("GET /api/medications/:id", () => {
  it("returns an owned medication", async () => {
    const created = await request(app).post("/api/medications").set(bearer(token)).send(medicationPayload());
    const id = created.body.data.medication.id;

    const res = await request(app).get(`/api/medications/${id}`).set(bearer(token));
    assert.equal(res.status, 200);
    assert.equal(res.body.data.medication.id, id);
  });

  it("returns 400 for a malformed id", async () => {
    const res = await request(app).get("/api/medications/not-a-valid-id").set(bearer(token));
    assert.equal(res.status, 400);
  });

  it("returns 404 for an unknown id", async () => {
    const res = await request(app).get("/api/medications/000000000000000000000000").set(bearer(token));
    assert.equal(res.status, 404);
  });
});

describe("PUT /api/medications/:id", () => {
  it("updates whitelisted fields and recomputes doseTimes", async () => {
    const created = await request(app).post("/api/medications").set(bearer(token)).send(medicationPayload());
    const id = created.body.data.medication.id;

    const res = await request(app)
      .put(`/api/medications/${id}`)
      .set(bearer(token))
      .send({ dose: "100mg", frequency: 3, startTime: "09:30" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.medication.dose, "100mg");
    assert.deepEqual(res.body.data.medication.doseTimes, ["09:30", "17:30", "01:30"]);
  });

  it("ignores a mass-assigned userId", async () => {
    const created = await request(app).post("/api/medications").set(bearer(token)).send(medicationPayload());
    const id = created.body.data.medication.id;
    const { user } = await signup(app);

    const res = await request(app)
      .put(`/api/medications/${id}`)
      .set(bearer(token))
      .send({ userId: user.id, dose: "250mg" });

    assert.equal(res.status, 200);
    assert.notEqual(res.body.data.medication.userId, user.id);
  });

  it("rejects an empty name and an invalid frequency", async () => {
    const created = await request(app).post("/api/medications").set(bearer(token)).send(medicationPayload());
    const id = created.body.data.medication.id;

    const emptyName = await request(app).put(`/api/medications/${id}`).set(bearer(token)).send({ name: "   " });
    const badFrequency = await request(app).put(`/api/medications/${id}`).set(bearer(token)).send({ frequency: 0 });

    assert.equal(emptyName.status, 400);
    assert.equal(badFrequency.status, 400);
  });

  it("returns 404 for an unknown id", async () => {
    const res = await request(app)
      .put("/api/medications/000000000000000000000000")
      .set(bearer(token))
      .send({ dose: "1mg" });
    assert.equal(res.status, 404);
  });
});

describe("DELETE /api/medications/:id", () => {
  it("deletes an owned medication and reports it gone afterwards", async () => {
    const created = await request(app).post("/api/medications").set(bearer(token)).send(medicationPayload());
    const id = created.body.data.medication.id;

    const res = await request(app).delete(`/api/medications/${id}`).set(bearer(token));
    const after = await request(app).get(`/api/medications/${id}`).set(bearer(token));
    const list = await request(app).get("/api/medications").set(bearer(token));

    assert.equal(res.status, 200);
    assert.equal(after.status, 404);
    assert.equal(list.body.data.medications.length, 0);
  });
});

describe("cross-user isolation", () => {
  it("hides another user's medication behind a 404 for read, update and delete", async () => {
    const created = await request(app).post("/api/medications").set(bearer(token)).send(medicationPayload());
    const id = created.body.data.medication.id;
    const other = await signup(app);

    const read = await request(app).get(`/api/medications/${id}`).set(bearer(other.token));
    const update = await request(app).put(`/api/medications/${id}`).set(bearer(other.token)).send({ dose: "999mg" });
    const remove = await request(app).delete(`/api/medications/${id}`).set(bearer(other.token));

    assert.equal(read.status, 404);
    assert.equal(update.status, 404);
    assert.equal(remove.status, 404);

    // The owner's record is untouched by the rejected attempts.
    const stillThere = await request(app).get(`/api/medications/${id}`).set(bearer(token));
    assert.equal(stillThere.status, 200);
    assert.equal(stillThere.body.data.medication.dose, "500mg");
  });
});

describe("route and body error handling", () => {
  it("returns a JSON 404 for an unknown API route", async () => {
    const res = await request(app).get("/api/does-not-exist");

    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  });

  it("returns 400 for malformed JSON", async () => {
    const res = await request(app)
      .post("/api/auth/signup")
      .set("Content-Type", "application/json")
      .send("{invalid json");

    assert.equal(res.status, 400);
    assert.match(res.body.message, /Invalid JSON/);
  });
});
