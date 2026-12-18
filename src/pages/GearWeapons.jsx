import { useEffect, useState } from 'react';
import { enkaIcon } from '../character.js';
import { buildsByChar } from '../roster.js';
import { collectionSources, weaponRows, sortWeapons, filterWeapons, weaponStats } from '../gear.js';

export default function GearWeapons({ mod, builds, ...props }) {
  const [details, setDetails] = useState(null);
  useEffect(() => {
    let live = true;
    mod.loadDetails().then(d => live && setDetails(d));
    return () => { live = false; };
  }, [mod]);
  if (!details) return null;
  const source = collectionSources(builds, props.weapons);
  const byChar = buildsByChar(mod.characters, source.builds, c => details.characters[c.id]);
  return <Weapons {...props} weapons={source.weapons} mod={mod} details={details} builds={byChar} />;
}

const filters = [['all', 'All'], ['equipped', 'Equipped'], ['unused', 'Unused'], ['five', '5-star']];
const options = n => Array.from({ length: n }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>);

function WeaponForm({ row, details, save, cancel }) {
  const choices = row.id ? [] : Object.entries(details.weapons)
    .filter(([, w]) => w.rarity >= 3).sort(([, a], [, b]) => a.name.localeCompare(b.name));
  function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const values = { refinement: Number(fields.get('refinement')), level: Number(fields.get('level')) };
    save(row.id ? { editWeapon: { ...values, id: row.id } } : { addWeapon: { ...values, weapon: Number(fields.get('weapon')) } });
  }
  return <form className="toolbar" onSubmit={submit}>
    {row.id ? <strong>{row.name}</strong> : <label>Weapon <select className="btn" name="weapon" required>
      {choices.map(([id, w]) => <option key={id} value={id}>{w.name}</option>)}
    </select></label>}
    <label>Refinement <select className="btn" name="refinement" defaultValue={row.refinement ?? 1}>{options(5)}</select></label>
    <label>Level <select className="btn" name="level" defaultValue={row.level ?? 1}>{options(90)}</select></label>
    <button className="btn small">Save</button>
    <button className="btn ghost small" type="button" onClick={cancel}>Cancel</button>
  </form>;
}

export function Weapons({ game, mod, details, weapons, builds, setGear }) {
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState(null);
  const nameOf = id => mod?.label?.(mod.find?.(id)?.name || id) || id;
  const rows = sortWeapons(weaponRows(weapons, builds, details, nameOf));
  const visible = filterWeapons(rows, filter);
  const stats = weaponStats(rows);
  const counts = [['Weapons known', stats.known], ['Equipped', stats.equipped], ['Unused', stats.unused], ['Unused 5-star', stats.unusedFive]];
  function save(change) {
    setGear(game.id, change);
    if (change.addWeapon) setFilter('all');
    setForm(null);
  }

  return <>
    <div className="statbar kpis">
      {counts.map(([label, count]) => <div className="stat" key={label}>
        <div className="big">{count}</div><div className="label">{label}</div>
      </div>)}
    </div>
    <div className="widget gear-weapons">
      <div className="w-head">Weapon collection
        <span className="w-note">Sorted by rarity</span>
        <button className="btn ghost small" onClick={() => setForm({})}>Add weapon</button>
      </div>
      {form && <WeaponForm key={form.id || 'new'} row={form} details={details} save={save} cancel={() => setForm(null)} />}
      <div className="toolbar"><div className="seg">
        {filters.map(([key, text]) => <button key={key} className={filter === key ? 'on' : ''} aria-pressed={filter === key} onClick={() => setFilter(key)}>{text}</button>)}
      </div></div>
      {!rows.length ? <div className="empty">No weapons known yet
        <span className="muted">Open a character's weapon in the game with the scanner on, or add one by hand.</span>
      </div> : !visible.length ? <div className="empty">No weapons match.</div> :
        <div className="roster-wrap"><table className="roster">
          <thead><tr><th>Weapon</th><th>Rarity</th><th className="num">Refinement</th><th className="num">Lv.</th><th>Used by</th><th aria-label="Actions" /></tr></thead>
          <tbody>{visible.map(r => <tr key={r.key}>
            <td><span className="roster-name">{r.icon && <img className="roster-ico" src={enkaIcon(r.icon)} alt="" loading="lazy" />}{r.name}</span></td>
            <td>{r.rarity ? r.rarity + '-star' : 'Unknown'}</td>
            <td className="num">{r.refinement ? 'R' + r.refinement : 'Unknown'}</td>
            <td className="num">{r.level ?? 'Unknown'}</td>
            <td>{r.char ? <a href={`#/game/${game.id}/characters/${r.char}`} title={mod?.find?.(r.char)?.name}>{r.charName}</a>
              : <span className={r.rarity === 5 ? 'chip strong' : 'chip'}>Unused</span>}</td>
            <td>{r.stored && <>
              <button className="btn small" onClick={() => setForm(r)}>Edit</button>{' '}
              <button className="btn small" onClick={() => save({ removeWeapon: r.id })}>Remove</button>
            </>}</td>
          </tr>)}</tbody>
        </table></div>}
      {!!rows.length && <p className="muted">Equipped weapons come from your character builds. Correct those on the character page.</p>}
    </div>
  </>;
}
