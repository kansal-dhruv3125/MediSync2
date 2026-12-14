/**
 * Interaction warnings produced by src/lib/interactions.js from the CE1 rule
 * set. Each entry shows the rule's own note verbatim — no advice is generated
 * or reworded by the app.
 */
export default function InteractionWarnings({ warnings }) {
  return (
    <div className="warnings">
      {warnings.length === 0 ? (
        <p className="empty-state empty-state--calm">
          No interaction warnings for your current medications.
        </p>
      ) : (
        <ul className="warning-list">
          {warnings.map((warning) => (
            <li className="warning-item" key={warning.id}>
              <p className="warning-item__title">
                {warning.medicationAName} ({warning.timeA}) and {warning.medicationBName} (
                {warning.timeB})
                {Number.isFinite(warning.gap) ? (
                  <span className="warning-item__gap">
                    {" "}
                    — only {warning.gap.toFixed(1)}h apart, needs at least {warning.minGapHours}h
                  </span>
                ) : null}
              </p>
              <p className="warning-item__note">{warning.note}</p>
            </li>
          ))}
        </ul>
      )}

      <p className="warnings__note">
        These warnings come from a small built-in rule set for this educational project. They
        are not clinically validated and do not replace advice from a pharmacist or doctor.
      </p>
    </div>
  );
}
