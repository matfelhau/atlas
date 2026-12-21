import { useState } from 'react';
import notices from '../../electron/doubledrops.cjs';
import { bagHint, MAX_COUNT } from '../bag.js';
import { allocate, baseLevels, capKpis, capNotes, queue, waiting } from '../capItem.js';
import { Dash } from '../Missing.jsx';
import { seenText } from '../missing.js';

function CountRow({ bag, demo, onSave }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState(false);
  const save = event => {
    event.preventDefault();
    if (demo) return;
    if (!/^\d+$/.test(draft.trim()) || Number(draft) > MAX_COUNT) return setError(true);
    onSave(Number(draft));
    setDraft(null);
  };
  return <div className="kv-row">
    <b>In bag</b>
    {draft !== null && !demo ? <form onSubmit={save}>
      <input className="search num" inputMode="numeric" aria-label="Count" value={draft} onChange={e => { setDraft(e.target.value); setError(false); }} />
      <button className="btn small">Save</button>
      <button type="button" className="btn ghost small" onClick={() => setDraft(null)}>Cancel</button>
      {error && <div className="muted" role="alert">Type a whole number from 0 to {MAX_COUNT}.</div>}
    </form> : <span>
      {bag ? <>{bag.count} <span className="muted">{seenText(bag.at)}</span></> : <span className="muted">Not recorded</span>}{' '}
      <button className={bag ? 'btn ghost small' : 'btn small'} disabled={demo} onClick={() => { setDraft(bag ? String(bag.count) : ''); setError(false); }}>{bag ? 'Edit' : 'Add count'}</button>
    </span>}
  </div>;
}

export function CapItemView({ config, kpis, waiting, rows, bag, kinds, unit, find, demo, onSave }) {
  const stats = [['In bag', kpis.have], ['Planned', kpis.planned], ['To find', kpis.toFind], ['Waiting talents', waiting.talents]];
  return <section className="widget">
    <div className="w-head">{config.label}<span className="w-note">In plan order</span></div>
    <div className="statbar kpis">
      {stats.map(([label, value]) => <div className="stat" key={label}>
        {value == null ? <div className="big muted"><Dash /></div> : <div className="big">{value}</div>}
        <div className="label">{label}</div>
      </div>)}
    </div>
    {capNotes(kpis, waiting).map(note => <p className="muted" key={note}>{note}</p>)}
    {waiting.read > 0 && <p className="muted">Waiting talents are one level below the {config.short}. Counts {waiting.read} {waiting.read === 1 ? 'character' : 'characters'} with a scanned build.</p>}
    <CountRow bag={bag} demo={demo} onSave={onSave} />
    {demo && <p className="muted">Turn off demo mode to add your own.</p>}
    {!rows.length ? <p className="muted">No planned talent needs a {config.short}. Add a talent step to its last level above.</p> :
      <div className="roster-wrap flat">
        <table className="roster">
          <thead><tr><th>Character</th><th>Talents</th><th>Talent</th><th>Before the {config.short}</th><th>Bag</th></tr></thead>
          <tbody>{rows.map(row => {
            const char = find(row.char);
            const portrait = char?.icon || char?.remote;
            return <tr key={row.id}>
              <td><span className="roster-name">{portrait ? <img className="roster-ico" src={portrait} alt="" /> : <span className="ph" />}{char?.name || row.char}</span></td>
              <td>{row.talents ? row.talents.join(' / ') : <Dash />}</td>
              <td>{kinds[row.slot][1]} {row.from} to {row.to}</td>
              <td>{row.ready ? 'Ready now' : row.before == null ? <Dash /> : `${row.before} ${unit} first`}</td>
              <td>{row.state === 'covered' && <span className="chip up">Covered</span>}
                {row.state === 'short' && <span className="chip strong">Needs {row.short} more</span>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
  </section>;
}

export default function CapItem({ gameId, mod, plan, builds, details, bag, setBag }) {
  const { capItem, kinds, unit, stepCost } = mod.plan;
  const { id } = capItem;
  const hint = bagHint(bag, id);
  const kpis = capKpis(plan, details, id, hint?.count ?? null);
  const rows = allocate(queue(plan, details, id, stepCost), kpis.have).map(row => ({
    ...row, talents: baseLevels(builds, details.characters[row.char]),
  }));
  return <CapItemView config={capItem} kinds={kinds} unit={unit} find={mod.find}
    kpis={kpis} waiting={waiting(mod.characters, builds, details, id)} rows={rows} bag={hint}
    demo={notices.isSamplePlan(plan)} onSave={n => setBag(gameId, id, n)} />;
}
