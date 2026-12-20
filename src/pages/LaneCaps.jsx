import { capText } from '../weeklyCaps.js';
import { resetLabel } from '../checklist.js';

// Weekly caps under a game's lane in Reset lanes (spec 141). Data-free: rows come from capRows() in src/weeklyCaps.js.
// Shows how far each weekly limit is and the fixed reset time, never a countdown, and has no buttons.
export function LaneCaps({ rows }) {
  if (!Array.isArray(rows) || !rows.length) return null;
  return (
    <div className="lanes-caps">
      <div className="label">Weekly caps</div>
      {rows.map((r) => {
        const text = capText(r);
        return (
          <div key={r.id} className="kv-row">
            <span>{r.name}</span>
            {r.pct !== null && r.state !== 'unknown' && (
              <div className="meter" role="progressbar" aria-label={`${r.name}, ${text}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.pct}><i style={{ width: `${r.pct}%` }} /></div>
            )}
            {text && <span>{text}</span>}
            {r.state === 'done' ? <span className="chip up">Done</span> : (
              <>
                {r.state === 'unknown' && <span className="chip">Not read</span>}
                {r.resetAt !== null && <span className="muted small">Resets {resetLabel(r.resetAt)}</span>}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
export default LaneCaps;
