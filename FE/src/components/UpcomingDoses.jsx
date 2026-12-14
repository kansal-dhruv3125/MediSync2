/**
 * The next few doses from "now", rolling into tomorrow when today's schedule is
 * finished. `dayOffset` comes from getUpcomingDoses().
 */
export default function UpcomingDoses({ doses, takenKeys, onToggle }) {
  if (!doses || doses.length === 0) {
    return <p className="empty-state">Nothing scheduled yet.</p>;
  }

  const taken = new Set(takenKeys);

  return (
    <ul className="upcoming-list">
      {doses.map((dose) => {
        const isTaken = dose.dayOffset === 0 && taken.has(dose.key);
        return (
          <li className="upcoming-item" key={`${dose.dayOffset}-${dose.key}`}>
            <div className="upcoming-item__when">
              <span className="upcoming-item__time">{dose.time}</span>
              <span className="upcoming-item__day">
                {dose.dayOffset === 0 ? "Today" : "Tomorrow"}
              </span>
            </div>
            <div className="upcoming-item__what">
              <strong>{dose.name}</strong>
              <span>{dose.dose}</span>
            </div>
            <button
              className="button button--ghost button--small"
              type="button"
              aria-pressed={isTaken}
              onClick={() => onToggle(dose.key)}
            >
              {isTaken ? "Undo" : "Mark taken"}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
