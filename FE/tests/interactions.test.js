import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { findInteractionWarnings, normalizeMedicationName } from "../src/lib/interactions.js";
import rules from "../src/data/interactionRules.js";

let counter = 0;
function medication(name, doseTimes, customGapHours = 0) {
  counter += 1;
  return {
    id: `med-${counter}`,
    name,
    dose: "500mg",
    frequency: doseTimes.length,
    startTime: doseTimes[0] ?? "08:00",
    customGapHours,
    doseTimes,
  };
}

describe("rule set provenance", () => {
  it("contains exactly the six CE1 rules", () => {
    assert.equal(rules.length, 6);
    assert.deepEqual(
      rules.map((rule) => `${rule.drugA}+${rule.drugB}`),
      [
        "Aspirin+Ibuprofen",
        "Calcium+Iron",
        "Levothyroxine+Calcium",
        "Levothyroxine+Iron",
        "Ciprofloxacin+Calcium",
        "Warfarin+Aspirin",
      ]
    );
  });
});

describe("findInteractionWarnings — built-in rules", () => {
  it("warns when two matching medications are at the same time", () => {
    const warnings = findInteractionWarnings([
      medication("Aspirin", ["08:00"]),
      medication("Ibuprofen", ["08:00"]),
    ]);

    assert.equal(warnings.length, 1);
    assert.equal(warnings[0].source, "rule");
    assert.equal(warnings[0].minGapHours, 4);
    assert.equal(warnings[0].gap, 0);
    assert.equal(
      warnings[0].note,
      "Taking these too close together raises the risk of stomach irritation."
    );
  });

  it("does not warn when the doses are far enough apart", () => {
    const warnings = findInteractionWarnings([
      medication("Aspirin", ["08:00"]),
      medication("Ibuprofen", ["14:00"]),
    ]);
    assert.deepEqual(warnings, []);
  });

  it("matches names case-insensitively and trims whitespace", () => {
    const warnings = findInteractionWarnings([
      medication("  aspirin ", ["08:00"]),
      medication("IBUPROFEN", ["08:00"]),
    ]);
    assert.equal(warnings.length, 1);
  });

  it("does not match names that only contain the drug name (CE1 behaviour)", () => {
    const warnings = findInteractionWarnings([
      medication("Aspirin 500mg", ["08:00"]),
      medication("Ibuprofen", ["08:00"]),
    ]);
    assert.deepEqual(warnings, []);
  });

  it("does not duplicate a warning for repeated dose times", () => {
    const warnings = findInteractionWarnings([
      medication("Aspirin", ["08:00", "08:00"]),
      medication("Ibuprofen", ["08:00"]),
    ]);
    assert.equal(warnings.length, 1);
  });

  it("returns nothing for medications that no rule mentions", () => {
    const warnings = findInteractionWarnings([
      medication("Paracetamol", ["08:00"]),
      medication("Vitamin C", ["08:00"]),
    ]);
    assert.deepEqual(warnings, []);
  });

  it("never matches a medication against itself", () => {
    const warnings = findInteractionWarnings([
      medication("Aspirin", ["08:00"]),
      medication("Ibuprofen", ["20:00"]),
    ]);
    assert.deepEqual(warnings, []);
  });
});

describe("findInteractionWarnings — custom minimum gap", () => {
  it("uses the larger custom gap of the two medications", () => {
    const warnings = findInteractionWarnings([
      medication("Paracetamol", ["08:00"], 2),
      medication("Vitamin C", ["10:00"], 6),
    ]);

    assert.equal(warnings.length, 1);
    assert.equal(warnings[0].source, "custom");
    assert.equal(warnings[0].minGapHours, 6);
    assert.equal(
      warnings[0].note,
      "Custom spacing rule: needs at least 6h between doses."
    );
  });

  it("does not warn when the custom gap is satisfied", () => {
    const warnings = findInteractionWarnings([
      medication("Paracetamol", ["08:00"], 2),
      medication("Vitamin C", ["12:00"], 2),
    ]);
    assert.deepEqual(warnings, []);
  });

  it("reports a dose pair only once when a rule and a custom gap both apply", () => {
    const warnings = findInteractionWarnings([
      medication("Aspirin", ["08:00"], 6),
      medication("Ibuprofen", ["10:00"], 6),
    ]);

    assert.equal(warnings.length, 1);
    assert.equal(warnings[0].source, "rule");
    assert.match(warnings[0].note, /stomach irritation/);
  });
});

describe("normalizeMedicationName", () => {
  it("trims and lowercases", () => {
    assert.equal(normalizeMedicationName("  Aspirin "), "aspirin");
    assert.equal(normalizeMedicationName(undefined), "");
  });
});
