/**
 * Browser-local "taken dose" tracking.
 *
 * Storage design:
 *   key   : "medisync_taken_doses_v1:<user.id>"   (stable server user id)
 *   value : { "date": "YYYY-MM-DD", "doses": ["<medicationId>|<HH:MM>", ...] }
 *
 * - Keyed by the user's stable database id, never by an object (CE1 accidentally
 *   stringified the user object into "[object Object]", which shared one bucket
 *   between all accounts on a browser).
 * - Each dose id is the medication id plus the scheduled time, so renaming or
 *   re-dosing a medication does not carry a stale "taken" flag over by accident.
 * - The record is scoped to one calendar day; a new day starts empty.
 * - Records are pruned against the current schedule, so doses of deleted
 *   medications (or times that changed) do not linger.
 *
 * This state is browser-local only: it is not sent to the API and does not sync
 * across devices or browsers.
 */

export const TAKEN_STORAGE_PREFIX = "medisync_taken_doses_v1";

/** localStorage key for a user; null when no usable id is available. */
export function takenStorageKey(userId) {
  const id = String(userId ?? "").trim();
  return id ? `${TAKEN_STORAGE_PREFIX}:${id}` : null;
}

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Reads today's taken ids for a user; any malformed/outdated record is ignored. */
export function readTakenDoses(userId, dateKey, storage = defaultStorage()) {
  const key = takenStorageKey(userId);
  if (!key || !storage) return [];

  try {
    const raw = storage.getItem(key);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!parsed || parsed.date !== dateKey || !Array.isArray(parsed.doses)) {
      return [];
    }

    return parsed.doses.filter((dose) => typeof dose === "string");
  } catch {
    return [];
  }
}

/** Persists today's taken ids for a user. */
export function writeTakenDoses(userId, dateKey, doses, storage = defaultStorage()) {
  const key = takenStorageKey(userId);
  if (!key || !storage) return;

  try {
    storage.setItem(key, JSON.stringify({ date: dateKey, doses }));
  } catch {
    // Storage can be unavailable (private mode/quota). The UI still works for
    // the current session; only persistence is lost.
  }
}

/** Keeps only ids that still exist in the current schedule. */
export function pruneTakenDoses(doses, schedule = []) {
  const validKeys = new Set(schedule.map((dose) => dose.key));
  return doses.filter((dose) => validKeys.has(dose));
}

/** Adds or removes one dose id, returning a new array. */
export function toggleTakenDose(doses, doseKey) {
  return doses.includes(doseKey)
    ? doses.filter((dose) => dose !== doseKey)
    : [...doses, doseKey];
}
