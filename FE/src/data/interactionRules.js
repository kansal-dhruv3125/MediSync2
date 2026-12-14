/**
 * Drug-interaction rules.
 *
 * Copied verbatim from `CE1/rules.json` (the audited original data file) so the
 * React frontend evaluates exactly the same six rules. Nothing has been added,
 * edited or clinically reworded. These rules are educational only and are NOT
 * clinically validated.
 */
const interactionRules = [
  {
    drugA: "Aspirin",
    drugB: "Ibuprofen",
    minGapHours: 4,
    note: "Taking these too close together raises the risk of stomach irritation.",
  },
  {
    drugA: "Calcium",
    drugB: "Iron",
    minGapHours: 2,
    note: "Calcium can block the body from absorbing iron if taken at the same time.",
  },
  {
    drugA: "Levothyroxine",
    drugB: "Calcium",
    minGapHours: 4,
    note: "Calcium can reduce how well Levothyroxine is absorbed.",
  },
  {
    drugA: "Levothyroxine",
    drugB: "Iron",
    minGapHours: 4,
    note: "Iron can reduce how well Levothyroxine is absorbed.",
  },
  {
    drugA: "Ciprofloxacin",
    drugB: "Calcium",
    minGapHours: 2,
    note: "Calcium can reduce how well this antibiotic is absorbed.",
  },
  {
    drugA: "Warfarin",
    drugB: "Aspirin",
    minGapHours: 6,
    note: "Both thin the blood, so taking them close together raises bleeding risk.",
  },
];

export default interactionRules;
