/**
 * Medication interaction warnings.
 *
 * Ported from CE1/script.js (`findRuleConflicts`, `findCustomGapConflicts`):
 * - a rule matches when a medication's name equals `drugA`/`drugB`
 *   case-insensitively (exact name match, as in CE1 — "Aspirin 500mg" does NOT
 *   match the "Aspirin" rule, and strengths are never stripped because that
 *   could create false matches);
 * - every pair of scheduled doses is compared with the shortest circular gap;
 * - a warning is produced when the gap is shorter than `minGapHours`;
 * - `customGapHours` adds the user's own minimum-spacing rule between every pair
 *   of medications, using the larger of the two values.
 *
 * Rules come verbatim from src/data/interactionRules.js (copied from
 * CE1/rules.json). No interaction rule or clinical advice is invented here.
 */
// Explicit .js extensions keep these modules importable by Node's test runner
// as well as by Vite.
import interactionRules from "../data/interactionRules.js";

import { circularGapHours, getDoseTimes } from "./schedule.js";

export function normalizeMedicationName(name) {
  return String(name ?? "").trim().toLowerCase();
}

function warningKey(medicationA, timeA, medicationB, timeB) {
  // Order-independent so a rule and a custom rule describing the same dose pair
  // collapse into one warning.
  const first = `${medicationA.id}|${timeA}`;
  const second = `${medicationB.id}|${timeB}`;
  return first <= second ? `${first}~${second}` : `${second}~${first}`;
}

function baseWarning(medicationA, timeA, medicationB, timeB) {
  return {
    medicationAId: medicationA.id,
    medicationAName: medicationA.name,
    medicationBId: medicationB.id,
    medicationBName: medicationB.name,
    timeA,
    timeB,
    gap: circularGapHours(timeA, timeB),
  };
}

/**
 * @param {Array} medications  Server medication records
 * @param {Array} rules        Defaults to the CE1 rule set
 * @returns {Array<object>} warnings, de-duplicated and sorted by time
 */
export function findInteractionWarnings(medications = [], rules = interactionRules) {
  const warnings = [];
  const seen = new Set();

  const add = (warning) => {
    if (seen.has(warning.id)) return;
    seen.add(warning.id);
    warnings.push(warning);
  };

  // --- 1. Built-in interaction rules ---------------------------------------
  for (const rule of rules) {
    const medicationsA = medications.filter(
      (medication) => normalizeMedicationName(medication.name) === normalizeMedicationName(rule.drugA)
    );
    const medicationsB = medications.filter(
      (medication) => normalizeMedicationName(medication.name) === normalizeMedicationName(rule.drugB)
    );

    for (const medicationA of medicationsA) {
      for (const medicationB of medicationsB) {
        if (medicationA.id === medicationB.id) continue; // same record cannot interact with itself

        for (const timeA of getDoseTimes(medicationA)) {
          for (const timeB of getDoseTimes(medicationB)) {
            const gap = circularGapHours(timeA, timeB);
            if (gap === null || gap >= rule.minGapHours) continue;

            add({
              ...baseWarning(medicationA, timeA, medicationB, timeB),
              id: warningKey(medicationA, timeA, medicationB, timeB),
              source: "rule",
              minGapHours: rule.minGapHours,
              note: rule.note,
            });
          }
        }
      }
    }
  }

  // --- 2. User-defined minimum spacing between any two medications ---------
  for (let i = 0; i < medications.length; i += 1) {
    for (let j = i + 1; j < medications.length; j += 1) {
      const medicationA = medications[i];
      const medicationB = medications[j];

      const requiredGap = Math.max(
        Number(medicationA.customGapHours) || 0,
        Number(medicationB.customGapHours) || 0
      );
      if (requiredGap <= 0) continue;

      for (const timeA of getDoseTimes(medicationA)) {
        for (const timeB of getDoseTimes(medicationB)) {
          const gap = circularGapHours(timeA, timeB);
          if (gap === null || gap >= requiredGap) continue;

          add({
            ...baseWarning(medicationA, timeA, medicationB, timeB),
            // Rules above win for the same dose pair, so a pair is never
            // reported twice with two different explanations.
            id: warningKey(medicationA, timeA, medicationB, timeB),
            source: "custom",
            minGapHours: requiredGap,
            note: `Custom spacing rule: needs at least ${requiredGap}h between doses.`,
          });
        }
      }
    }
  }

  return warnings.sort(
    (a, b) => a.timeA.localeCompare(b.timeA) || a.timeB.localeCompare(b.timeB)
  );
}
