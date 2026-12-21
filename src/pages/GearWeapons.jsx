import { useEffect, useState } from 'react';
import { buildsByChar } from '../roster.js';
import { collectionSources, gearWords, weaponLabels, rankText, rarityText, weaponRows, sortWeapons, filterWeapons, weaponStats } from '../gear.js';

export default function GearWeapons({ mod, builds, ...props }) {
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    let live = true;
    mod.loadDetails().then(details => live && setLoaded({ mod, details }));
    return () => { live = false; };
  }, [mod]);
  if (loaded?.mod !== mod) return null;
  const { details } = loaded;
  const source = collectionSources(builds, props.weapons);
  const byChar = buildsByChar(mod.characters, source.builds, c => details.characters[c.id]);
  return <Weapons key={props.game.id} {...props} weapons={source.weapons} mod={mod} details={details} builds={byChar} />;
}

const filters = ['all', 'equipped', 'unused', 'five'];
const options = n => Array.from({ length: n }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>);

export function WeaponForm({ row, details, words, save, cancel }) {
  const labels = weaponLabels(words);
  const { minRarity, rankMax, levelMax } = words.weapon;
  const choices = row.id ? [] : Object.entries(details.weapons)
    .filter(([, w]) => w.rarity >= minRarity).sort(([, a], [, b]) => a.name.localeCompare(b.name));
  function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const values = { refinement: Number(fields.get('refinement')), level: Number(fields.get('level')) };
    save(row.id ? { editWeapon: { ...values, id: row.id } } : { addWeapon: { ...values, weapon: Number(fields.get('weapon')) } });
  }
  return <form className="toolbar" onSubmit={submit}>
    {row.id ? <strong>{row.name}</strong> : <label>{labels.weapon} <select className="btn" name="weapon" required>
      {choices.map(([id, w]) => <option key={id} value={id}>{w.name}</option>)}
    </select></label>}
    <label>{labels.rank} <select className="btn" name="refinement" defaultValue={row.refinement ?? 1}>{options(rankMax)}</select></label>
    <label>{labels.level} <select className="btn" name="level" defaultValue={row.level ?? 1}>{options(levelMax)}</select></label>
    <button className="btn small">{labels.save}</button>
    <button className="btn ghost small" type="button" onClick={cancel}>{labels.cancel}</button>
  </form>;
}

export function Weapons({ game, mod, details, weapons, builds, setGear }) {
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState(null);
  const words = gearWords(mod);
  const labels = weaponLabels(words);
  const nameOf = id => {
    const name = mod?.find?.(id)?.name || id;
    return mod?.label?.(name) || name;
  };
  const rows = sortWeapons(weaponRows(weapons, builds, details, nameOf, words));
  const visible = filterWeapons(rows, filter);
  const stats = weaponStats(rows);
  const counts = ['known', 'equipped', 'unused', 'unusedFive'];
  function save(change) {
    setGear(game.id, change);
    if (change.addWeapon) setFilter('all');
    setForm(null);
  }

  return <>
    <div className="statbar kpis">
      {counts.map(key => <div className="stat" key={key}>
        <div className="big">{stats[key]}</div><div className="label">{labels[key]}</div>
      </div>)}
    </div>
    <div className="widget gear-weapons">
      <div className="w-head">{labels.title}
        <span className="w-note">{labels.sorted}</span>
        <button className="btn ghost small" onClick={() => setForm({})}>{labels.add}</button>
      </div>
      {form && <WeaponForm key={form.id || 'new'} row={form} details={details} words={words} save={save} cancel={() => setForm(null)} />}
      <div className="toolbar"><div className="seg">
        {filters.map(key => <button key={key} className={filter === key ? 'on' : ''} aria-pressed={filter === key} onClick={() => setFilter(key)}>{labels[key]}</button>)}
      </div></div>
      {!rows.length ? <div className="empty">{labels.empty}
        <span className="muted">{labels.hint}</span>
      </div> : !visible.length ? <div className="empty">{labels.noMatch}</div> :
        <div className="roster-wrap"><table className="roster">
          <thead><tr><th>{labels.weapon}</th><th>{labels.rarity}</th><th className="num">{labels.rank}</th><th className="num">{labels.lv}</th><th>{labels.usedBy}</th><th aria-label={labels.actions} /></tr></thead>
          <tbody>{visible.map(r => <tr key={r.key}>
            <td><span className="roster-name">{r.icon && words.iconOf && <img className="roster-ico" src={words.iconOf(r.icon)} alt="" loading="lazy" />}{r.name}</span></td>
            <td>{rarityText(words, r.rarity)}</td>
            <td className="num">{rankText(words, r.refinement)}</td>
            <td className="num">{r.level ?? labels.unknown}</td>
            <td>{r.char ? <a href={`#/game/${game.id}/characters/${r.char}`} title={mod?.find?.(r.char)?.name}>{r.charName}</a>
              : <span className={r.rarity === 5 ? 'chip strong' : 'chip'}>{labels.unused}</span>}</td>
            <td>{r.stored && <>
              <button className="btn small" onClick={() => setForm(r)}>{labels.edit}</button>{' '}
              <button className="btn small" onClick={() => save({ removeWeapon: r.id })}>{labels.remove}</button>
            </>}</td>
          </tr>)}</tbody>
        </table></div>}
      {!!rows.length && <p className="muted">{labels.note}</p>}
    </div>
  </>;
}
