import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  buildDailySchedule,
  circularGapHours,
  computeDoseTimes,
  getDoseTimes,
  getUpcomingDoses,
  getDateKey,
  minutesToTime,
  normalizeTime,
  timeToMinutes,
} from "../src/lib/schedule.js";

const medication = (overrides) => ({
  id: "med-1",
  name: "Aspirin",
  dose: "500mg",
  frequency: 2,
  startTime: "08:00",
  customGapHours: 0,
  doseTimes: [],
  ...overrides,
});

describe("computeDoseTimes (CE1 algorithm)", () => {
  it("returns one dose for frequency 1", () => {
    assert.deepEqual(computeDoseTimes(1, "08:00"), ["08:00"]);
  });

  it("splits the day evenly for frequency 2", () => {
    assert.deepEqual(computeDoseTimes(2, "08:00"), ["08:00", "20:00"]);
  });

  it("splits the day evenly for frequency 3", () => {
    assert.deepEqual(computeDoseTimes(3, "08:00"), ["08:00", "16:00", "00:00"]);
  });

  it("splits the day evenly for frequency 4", () => {
    assert.deepEqual(computeDoseTimes(4, "08:00"), ["08:00", "14:00", "20:00", "02:00"]);
  });

  it("wraps across midnight", () => {
    assert.deepEqual(computeDoseTimes(2, "22:00"), ["22:00", "10:00"]);
    assert.deepEqual(computeDoseTimes(3, "22:00"), ["22:00", "06:00", "14:00"]);
  });

  it("rejects invalid frequency/time input", () => {
    assert.deepEqual(computeDoseTimes(0, "08:00"), []);
    assert.deepEqual(computeDoseTimes(5, "08:00"), []);
    assert.deepEqual(computeDoseTimes(2, "25:00"), []);
    assert.deepEqual(computeDoseTimes(2, ""), []);
  });
});

describe("time helpers", () => {
  it("normalizes and converts times", () => {
    assert.equal(normalizeTime("8:05"), "08:05");
    assert.equal(normalizeTime("08:05"), "08:05");
    assert.equal(normalizeTime("24:00"), null);
    assert.equal(timeToMinutes("08:30"), 510);
    assert.equal(timeToMinutes("bad"), null);
  });

  it("wraps minutes around midnight", () => {
    assert.equal(minutesToTime(0), "00:00");
    assert.equal(minutesToTime(1439), "23:59");
    assert.equal(minutesToTime(1440), "00:00");
    assert.equal(minutesToTime(-30), "23:30");
    assert.equal(minutesToTime(1470), "00:30");
  });

  it("computes the shortest circular gap", () => {
    assert.equal(circularGapHours("23:00", "01:00"), 2);
    assert.equal(circularGapHours("08:00", "08:00"), 0);
    assert.equal(circularGapHours("08:00", "20:00"), 12);
  });

  it("builds a local date key", () => {
    assert.equal(getDateKey(new Date(2026, 0, 5)), "2026-01-05");
  });
});

describe("getDoseTimes", () => {
  it("prefers server-provided doseTimes", () => {
    assert.deepEqual(
      getDoseTimes(medication({ doseTimes: ["09:00", "21:00"] })),
      ["09:00", "21:00"]
    );
  });

  it("falls back to local calculation when doseTimes are missing", () => {
    assert.deepEqual(getDoseTimes(medication({ doseTimes: [] })), ["08:00", "20:00"]);
    assert.deepEqual(getDoseTimes(medication({ doseTimes: undefined })), ["08:00", "20:00"]);
  });

  it("drops invalid and duplicate times", () => {
    assert.deepEqual(
      getDoseTimes(medication({ doseTimes: ["08:00", "08:00", "nope", "20:00"] })),
      ["08:00", "20:00"]
    );
  });
});

describe("buildDailySchedule", () => {
  it("is chronological and uses a stable medication|time key", () => {
    const schedule = buildDailySchedule([
      medication({ id: "a", name: "Aspirin", doseTimes: ["20:00", "08:00"] }),
      medication({ id: "b", name: "Calcium", frequency: 1, startTime: "12:00", doseTimes: ["12:00"] }),
    ]);

    assert.deepEqual(
      schedule.map((dose) => dose.time),
      ["08:00", "12:00", "20:00"]
    );
    assert.equal(schedule[0].key, "a|08:00");
    assert.equal(schedule[1].key, "b|12:00");
  });

  it("never duplicates the same medication + time", () => {
    const schedule = buildDailySchedule([
      medication({ id: "a", doseTimes: ["08:00", "08:00", "20:00"] }),
    ]);
    assert.equal(schedule.length, 2);
  });

  it("orders by time, then name", () => {
    const schedule = buildDailySchedule([
      medication({ id: "b", name: "Zinc", frequency: 1, startTime: "08:00", doseTimes: ["08:00"] }),
      medication({ id: "a", name: "Aspirin", frequency: 1, startTime: "08:00", doseTimes: ["08:00"] }),
    ]);
    assert.deepEqual(
      schedule.map((dose) => dose.name),
      ["Aspirin", "Zinc"]
    );
  });

  it("returns an empty list when there is no usable schedule", () => {
    assert.deepEqual(buildDailySchedule([]), []);
    assert.deepEqual(buildDailySchedule([{ id: "x", name: "X", dose: "1", doseTimes: [] }]), []);
  });
});

describe("getUpcomingDoses", () => {
  const schedule = buildDailySchedule([
    medication({ id: "a", doseTimes: ["08:00"] }),
    medication({ id: "b", name: "Calcium", doseTimes: ["20:00"] }),
  ]);

  it("returns the next doses today", () => {
    const upcoming = getUpcomingDoses(schedule, new Date(2026, 0, 5, 12, 0), 2);
    assert.deepEqual(
      upcoming.map((dose) => [dose.time, dose.dayOffset]),
      [
        ["20:00", 0],
        ["08:00", 1],
      ]
    );
  });

  it("rolls into tomorrow just before midnight", () => {
    const upcoming = getUpcomingDoses(schedule, new Date(2026, 0, 5, 23, 30), 1);
    assert.deepEqual(
      upcoming.map((dose) => [dose.time, dose.dayOffset]),
      [["08:00", 1]]
    );
  });

  it("includes a midnight dose tomorrow when today is over", () => {
    const midnightSchedule = buildDailySchedule([
      medication({ id: "m", name: "Midnight", frequency: 1, startTime: "00:00", doseTimes: ["00:00"] }),
    ]);
    const upcoming = getUpcomingDoses(midnightSchedule, new Date(2026, 0, 5, 23, 59), 1);
    assert.deepEqual(
      upcoming.map((dose) => [dose.time, dose.dayOffset]),
      [["00:00", 1]]
    );
  });

  it("returns nothing for an empty schedule", () => {
    assert.deepEqual(getUpcomingDoses([], new Date()), []);
  });
});
