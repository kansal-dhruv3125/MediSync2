/**
 * Daily scheduling helpers.
 *
 * Dose calculation is ported from CE1/script.js (`computeDoseTimes`), which is
 * also what CE2 uses server-side: a dose every (24h / frequency) starting at
 * `startTime`, wrapping past midnight. All four supported frequencies divide
 * 1440 evenly, so the split is always a whole number of minutes.
 *
 * CE2 computes and stores `doseTimes`, and those server values are treated as
 * the source of truth here. The local calculation is only a fallback for records
 * that arrive without them (e.g. optimistic UI before a refetch).
 */

export const MINUTES_PER_DAY = 1440;

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function twoDigits(value) {
  return String(value).padStart(2, "0");
}

/** Accepts "8:05" / "08:05"; returns "08:05" or null when invalid. */
export function normalizeTime(value) {
  const raw = String(value ?? "").trim();
  if (TIME_PATTERN.test(raw)) return raw;
  const parts = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (!parts) return null;
  const hours = Number(parts[1]);
  const minutes = Number(parts[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${twoDigits(hours)}:${twoDigits(minutes)}`;
}

/** "08:30" -> 510. Returns null for an invalid time. */
export function timeToMinutes(value) {
  const normalized = normalizeTime(value);
  if (!normalized) return null;
  const [hours, minutes] = normalized.split(":").map(Number);
  return hours * 60 + minutes;
}

/** 510 -> "08:30"; wraps around midnight in both directions. */
export function minutesToTime(totalMinutes) {
  const rounded = Math.round(Number(totalMinutes));
  const normalized = ((rounded % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${twoDigits(Math.floor(normalized / 60))}:${twoDigits(normalized % 60)}`;
}

/**
 * CE1 algorithm, unchanged:
 *   gap = 1440 / frequency; dose i = startTime + i * gap, wrapped modulo 1440.
 */
export function computeDoseTimes(frequency, startTime) {
  const count = Number(frequency);
  const startMinutes = timeToMinutes(startTime);
  if (!Number.isInteger(count) || count < 1 || count > 4 || startMinutes === null) {
    return [];
  }

  const gapMinutes = MINUTES_PER_DAY / count;
  const times = [];
  for (let index = 0; index < count; index += 1) {
    times.push(minutesToTime(startMinutes + index * gapMinutes));
  }
  return times;
}

/**
 * Server `doseTimes` first, local calculation as fallback. Invalid/duplicate
 * entries are dropped and the result is de-duplicated.
 */
export function getDoseTimes(medication) {
  const supplied = Array.isArray(medication?.doseTimes) ? medication.doseTimes : [];
  const normalized = supplied
    .map((time) => normalizeTime(time))
    .filter((time) => time !== null);

  if (normalized.length > 0) {
    return Array.from(new Set(normalized));
  }

  return computeDoseTimes(medication?.frequency, medication?.startTime);
}

/** Stable dose identifier: medication id + scheduled time. */
export function makeDoseKey(medicationId, time) {
  return `${medicationId}|${time}`;
}

/**
 * Flat, chronological list of every scheduled dose for the day.
 * Each entry: { key, medicationId, name, dose, time, minutes }.
 * Duplicate doses (same medication + time) appear once.
 */
export function buildDailySchedule(medications = []) {
  const byKey = new Map();

  for (const medication of medications) {
    for (const time of getDoseTimes(medication)) {
      const minutes = timeToMinutes(time);
      if (minutes === null) continue;

      const key = makeDoseKey(medication.id, time);
      if (byKey.has(key)) continue;

      byKey.set(key, {
        key,
        medicationId: medication.id,
        name: medication.name,
        dose: medication.dose,
        time,
        minutes,
      });
    }
  }

  return Array.from(byKey.values()).sort(
    (a, b) => a.minutes - b.minutes || a.name.localeCompare(b.name)
  );
}

/**
 * The next `limit` doses from `now`, wrapping into tomorrow when today's doses
 * are finished. `dayOffset` is 0 for today, 1 for tomorrow.
 */
export function getUpcomingDoses(schedule = [], now = new Date(), limit = 4) {
  if (schedule.length === 0 || limit <= 0) return [];

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const today = schedule
    .filter((dose) => dose.minutes >= nowMinutes)
    .map((dose) => ({ ...dose, dayOffset: 0 }));
  const tomorrow = schedule.map((dose) => ({ ...dose, dayOffset: 1 }));

  return [...today, ...tomorrow].slice(0, limit);
}

/** Shortest distance between two clock times, in hours (12h max). */
export function circularGapHours(timeA, timeB) {
  const minutesA = timeToMinutes(timeA);
  const minutesB = timeToMinutes(timeB);
  if (minutesA === null || minutesB === null) return null;

  const difference = Math.abs(minutesA - minutesB);
  return Math.min(difference, MINUTES_PER_DAY - difference) / 60;
}

/** Local calendar day as "YYYY-MM-DD" (used for daily taken-dose reset). */
export function getDateKey(date = new Date()) {
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}
