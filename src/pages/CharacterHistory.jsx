import { rows, lockable, fieldLabel, valueText, SOURCE, EMPTY_TEXT, NO_RESTORE } from '../valueHistory.js';
import { clock } from '../scanFeed.js';

// Character › History: alle endringer i karakterens verdier, og lås for det du har lagt inn selv (idé 77).
// Selve siden uten datalasting, så render-testen kan tegne den (test/character-history-render.test.mjs).
export function History({ hist, charId, rec, weapons, now = Date.now(), restore, setLocked }) {
  const groups = rows(hist, charId, now);
  const mine = lockable(rec);
  return (
    <div className="char-history">
      <p className="muted">Every change to this character's values, with where it came from.</p>
      {mine.length > 0 && (
        <section className="widget">
          <div className="w-head">Your values</div>
          {mine.map((m) => (
            <div key={m.field} className="kv-row">
              <span>{fieldLabel(m.field)}: <b>{valueText(m.field, m.value)}</b> {m.locked && <span className="chip strong">Locked</span>}</span>
              <button className="btn small" aria-pressed={m.locked} onClick={() => setLocked(m.field, !m.locked)}>Lock</button>
            </div>
          ))}
        </section>
      )}
      <section className="widget">
        <div className="w-head">History</div>
        {groups.length === 0 ? (
          <div className="empty"><span>{EMPTY_TEXT}</span></div>
        ) : groups.map((g) => (
          <div key={g.label} className="jr-day">
            <div className="jr-day-head"><b>{g.label}</b></div>
            {g.rows.map((r) => (
              <div key={`${r.at}-${r.field}`} className="kv-row">
                <span>
                  <span className="muted">{clock(r.at)}</span> {r.label}: {valueText(r.field, r.from, weapons)} → {valueText(r.field, r.to, weapons)}
                  {r.ignored && <span className="muted"> Scanner read {valueText(r.field, r.to, weapons)}, ignored (locked)</span>}
                </span>
                <span className="act-end">
                  <span className="chip">{SOURCE[r.src]}</span>
                  {r.canRestore ? <button className="btn small" onClick={() => restore(r)}>Restore</button>
                    : !['level', 'cons', 'talents'].includes(r.field) ? <span className="muted" title={NO_RESTORE}>{NO_RESTORE}</span> : null}
                </span>
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}

export default function CharacterHistory({ c, hist, rec, weapons }) {
  return (
    <History hist={hist} charId={c.id} rec={rec} weapons={weapons}
      restore={(r) => window.atlas.restoreValue(c.id, r.at, r.field)}
      setLocked={(field, on) => window.atlas.setManualMeta(c.id, { locked: on ? [...new Set([...(rec?.manual?.locked || []), field])] : (rec?.manual?.locked || []).filter((f) => f !== field) })} />
  );
}
