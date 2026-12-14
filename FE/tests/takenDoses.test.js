import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  TAKEN_STORAGE_PREFIX,
  pruneTakenDoses,
  readTakenDoses,
  takenStorageKey,
  toggleTakenDose,
  writeTakenDoses,
} from "../src/lib/takenDoses.js";

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
    size: () => map.size,
  };
}

const DATE = "2026-03-01";
const SCHEDULE = [
  { key: "med-a|08:00" },
  { key: "med-a|20:00" },
  { key: "med-b|12:00" },
];

describe("takenStorageKey", () => {
  it("uses the stable user id", () => {
    assert.equal(takenStorageKey("64f0a1b2c3d4e5f60718293a"), `${TAKEN_STORAGE_PREFIX}:64f0a1b2c3d4e5f60718293a`);
  });

  it("returns null without an id (never stringifies an object)", () => {
    assert.equal(takenStorageKey(undefined), null);
    assert.equal(takenStorageKey(""), null);
    assert.equal(takenStorageKey(null), null);
  });

  it("keeps each user's state separate", () => {
    const storage = memoryStorage();
    writeTakenDoses("user-a", DATE, ["med-a|08:00"], storage);
    writeTakenDoses("user-b", DATE, ["med-b|12:00"], storage);

    assert.deepEqual(readTakenDoses("user-a", DATE, storage), ["med-a|08:00"]);
    assert.deepEqual(readTakenDoses("user-b", DATE, storage), ["med-b|12:00"]);
    assert.equal(storage.size(), 2);
  });
});

describe("read/write", () => {
  it("round-trips today's doses", () => {
    const storage = memoryStorage();
    writeTakenDoses("user-a", DATE, ["med-a|08:00", "med-a|20:00"], storage);
    assert.deepEqual(readTakenDoses("user-a", DATE, storage), ["med-a|08:00", "med-a|20:00"]);
  });

  it("starts empty on a new day", () => {
    const storage = memoryStorage();
    writeTakenDoses("user-a", DATE, ["med-a|08:00"], storage);
    assert.deepEqual(readTakenDoses("user-a", "2026-03-02", storage), []);
  });

  it("overwrites an outdated day instead of appending to it", () => {
    const storage = memoryStorage();
    writeTakenDoses("user-a", DATE, ["med-a|08:00"], storage);
    writeTakenDoses("user-a", "2026-03-02", ["med-b|12:00"], storage);
    assert.deepEqual(readTakenDoses("user-a", "2026-03-02", storage), ["med-b|12:00"]);
    assert.deepEqual(readTakenDoses("user-a", DATE, storage), []);
  });

  it("ignores malformed storage", () => {
    const storage = memoryStorage();
    storage.setItem(takenStorageKey("user-a"), "{not json");
    assert.deepEqual(readTakenDoses("user-a", DATE, storage), []);
  });

  it("ignores a record with an unexpected shape", () => {
    const storage = memoryStorage();
    storage.setItem(takenStorageKey("user-a"), JSON.stringify({ date: DATE, doses: "nope" }));
    assert.deepEqual(readTakenDoses("user-a", DATE, storage), []);
  });

  it("does nothing without a user or storage", () => {
    const storage = memoryStorage();
    writeTakenDoses(undefined, DATE, ["x"], storage);
    assert.equal(storage.size(), 0);
    assert.deepEqual(readTakenDoses("user-a", DATE, null), []);
  });
});

describe("toggleTakenDose", () => {
  it("adds a dose, then removes it", () => {
    const afterMark = toggleTakenDose([], "med-a|08:00");
    assert.deepEqual(afterMark, ["med-a|08:00"]);

    const afterUndo = toggleTakenDose(afterMark, "med-a|08:00");
    assert.deepEqual(afterUndo, []);
  });

  it("does not mutate the input array", () => {
    const original = [];
    toggleTakenDose(original, "med-a|08:00");
    assert.deepEqual(original, []);
  });
});

describe("pruneTakenDoses", () => {
  it("drops doses of deleted medications and changed times", () => {
    const stored = ["med-a|08:00", "med-deleted|09:00", "med-a|21:00", "med-b|12:00"];
    assert.deepEqual(pruneTakenDoses(stored, SCHEDULE), ["med-a|08:00", "med-b|12:00"]);
  });

  it("keeps everything when the schedule matches", () => {
    const stored = SCHEDULE.map((dose) => dose.key);
    assert.deepEqual(pruneTakenDoses(stored, SCHEDULE), stored);
  });

  it("returns an empty list when no medication remains", () => {
    assert.deepEqual(pruneTakenDoses(["med-a|08:00"], []), []);
  });
});
