/**
 * Medication form validation, mirroring the CE2 rules:
 *   name 1-100, dose 1-50, frequency 1-4, startTime 24h HH:MM,
 *   customGapHours 0-12, notes <= 500.
 * The API stays authoritative; this only gives immediate feedback.
 */

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const FREQUENCIES = [
  { value: 1, label: "Once a day" },
  { value: 2, label: "Twice a day" },
  { value: 3, label: "3 times a day" },
  { value: 4, label: "4 times a day" },
];

export const GAP_OPTIONS = [
  { value: 0, label: "No minimum gap" },
  { value: 1, label: "At least 1 hour" },
  { value: 2, label: "At least 2 hours" },
  { value: 3, label: "At least 3 hours" },
  { value: 4, label: "At least 4 hours" },
  { value: 6, label: "At least 6 hours" },
  { value: 8, label: "At least 8 hours" },
  { value: 12, label: "At least 12 hours" },
];

export const EMPTY_MEDICATION_FORM = {
  name: "",
  dose: "",
  frequency: 2,
  startTime: "08:00",
  customGapHours: 0,
  notes: "",
};

/** Form state -> API payload (numbers coerced, strings trimmed). */
export function toMedicationInput(form) {
  return {
    name: String(form.name ?? "").trim(),
    dose: String(form.dose ?? "").trim(),
    frequency: Number(form.frequency),
    startTime: String(form.startTime ?? "").trim(),
    customGapHours: Number(form.customGapHours ?? 0),
    notes: String(form.notes ?? "").trim(),
  };
}

/** Medication record -> form state (for editing). */
export function medicationToForm(medication) {
  return {
    name: medication?.name ?? "",
    dose: medication?.dose ?? "",
    frequency: Number(medication?.frequency ?? 2),
    startTime: medication?.startTime ?? "08:00",
    customGapHours: Number(medication?.customGapHours ?? 0),
    notes: medication?.notes ?? "",
  };
}

/** Returns a field -> message map; an empty object means valid. */
export function validateMedication(form) {
  const errors = {};
  const name = String(form.name ?? "").trim();
  const dose = String(form.dose ?? "").trim();
  const frequency = Number(form.frequency);
  const startTime = String(form.startTime ?? "").trim();
  const gap = Number(form.customGapHours);
  const notes = String(form.notes ?? "").trim();

  if (!name) errors.name = "Medication name is required.";
  else if (name.length > 100) errors.name = "Name must be at most 100 characters.";

  if (!dose) errors.dose = "Dose is required.";
  else if (dose.length > 50) errors.dose = "Dose must be at most 50 characters.";

  if (!Number.isInteger(frequency) || frequency < 1 || frequency > 4) {
    errors.frequency = "Frequency must be between 1 and 4 doses per day.";
  }

  if (!startTime) errors.startTime = "Please choose a first dose time.";
  else if (!TIME_PATTERN.test(startTime)) errors.startTime = "Time must be in 24h HH:MM format.";

  if (!Number.isInteger(gap) || gap < 0 || gap > 12) {
    errors.customGapHours = "Minimum gap must be a whole number between 0 and 12 hours.";
  }

  if (notes.length > 500) errors.notes = "Notes must be at most 500 characters.";

  return errors;
}
