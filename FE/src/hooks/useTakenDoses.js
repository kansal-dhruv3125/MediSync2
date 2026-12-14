import { useCallback, useEffect, useState } from "react";

import {
  pruneTakenDoses,
  readTakenDoses,
  toggleTakenDose,
  writeTakenDoses,
} from "../lib/takenDoses";

/**
 * React binding for the browser-local taken-dose store.
 *
 * `ready` must be false while the medication list is still loading: pruning
 * against an empty schedule would erase today's marks before the data arrives.
 * Once the list is loaded (or confirmed empty), stale ids are pruned and written
 * back so storage cannot grow.
 */
export function useTakenDoses(userId, dateKey, schedule, ready = true) {
  const [takenKeys, setTakenKeys] = useState([]);

  useEffect(() => {
    const stored = readTakenDoses(userId, dateKey);

    if (!ready) {
      setTakenKeys(stored);
      return;
    }

    const pruned = pruneTakenDoses(stored, schedule);
    setTakenKeys(pruned);
    if (userId) writeTakenDoses(userId, dateKey, pruned);
  }, [userId, dateKey, schedule, ready]);

  const toggle = useCallback(
    (doseKey) => {
      setTakenKeys((current) => {
        const next = toggleTakenDose(current, doseKey);
        writeTakenDoses(userId, dateKey, next);
        return next;
      });
    },
    [userId, dateKey]
  );

  return { takenKeys, toggle };
}
