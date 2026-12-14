import { useCallback, useEffect, useState } from "react";

import { ApiError, medicationsApi } from "../lib/api";

/**
 * Loads and mutates the signed-in user's medications.
 *
 * - The list always comes from GET /api/medications (server is the source of
 *   truth, including computed `doseTimes`). CRUD calls are followed by a
 *   refetch so the UI never drifts from the database.
 * - A 401 means the session is no longer valid: `onUnauthorized` is invoked so
 *   the auth layer can clear the session and redirect.
 */
export function useMedications(token, { onUnauthorized } = {}) {
  const [medications, setMedications] = useState([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState("");

  const handleError = useCallback(
    (err) => {
      if (err instanceof ApiError && err.isUnauthorized) {
        onUnauthorized?.();
        return;
      }
      setError(err?.message || "Could not load your medications. Please try again.");
    },
    [onUnauthorized]
  );

  const load = useCallback(
    async (signal) => {
      if (!token) {
        setMedications([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const payload = await medicationsApi.getMedications(token, signal);
        if (signal?.aborted) return;
        setMedications(payload?.data?.medications ?? []);
      } catch (err) {
        if (signal?.aborted || err?.name === "AbortError") return;
        handleError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [token, handleError]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  /**
   * Runs a mutation, refetches the list, and re-throws so the calling UI can
   * show the message next to the form/record it belongs to. Only a 401 is
   * handled globally (the session is no longer usable).
   */
  const mutate = useCallback(
    async (operation) => {
      try {
        const result = await operation();
        await load();
        return result;
      } catch (err) {
        if (err instanceof ApiError && err.isUnauthorized) {
          onUnauthorized?.();
        }
        throw err;
      }
    },
    [load, onUnauthorized]
  );

  return {
    medications,
    loading,
    error,
    refresh: useCallback(() => load(), [load]),
    create: useCallback(
      (input) => mutate(() => medicationsApi.addMedication(input, token)),
      [mutate, token]
    ),
    update: useCallback(
      (id, input) => mutate(() => medicationsApi.updateMedication(id, input, token)),
      [mutate, token]
    ),
    remove: useCallback(
      (id) => mutate(() => medicationsApi.deleteMedication(id, token)),
      [mutate, token]
    ),
  };
}
