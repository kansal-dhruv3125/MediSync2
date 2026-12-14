import { useRef, useState } from "react";

import { ApiError } from "../lib/api";
import {
  EMPTY_MEDICATION_FORM,
  FREQUENCIES,
  GAP_OPTIONS,
  toMedicationInput,
  validateMedication,
} from "../lib/medicationValidation";

/**
 * Add/edit form. `onSubmit` receives the validated API payload and may throw
 * (e.g. a CE2 400 with `errors[]`), which is shown inline.
 */
export default function MedicationForm({ mode = "create", initialValues, onSubmit, onCancel }) {
  const [form, setForm] = useState(initialValues ?? EMPTY_MEDICATION_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [serverErrors, setServerErrors] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  // Synchronous guard: `submitting` only applies on the next render, so a fast
  // double click (or Enter + click) in the same tick could send two POSTs.
  const inFlight = useRef(false);

  const isEdit = mode === "edit";

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    setFormError("");
    setServerErrors([]);

    const errors = validateMedication(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    try {
      await onSubmit(toMedicationInput(form));
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
        setServerErrors(error.errors);
      } else {
        setFormError("Something went wrong while saving. Please try again.");
      }
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <form className="med-form" onSubmit={handleSubmit} noValidate>
      <div className="med-form__header">
        <h2 className="section-title">{isEdit ? "Edit medication" : "Add a medication"}</h2>
        <p className="section-subtitle">
          {isEdit
            ? "Update the details. Dose times are recalculated by the server."
            : "The schedule is generated automatically from the first dose time and frequency."}
        </p>
      </div>

      {formError ? (
        <div className="alert alert--error" role="alert">
          <p>{formError}</p>
          {serverErrors.length > 0 ? (
            <ul>
              {serverErrors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="med-form__grid">
        <div className="field">
          <label htmlFor="medication-name">Medication name</label>
          <input
            id="medication-name"
            name="name"
            type="text"
            placeholder="e.g. Aspirin"
            maxLength={100}
            value={form.name}
            onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? "medication-name-error" : undefined}
            disabled={submitting}
            required
          />
          {fieldErrors.name ? (
            <p className="field__error" id="medication-name-error">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="medication-dose">Dose</label>
          <input
            id="medication-dose"
            name="dose"
            type="text"
            placeholder="e.g. 500mg"
            maxLength={50}
            value={form.dose}
            onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.dose)}
            aria-describedby={fieldErrors.dose ? "medication-dose-error" : undefined}
            disabled={submitting}
            required
          />
          {fieldErrors.dose ? (
            <p className="field__error" id="medication-dose-error">
              {fieldErrors.dose}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="medication-frequency">Frequency</label>
          <select
            id="medication-frequency"
            name="frequency"
            value={form.frequency}
            onChange={handleChange}
            disabled={submitting}
          >
            {FREQUENCIES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {fieldErrors.frequency ? <p className="field__error">{fieldErrors.frequency}</p> : null}
        </div>

        <div className="field">
          <label htmlFor="medication-start-time">First dose time</label>
          <input
            id="medication-start-time"
            name="startTime"
            type="time"
            value={form.startTime}
            onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.startTime)}
            aria-describedby={fieldErrors.startTime ? "medication-time-error" : undefined}
            disabled={submitting}
            required
          />
          {fieldErrors.startTime ? (
            <p className="field__error" id="medication-time-error">
              {fieldErrors.startTime}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="medication-gap">Minimum gap from other medicines</label>
          <select
            id="medication-gap"
            name="customGapHours"
            value={form.customGapHours}
            onChange={handleChange}
            disabled={submitting}
          >
            {GAP_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {fieldErrors.customGapHours ? (
            <p className="field__error">{fieldErrors.customGapHours}</p>
          ) : null}
        </div>

        <div className="field field--full">
          <label htmlFor="medication-notes">Notes (optional)</label>
          <textarea
            id="medication-notes"
            name="notes"
            rows={2}
            maxLength={500}
            placeholder="e.g. take after food"
            value={form.notes}
            onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.notes)}
            aria-describedby={fieldErrors.notes ? "medication-notes-error" : undefined}
            disabled={submitting}
          />
          {fieldErrors.notes ? (
            <p className="field__error" id="medication-notes-error">
              {fieldErrors.notes}
            </p>
          ) : null}
        </div>
      </div>

      <div className="med-form__actions">
        <button className="button button--primary button--inline" type="submit" disabled={submitting}>
          {submitting ? "Saving…" : isEdit ? "Save changes" : "Add medication"}
        </button>
        <button
          className="button button--ghost"
          type="button"
          onClick={onCancel}
          disabled={submitting}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
