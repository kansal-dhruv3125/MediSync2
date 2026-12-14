import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import InteractionWarnings from "../components/InteractionWarnings";
import MedicationCard from "../components/MedicationCard";
import MedicationForm from "../components/MedicationForm";
import ScheduleTimeline from "../components/ScheduleTimeline";
import UpcomingDoses from "../components/UpcomingDoses";
import { useAuth } from "../context/AuthContext";
import { useMedications } from "../hooks/useMedications";
import { useNow } from "../hooks/useNow";
import { useTakenDoses } from "../hooks/useTakenDoses";
import { findInteractionWarnings } from "../lib/interactions";
import { medicationToForm } from "../lib/medicationValidation";
import {
  buildDailySchedule,
  getDateKey,
  getUpcomingDoses,
  makeDoseKey,
} from "../lib/schedule";

export default function DashboardPage() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const now = useNow();
  const dateKey = getDateKey(now);

  const { medications, loading, error, refresh, create, update, remove } = useMedications(
    token,
    { onUnauthorized: logout }
  );

  const [formState, setFormState] = useState({ open: false, editing: null });
  const [feedback, setFeedback] = useState(null);

  const schedule = useMemo(() => buildDailySchedule(medications), [medications]);
  const warnings = useMemo(() => findInteractionWarnings(medications), [medications]);
  const upcoming = useMemo(
    () => getUpcomingDoses(schedule, now, 4),
    // Recompute when the minute or the schedule changes.
    [schedule, now.getHours(), now.getMinutes()]
  );

  // Wait for the medication list before pruning taken-dose state, otherwise a
  // refresh would briefly prune against an empty schedule and lose today's marks.
  const { takenKeys, toggle } = useTakenDoses(
    user?.id,
    dateKey,
    schedule,
    !loading && !error
  );

  const flaggedKeys = useMemo(() => {
    const keys = new Set();
    for (const warning of warnings) {
      keys.add(makeDoseKey(warning.medicationAId, warning.timeA));
      keys.add(makeDoseKey(warning.medicationBId, warning.timeB));
    }
    return keys;
  }, [warnings]);

  const nextDose = upcoming[0];
  const nextDoseLabel = nextDose
    ? `${nextDose.time} ${nextDose.dayOffset === 0 ? "today" : "tomorrow"}`
    : "—";

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  function openAddForm() {
    setFeedback(null);
    setFormState({ open: true, editing: null });
  }

  function openEditForm(medication) {
    setFeedback(null);
    setFormState({ open: true, editing: medication });
  }

  function closeForm() {
    setFormState({ open: false, editing: null });
  }

  async function handleFormSubmit(input) {
    if (formState.editing) {
      await update(formState.editing.id, input);
      setFeedback({ type: "success", message: `${input.name} updated.` });
    } else {
      await create(input);
      setFeedback({ type: "success", message: `${input.name} added.` });
    }
    closeForm();
  }

  async function handleDelete(medication) {
    try {
      await remove(medication.id);
      if (formState.editing?.id === medication.id) closeForm();
      setFeedback({ type: "success", message: `${medication.name} deleted.` });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err?.message || `Could not delete ${medication.name}.`,
      });
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header__brand">
          <span className="app-header__mark">+</span>
          <span>MediSync2</span>
        </div>

        <div className="app-header__account">
          <span className="app-header__user" id="current-user-label">
            Signed in as <strong>{user?.username}</strong>
          </span>
          <button className="button button--ghost" type="button" onClick={handleLogout} id="logout-btn">
            Log out
          </button>
        </div>
      </header>

      <main className="dashboard">
        <section className="dashboard__intro">
          <p className="dashboard__eyebrow">
            {now.toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </p>
          <h1 className="dashboard__title">Hello, {user?.username}</h1>
          <p className="dashboard__subtitle">
            Here is today&apos;s medication schedule and any spacing warnings worth checking.
          </p>
        </section>

        {feedback ? (
          <div
            className={`alert ${feedback.type === "error" ? "alert--error" : "alert--success"}`}
            role={feedback.type === "error" ? "alert" : "status"}
          >
            <p>{feedback.message}</p>
            <button
              className="alert__dismiss"
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        ) : null}

        {error ? (
          <div className="alert alert--error" role="alert">
            <p>{error}</p>
            <button className="button button--ghost button--small" type="button" onClick={refresh}>
              Try again
            </button>
          </div>
        ) : null}

        <section className="stats" aria-label="Medication summary">
          <article className="stat-card">
            <p className="stat-card__label">Medications</p>
            <p className="stat-card__value">{medications.length}</p>
            <p className="stat-card__hint">in your list</p>
          </article>
          <article className="stat-card">
            <p className="stat-card__label">Doses today</p>
            <p className="stat-card__value">{schedule.length}</p>
            <p className="stat-card__hint">scheduled doses</p>
          </article>
          <article className="stat-card">
            <p className="stat-card__label">Taken today</p>
            <p className="stat-card__value">{takenKeys.length}</p>
            <p className="stat-card__hint">marked as taken</p>
          </article>
          <article className="stat-card">
            <p className="stat-card__label">Next dose</p>
            <p className="stat-card__value stat-card__value--small">{nextDoseLabel}</p>
            <p className="stat-card__hint">
              {nextDose ? `${nextDose.name} · ${nextDose.dose}` : "nothing scheduled"}
            </p>
          </article>
        </section>

        <div className="dashboard__columns">
          <div className="dashboard__column">
            <section className="card">
              <div className="section-header">
                <div>
                  <h2 className="section-title">Today&apos;s schedule</h2>
                  <p className="section-subtitle">
                    Doses in chronological order. Mark each dose as you take it.
                  </p>
                </div>
                {loading ? <span className="muted-small">Loading…</span> : null}
              </div>

              <ScheduleTimeline
                schedule={schedule}
                takenKeys={takenKeys}
                flaggedKeys={flaggedKeys}
                onToggle={toggle}
              />
            </section>

            <section className="card">
              <div className="section-header">
                <div>
                  <h2 className="section-title">Upcoming doses</h2>
                  <p className="section-subtitle">The next doses from now, into tomorrow.</p>
                </div>
              </div>
              <UpcomingDoses doses={upcoming} takenKeys={takenKeys} onToggle={toggle} />
            </section>

            <section className="card">
              <div className="section-header">
                <div>
                  <h2 className="section-title">Interaction warnings</h2>
                  <p className="section-subtitle">
                    Based on the built-in rules for your current medications.
                  </p>
                </div>
                <span className={`badge${warnings.length > 0 ? " badge--warning" : ""}`}>
                  {warnings.length}
                </span>
              </div>
              <InteractionWarnings warnings={warnings} />
            </section>
          </div>

          <div className="dashboard__column">
            {formState.open ? (
              <section className="card">
                <MedicationForm
                  mode={formState.editing ? "edit" : "create"}
                  initialValues={
                    formState.editing ? medicationToForm(formState.editing) : undefined
                  }
                  onSubmit={handleFormSubmit}
                  onCancel={closeForm}
                />
              </section>
            ) : null}

            <section className="card">
              <div className="section-header">
                <div>
                  <h2 className="section-title">Your medications</h2>
                  <p className="section-subtitle">Add, view, edit or delete a medication.</p>
                </div>
                {!formState.open ? (
                  <button className="button button--primary button--small" type="button" onClick={openAddForm}>
                    Add medication
                  </button>
                ) : null}
              </div>

              {loading && medications.length === 0 ? (
                <p className="empty-state">Loading your medications…</p>
              ) : medications.length === 0 ? (
                <p className="empty-state">
                  No medications yet. Use <strong>Add medication</strong> to create your first one.
                </p>
              ) : (
                <ul className="med-list">
                  {medications.map((medication) => (
                    <MedicationCard
                      key={medication.id}
                      medication={medication}
                      onEdit={openEditForm}
                      onDelete={handleDelete}
                    />
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>

        <p className="dashboard__disclaimer">
          MediSync2 is an educational project. Schedules and interaction warnings are not
          clinically validated and do not replace professional medical advice. Taken-dose state is
          stored in this browser only and is not synced across devices.
        </p>
      </main>
    </div>
  );
}
