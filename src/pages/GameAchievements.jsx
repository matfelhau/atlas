import { useState } from 'react';
import { categoryRows, kpis, mapRows } from '../gameProgress.js';
import { StatValue, MissingRow } from '../Missing.jsx';
import { valueState } from '../missing.js';
import { uiDate } from '../labels.js';

const date = at => uiDate(at, { day: 'numeric', month: 'short' });


function Stat({ value, label, chip }) {
  return (
    <div className="stat">
      <StatValue state={valueState({ value })} />
      <div className="label">{label}</div>
      {chip && <span className="chip">{chip}</span>}
    </div>
  );
}

function Editor({ row, region, save, close, demo }) {
  const [error, setError] = useState('');
  const submit = async e => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = region ? { map: { region: region.id, pct: Number(form.get('pct')) } }
      : { ach: { name: row?.name ?? form.get('name'), done: Number(form.get('done')), total: Number(form.get('total')) } };
    if (value.ach?.done > value.ach?.total) return setError('Done cannot exceed total.');
    if (await save(value)) close();
    else setError('Could not save. Check the name and numbers.');
  };
  const number = (name, label, value, max) => (
    <input className="search num" type="number" inputMode="numeric" name={name} min="0" max={max} required
      placeholder={label} aria-label={label} defaultValue={demo ? '' : value ?? ''} />
  );
  return (
    <form onSubmit={submit}>
      <div className="toolbar">
        {region ? number('pct', 'Percent', region.pct, 100) : <>
          {!row && <input className="search" name="name" required maxLength={60} placeholder="Category name" aria-label="Category name" />}
          {number('done', 'Done', row?.done, 9999)}
          {number('total', 'Total', row?.total, 9999)}
        </>}
        <button className="btn small" type="submit">Save</button>
        <button className="btn ghost small" type="button" onClick={close}>Cancel</button>
      </div>
      {error && <div role="alert" className="muted">{error}</div>}
    </form>
  );
}

export function GameAchievementsView({ progress, config, regions, rate, save, demo }) {
  const rows = categoryRows(progress);
  const map = mapRows(progress, regions);
  const { done, total, categories, minPrimos, newSince, lastAt } = kpis(progress, config);
  const [edit, setEdit] = useState(null);
  const empty = !categories && map.every(r => r.pct === null);
  const close = () => setEdit(null);
  const add = <button className="btn small" onClick={() => setEdit('add')}>Add category</button>;
  const editor = edit === 'add' && <Editor save={save} close={close} />;
  const controls = (key, remove) => (
    <div className="set-buttons">
      <button className="btn ghost small" onClick={() => setEdit(key)}>Edit</button>
      {remove && <button className="btn ghost small" onClick={async () => { if (await save(remove)) close(); }}>Remove</button>}
    </div>
  );
  return (
    <section>
      <p className="muted">Achievement counts and map progress read from the game screen. Atlas stores only the numbers.</p>
      <div className="statbar kpis">
        <Stat value={categories ? done + ' of ' + total : null} label="Achievements"
          chip={categories ? 'In ' + categories + (categories === 1 ? ' category read' : ' categories read') : null} />
        <Stat value={newSince?.n} label="New since last read"
          chip={newSince && 'Since ' + date(newSince.day + 'T12:00:00')} />
        <Stat value={minPrimos == null ? null : 'At least ' + minPrimos} label="Primogems left"
          chip={minPrimos != null && rate > 0 && Math.floor(minPrimos / rate) + ' pulls or more'} />
        <Stat value={total ? Math.round(100 * done / total) + '%' : null} label="Complete" />
      </div>
      {!categories ? <p className="muted">Add a category to see your progress.</p>
        : !newSince && <p className="muted">New achievements appear after two readings.</p>}
      <div className="stats">
        <div className="side">
          <div className="widget">
            <div className="w-head">Map progress<span className="w-note">Read from the map screen</span></div>
            {map.map(r => (
              <div key={r.id}>
                {r.pct == null ? (
                  <MissingRow label={r.name} state={valueState()} action="Set" onAdd={() => setEdit('map.' + r.id)} />
                ) : (
                  <div className="kv-row">
                    <span>{r.name}</span>
                    <span>{r.pct}%</span>
                    {controls('map.' + r.id, { map: { region: r.id, pct: null } })}
                  </div>
                )}
                {edit === 'map.' + r.id && <Editor demo={demo} region={r} save={save} close={close} />}
              </div>
            ))}
          </div>
          <div className="widget">
            <div className="w-head">How it reads</div>
            {config?.reader ? <p>Open the achievements screen in the game and scroll the category list. Open the map and select a region to read its exploration progress. Atlas reads when the screen stands still. Atlas never clicks for you.</p>
              : <p>Screen reading for this page is not switched on yet. Enter the numbers manually.</p>}
            <span className="muted">{lastAt == null ? 'No readings yet' : 'Last read ' + date(lastAt) + ' ' +
              new Date(lastAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        </div>
        <div className="widget">
          <div className="w-head">Categories<span className="w-note">Read from the achievements screen</span>{!empty && !editor && add}</div>
          {empty && !editor && <div className="empty">No achievement counts yet
            <span className="muted">{config?.reader ? 'Add a category or open the achievements screen with the scanner on.' : 'Enter your counts from the achievements screen.'}</span>{add}
          </div>}
          {editor}
          {rows.map(row => (
            <div key={row.slug}>
              <div className="kv-row">
                <div>{row.name}<div className="small muted">{row.src === 'scan' ? 'Read' : 'Typed'} {date(row.at)}</div></div>
                <div>{row.done} of {row.total}<div className="small muted">{row.left} left</div></div>
                {controls('ach.' + row.slug, { ach: { slug: row.slug, remove: true } })}
              </div>
              {edit === 'ach.' + row.slug && <Editor demo={demo} row={row} save={save} close={close} />}
              <div className="meter"><i style={{ width: row.share + '%' }} /></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function GameAchievements({ game, mod, progress, demo }) {
  return <GameAchievementsView demo={demo} progress={progress} config={game.achievements} regions={mod.codex.regions}
    rate={game.pulls?.rate} save={value => window.atlas.setProgress(game.id, value)} />;
}
