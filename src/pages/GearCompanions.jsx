import { useEffect, useState } from 'react';
import { companionChoices, companionRows, companionStats, gearWords, rarityText } from '../gear.js';

export default function GearCompanions({ mod, ...props }) {
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    let live = true;
    mod.loadDetails().then(details => live && setLoaded({ mod, details }));
    return () => { live = false; };
  }, [mod]);
  if (loaded?.mod !== mod) return null;
  return <Companions key={props.game.id} {...props} mod={mod} details={loaded.details} />;
}

function CompanionForm({ row, choices, terms, save, cancel }) {
  function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const level = fields.get('level') ? Number(fields.get('level')) : null;
    if (row) save({ editCompanion: { id: row.id, level, squad: row.squad } });
    else save({ addCompanion: { companion: Number(fields.get('companion')), level, squad: false } });
  }
  return <form className="toolbar" onSubmit={submit}>
    {row ? <strong>{row.name}</strong> : <label>{terms.one} <select className="btn" name="companion" required>
      {choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select></label>}
    <label>Level <select className="btn" name="level" defaultValue={row ? row.level ?? '' : 1}>
      <option value="">Unknown</option>
      {Array.from({ length: terms.levelMax }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
    </select></label>
    <button className="btn small">Save</button>
    <button className="btn ghost small" type="button" onClick={cancel}>Cancel</button>
  </form>;
}

export function Companions({ game, mod, details, companions = [], setGear }) {
  const [form, setForm] = useState(null);
  const words = gearWords(mod);
  const terms = words.companion;
  const rows = companionRows(companions, details, words);
  const stats = companionStats(rows);
  const choices = companionChoices(details, companions);
  const editing = rows.find(r => r.id === form?.id);
  function save(change) {
    setGear(game.id, change);
    setForm(null);
  }

  return <>
    <div className="statbar kpis">
      <div className="stat"><div className="big">{stats.known}</div><div className="label">{terms.many} known</div></div>
      <div className="stat"><div className="big">{stats.squad}</div><div className="label">In {terms.group}</div></div>
    </div>
    <div className="widget gear-weapons">
      <div className="w-head">{terms.title}
        <span className="w-note">In {terms.group} first</span>
        <button className="btn ghost small" disabled={!choices.length} onClick={() => setForm({})}>Add {terms.one}</button>
      </div>
      {!choices.length && <p className="muted">{Object.keys(details.companions || {}).length
        ? `All available ${terms.many} have been added.`
        : `No ${terms.many} available to add.`}</p>}
      {form && (editing || (!form.id && choices.length > 0)) &&
        <CompanionForm key={form.id || 'new'} row={editing} choices={choices} terms={terms} save={save} cancel={() => setForm(null)} />}
      {!rows.length ? <div className="empty">No {terms.many} known yet
        <span className="muted">Add one by hand.</span>
      </div> :
        <div className="roster-wrap"><table className="roster">
          <thead><tr><th>{terms.one}</th><th>Rarity</th><th className="num">Lv.</th><th>In {terms.group}</th><th aria-label="Actions" /></tr></thead>
          <tbody>{rows.map(r => <tr key={r.key}>
            <td><span className="roster-name">{r.name}</span></td>
            <td>{rarityText(words, r.rarity)}</td>
            <td className="num">{r.level ?? 'Unknown'}</td>
            <td><button className={r.squad ? 'toggle on' : 'toggle'} role="switch" aria-checked={r.squad}
              aria-label={`${r.name} in ${terms.group}`}
              onClick={() => setGear(game.id, { editCompanion: { id: r.id, level: r.level, squad: !r.squad } })}><i /></button></td>
            <td>
              <button className="btn small" onClick={() => setForm({ id: r.id })}>Edit</button>{' '}
              <button className="btn small" onClick={() => save({ removeCompanion: r.id })}>Remove</button>
            </td>
          </tr>)}</tbody>
        </table></div>}
    </div>
  </>;
}
