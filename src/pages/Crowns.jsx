import { Fragment, useState } from 'react';
import notices from '../../electron/doubledrops.cjs';
import { bagHint, MAX_COUNT } from '../bag.js';
import { allocate, baseLevels, capKpis, capNotes, queue, waiting } from '../capItem.js';
import { Dash } from '../Missing.jsx';
import { seenText } from '../missing.js';
import { valid } from '../upgrades.js';

function CountRow({ bag, demo, onSave }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const save = async event => {
    event.preventDefault();
    if (demo || saving) return;
    if (!/^\d+$/.test(draft.trim()) || Number(draft) > MAX_COUNT) return setError(`Type a whole number from 0 to ${MAX_COUNT}.`);
    setSaving(true);
    let saved = false;
    try { saved = await onSave(Number(draft)); } catch { /* keep the draft for retry */ }
    setSaving(false);
    if (saved) setDraft(null);
    else setError('Could not save the count. Try again.');
  };
  return <div className="kv-row">
    <b>In bag</b>
    {draft !== null && !demo ? <form onSubmit={save}>
      <input className="search num" inputMode="numeric" aria-label="Count" disabled={saving} value={draft} onChange={e => { setDraft(e.target.value); setError(false); }} />
      <button className="btn small" disabled={saving}>Save</button>
      <button type="button" className="btn ghost small" disabled={saving} onClick={() => setDraft(null)}>Cancel</button>
      {error && <div className="muted" role="alert">{error}</div>}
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
    <CountRow key={demo ? 'sample' : 'personal'} bag={bag} demo={demo} onSave={onSave} />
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
              <td>{row.talents ? row.talents.map((level, i) => <Fragment key={i}>{i > 0 && ' / '}{level ?? <Dash />}</Fragment>) : <Dash />}</td>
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

export default function CapItem({ gameId, mod, plan, builds, details, bag, bagDemo, setBag }) {
  const { capItem, kinds, unit, stepCost } = mod.plan;
  const { id } = capItem;
  const items = plan.filter(item => typeof item?.id === 'string' && valid(item));
  const sample = notices.isSamplePlan(items);
  // A first personal edit can leave sample steps in the renderer until the next snapshot.
  const steps = sample ? items : items.filter(item => !item.id.startsWith('demo-'));
  const matchingBuilds = !!builds?.demo === sample ? builds : null;
  const hint = !!bagDemo === sample ? bagHint(bag, id) : null;
  const kpis = capKpis(steps, details, id, hint?.count ?? null);
  const rows = allocate(queue(steps, details, id, stepCost), kpis.have).map(row => ({
    ...row, talents: baseLevels(matchingBuilds, details.characters[row.char]),
  }));
  return <CapItemView config={capItem} kinds={kinds} unit={unit} find={mod.find}
    kpis={kpis} waiting={waiting(mod.characters, matchingBuilds, details, id)} rows={rows} bag={hint}
    demo={sample || !!bagDemo} onSave={n => setBag(gameId, id, n)} />;
}
