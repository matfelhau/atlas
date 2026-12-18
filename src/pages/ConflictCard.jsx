import { fieldLabel, conflictText } from '../valueHistory.js';

// Konflikt mellom en verdi du la inn og det skanneren leste (idé 77). Én .widget per konflikt; ingen primærknapp.
// actions: { use(field), keep(field, scanned), lock(field) }. Brukes på Build- og History-fanen og i Scanner › Review.
export default function ConflictCard({ name, conflict, actions }) {
  const { field, scanned } = conflict;
  return (
    <section className="widget conflict">
      <div className="w-head">{name} · {fieldLabel(field)}</div>
      <p className="muted">{conflictText(conflict)}</p>
      <div className="set-buttons">
        <button className="btn" onClick={() => actions.use(field)}>Use scanner's value</button>
        <button className="btn" onClick={() => actions.keep(field, scanned)}>Keep mine</button>
        <button className="btn ghost" onClick={() => actions.lock(field)}>Lock mine</button>
      </div>
    </section>
  );
}

// Knappene mot main. keep husker den skannede verdien, lock legger feltet i manual.locked.
export function conflictActions(charId, manual) {
  return {
    use: (field) => window.atlas.useScanned(charId, field),
    keep: (field, scanned) => window.atlas.setManualMeta(charId, { keep: { ...(manual?.keep || {}), [field]: scanned } }),
    lock: (field) => window.atlas.setManualMeta(charId, { locked: [...new Set([...(manual?.locked || []), field])] }),
  };
}
