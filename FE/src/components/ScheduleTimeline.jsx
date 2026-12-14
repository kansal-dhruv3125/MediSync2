/**
 * 24-hour schedule, chronologically ordered.
 *
 * Doses are grouped by hour for readability (CE1 grouped by hour as well), but
 * each dose keeps its exact minute in the time column, so an 08:30 dose is not
 * mislabelled as 08:00.
 */
export default function ScheduleTimeline({ schedule, takenKeys, flaggedKeys, onToggle }) {
  if (schedule.length === 0) {
    return (
      <p className="empty-state">
        No doses scheduled yet. Add a medication to build today&apos;s schedule.
      </p>
    );
  }

  const taken = new Set(takenKeys);
  const groups = [];

  for (const dose of schedule) {
    const hour = `${dose.time.slice(0, 2)}:00`;
    const last = groups[groups.length - 1];
    if (last && last.hour === hour) {
      last.doses.push(dose);
    } else {
      groups.push({ hour, doses: [dose] });
    }
  }

  return (
    <ol className="timeline">
      {groups.map((group) => (
        <li className="timeline__row" key={group.hour}>
          <span className="timeline__hour">{group.hour}</span>
          <div className="timeline__doses">
            {group.doses.map((dose) => {
              const isTaken = taken.has(dose.key);
              const isFlagged = flaggedKeys?.has(dose.key);

              return (
                <div
                  className={`timeline__dose${isFlagged ? " timeline__dose--flagged" : ""}`}
                  key={dose.key}
                >
                  <div className="timeline__info">
                    <strong>{dose.name}</strong>
                    <span className="timeline__dose-text">{dose.dose}</span>
                    {isFlagged ? <span className="badge badge--warning">Check gap</span> : null}
                  </div>
                  <span className="timeline__time">{dose.time}</span>
                  <span
                    className={`status-pill ${isTaken ? "status-pill--taken" : "status-pill--pending"}`}
                  >
                    {isTaken ? "Taken" : "Pending"}
                  </span>
                  <button
                    className="button button--ghost button--small"
                    type="button"
                    aria-pressed={isTaken}
                    onClick={() => onToggle(dose.key)}
                  >
                    {isTaken ? "Undo taken" : "Mark taken"}
                  </button>
                </div>
              );
            })}
          </div>
        </li>
      ))}
    </ol>
  );
}
