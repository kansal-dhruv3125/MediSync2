import { useState } from "react";

import { getDoseTimes } from "../lib/schedule";

/**
 * One medication record with three actions:
 * - Details: expand read-only information (view)
 * - Edit: hand the record to the edit form
 * - Delete: inline confirmation before calling the API
 */
export default function MedicationCard({ medication, onEdit, onDelete }) {
  const [showDetails, setShowDetails] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const doseTimes = getDoseTimes(medication);

  async function handleDelete() {
    setDeleting(true);
    try {
      await onDelete(medication);
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  return (
    <li className="med-card">
      <div className="med-card__main">
        <div>
          <h3 className="med-card__name">
            {medication.name} <span className="med-card__dose">{medication.dose}</span>
          </h3>
          <p className="med-card__meta">
            {medication.frequency}×/day · {doseTimes.join(", ")}
            {medication.customGapHours > 0 ? ` · min gap ${medication.customGapHours}h` : ""}
          </p>
        </div>

        <div className="med-card__actions">
          <button
            className="button button--ghost button--small"
            type="button"
            aria-expanded={showDetails}
            onClick={() => setShowDetails((value) => !value)}
          >
            {showDetails ? "Hide details" : "Details"}
          </button>
          <button className="button button--ghost button--small" type="button" onClick={() => onEdit(medication)}>
            Edit
          </button>
          {confirmingDelete ? (
            <>
              <button
                className="button button--danger button--small"
                type="button"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? "Deleting…" : "Confirm delete"}
              </button>
              <button
                className="button button--ghost button--small"
                type="button"
                onClick={() => setConfirmingDelete(false)}
                disabled={deleting}
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              className="button button--ghost button--small"
              type="button"
              onClick={() => setConfirmingDelete(true)}
            >
              Delete
            </button>
          )}
        </div>
      </div>

      {showDetails ? (
        <dl className="detail-list med-card__details">
          <div>
            <dt>Name</dt>
            <dd>{medication.name}</dd>
          </div>
          <div>
            <dt>Dose</dt>
            <dd>{medication.dose}</dd>
          </div>
          <div>
            <dt>Frequency</dt>
            <dd>{medication.frequency}× per day</dd>
          </div>
          <div>
            <dt>First dose</dt>
            <dd>{medication.startTime}</dd>
          </div>
          <div>
            <dt>Daily times</dt>
            <dd>{doseTimes.join(", ")}</dd>
          </div>
          <div>
            <dt>Minimum gap</dt>
            <dd>
              {medication.customGapHours > 0
                ? `${medication.customGapHours} hours from other medicines`
                : "None"}
            </dd>
          </div>
          <div>
            <dt>Notes</dt>
            <dd>{medication.notes ? medication.notes : "—"}</dd>
          </div>
        </dl>
      ) : null}
    </li>
  );
}
