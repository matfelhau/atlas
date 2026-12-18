import { useMemo, useState } from 'react';
import { diffBuilds, changes, snapDate, formatValue, formatDelta } from '../compare.js';

// Compare-fanen: nå mot et eldre bilde, eller mot en annen karakter. Rader med ▲/▼ og hva som er endret.
export default function Compare({ c, build, snapshots, others, d }) {
  const [mode, setMode] = useState(snapshots.length >= 2 || !others.length ? 'time' : 'chars');
  const [snap, setSnap] = useState(0);
  const [other, setOther] = useState(others[0]?.id || '');
  const left = mode === 'time' ? snapshots[Math.min(snap, snapshots.length - 1)]?.build : others.find((o) => o.id === other)?.build;
  const rows = useMemo(() => diffBuilds(left, build, { element: c.element, weapons: d.weapons, sets: d.sets }), [left, build, c.element, d]);
  if (!build) return <div className="widget empty muted">No build to compare yet.</div>;
  const stats = rows.filter((r) => r.key.startsWith('stat:') || r.key === 'cv');
  const gear = changes(rows).filter((r) => !r.key.startsWith('stat:') && r.key !== 'cv');
  const otherName = others.find((o) => o.id === other)?.name;
  return (
    <div className="cmp">
      <section className="glass">
        <div className="cmp-top">
          <div className="seg">
            {snapshots.length > 0 && <button className="btn" aria-pressed={mode === 'time'} onClick={() => setMode('time')}>Over time</button>}
            {others.length > 0 && <button className="btn" aria-pressed={mode === 'chars'} onClick={() => setMode('chars')}>Two characters</button>}
          </div>
          {mode === 'time' ? (
            <select className="search" aria-label="Snapshot" value={snap} onChange={(e) => setSnap(+e.target.value)}>
              {snapshots.map((s, i) => <option key={s.at} value={i}>{snapDate(s.at)}</option>)}
            </select>
          ) : (
            <select className="search" aria-label="Character" value={other} onChange={(e) => setOther(e.target.value)}>
              {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          )}
        </div>
        <div className="cmp-head label"><span /><span>{mode === 'time' ? 'Then' : otherName}</span><span>{mode === 'time' ? 'Now' : c.name}</span></div>
        {stats.map((r) => (
          <div key={r.key} className="cmp-row">
            <span className="muted">{r.label}</span>
            <b>{formatValue(r.before, r.fmt)}</b>
            <b>{formatValue(r.after, r.fmt)}<Delta r={r} /></b>
          </div>
        ))}
      </section>
      <section className="glass">
        <div className="label">What changed</div>
        {gear.length === 0 && <div className="muted small glass-line">Nothing else differs.</div>}
        {gear.map((r) => (
          <div key={r.key} className="cmp-row">
            <span className="muted">{r.label}</span>
            <span>{formatValue(r.before, r.fmt)}</span>
            <b className={r.dir === 'up' ? 'up' : r.dir === 'down' ? 'down' : ''}>{formatValue(r.after, r.fmt)}<Delta r={r} /></b>
          </div>
        ))}
      </section>
    </div>
  );
}

// ▲ grønn når bedre, ▼ rød når verre. Uten tall (våpen, sett) vises ingenting.
function Delta({ r }) {
  if (r.dir === 'same' && r.delta !== null) return <span className="muted small cmp-d">same</span>;
  if (r.dir !== 'up' && r.dir !== 'down') return null;
  return <span className={`small cmp-d ${r.dir}`}>{r.dir === 'up' ? '▲' : '▼'} {formatDelta(r.delta, r.fmt)}</span>;
}
