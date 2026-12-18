import { useState } from 'react';
import shared from '../../electron/gameprogress.cjs';
import { areaKpis, areaRows, nearlyDone } from '../gameProgress.js';
import { uiDate } from '../labels.js';

const date = at => uiDate(at, { day: 'numeric', month: 'short' });
const unknown = 'Unknown';
const LIMIT = shared.MAX_AREAS;

function Stat({ value, label, chip, note }) {
  return (
    <div className="stat">
      <div className="big">{value ?? unknown}</div>
      <div className="label">{label}</div>
      {chip && <span className="chip">{chip}</span>}
      {note && <div className="small muted">{note}</div>}
    </div>
  );
}

function cellText({ done, total }) {
  if (done === null) return null;
  return total === null ? done + ', total unknown' : done + ' of ' + total;
}

// Found and Total per kind. An empty pair is an untouched kind and is not stored.
function Editor({ row, kinds, names, save, close, config }) {
  const [error, setError] = useState('');
  const submit = async e => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = row ? row.name : String(form.get('name') || '').trim();
    if (!shared.slug(name)) return setError('Give it a name.');
    if (!row && names.has(shared.slug(name))) return setError(name + ' is already in the list.');
    const counts = {};
    for (const { id } of kinds) {
      const found = String(form.get(id + '.done')).trim(), total = String(form.get(id + '.total')).trim();
      if (!found && !total) continue;
      counts[id] = { done: found ? Number(found) : 0, total: total ? Number(total) : null };
      if (counts[id].total !== null && counts[id].done > counts[id].total) return setError('Found cannot be more than the total.');
    }
    const area = row ? { name, slug: row.slug, counts } : { name, counts };
    if (await save({ area })) close();
    else setError('Could not save. Check the name and numbers.');
  };
  const number = (id, field, label, value) => (
    <input className="search num" type="number" inputMode="numeric" name={id + '.' + field} min={field === 'total' ? 1 : 0} max="9999"
      placeholder={label} aria-label={label + ' ' + kinds.find(k => k.id === id).label.toLowerCase()} defaultValue={value ?? ''} />
  );
  return (
    <form onSubmit={submit}>
      {!row && <div className="toolbar">
        <input className="search" name="name" maxLength={60} placeholder={config.area + ' name'} aria-label={config.area + ' name'} />
      </div>}
      {kinds.map(({ id, label }) => {
        const cell = row?.cells.find(c => c.kind === id);
        return (
          <div className="toolbar" key={id}>
            <span>{label}</span>
            {number(id, 'done', 'Found', cell?.done)}
            {number(id, 'total', 'Total', cell?.total)}
          </div>
        );
      })}
      <div className="toolbar">
        <button className="btn small" type="submit">Save</button>
        <button className="btn ghost small" type="button" onClick={close}>Cancel</button>
      </div>
      {error && <div role="alert" className="muted">{error}</div>}
    </form>
  );
}

export function ExplorationView({ progress, config, save, demo = false }) {
  const kinds = config.kinds;
  const rows = areaRows(progress, kinds);
  const kpi = areaKpis(progress, kinds);
  const near = nearlyDone(progress, kinds);
  const [edit, setEdit] = useState(null); // slug of the district being edited
  const [creating, setCreating] = useState(false); // the add form, separate so a district named Add never opens it
  const [confirm, setConfirm] = useState(null);
  const close = () => { setEdit(null); setCreating(false); };
  const caveat = kpi.partial ? ', known totals only' : '';
  const lower = config.area.toLowerCase();
  const full = rows.length >= LIMIT || demo;
  const add = (
    <button className="btn small" disabled={full} title={demo ? 'Turn off demo mode to add your own.' : full ? LIMIT + ' is the limit.' : undefined}
      onClick={() => { setEdit(null); setConfirm(null); setCreating(true); }}>Add {lower}</button>
  );
  const editor = (row) => <Editor row={row} kinds={kinds} names={new Set(rows.map(r => r.slug))} save={save} close={close} config={config} />;
  return (
    <section>
      <p className="muted">Your own counts per {lower}. Atlas does not know the game’s totals.</p>
      {demo && <p className="muted">These are sample {config.areas.toLowerCase()}. They are read-only and never saved. Turn off demo mode to add your own.</p>}
      {!rows.length && !creating && (
        <div className="empty">No {config.areas.toLowerCase()} yet
          <span className="muted">Add one by name, then type what you have found.</span>
          <button className="btn" disabled={demo} title={demo ? 'Turn off demo mode to add your own.' : undefined}
            onClick={() => { setEdit(null); setConfirm(null); setCreating(true); }}>Add {lower}</button>
        </div>
      )}
      {rows.length > 0 && (
        <div className="statbar kpis">
          <Stat value={kpi.pct === null ? null : kpi.pct + '%'} label={'Explored' + caveat}
            chip={kpi.since && kpi.since.n + ' found since ' + date(kpi.since.day + 'T12:00:00')} />
          <Stat value={kpi.started + ' of ' + kpi.areas} label={config.areas + ' started'} chip={kpi.finished + ' finished'} />
          <Stat value={kpi.done} label="Found" chip={kpi.total > 0 && kpi.knownDone + ' of ' + kpi.total + ' with a known total'}
            note={kpi.unknownDone > 0 && kpi.unknownDone + ' found without a known total'} />
          <Stat value={kpi.left} label={'Left to find' + caveat} />
        </div>
      )}
      {(rows.length > 0 || creating) && (
        <div className="widget">
          <div className="w-head">{config.areas}<span className="w-note">Counts are typed by you</span>{!creating && add}</div>
          {creating && editor(null)}
          {rows.length > 0 && (
            <div className="roster-wrap flat">
              <table className="roster">
                <thead>
                  <tr>
                    <th>{config.area}</th>
                    {kinds.map(k => <th key={k.id}>{k.label}</th>)}
                    <th>Done</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(row => edit === row.slug ? (
                    <tr key={row.slug}><td colSpan={kinds.length + 3}>{editor(row)}</td></tr>
                  ) : confirm === row.slug ? (
                    <tr key={row.slug}><td colSpan={kinds.length + 3}>
                      <div className="kv-row">
                        <span>Remove {row.name} and its counts?</span>
                        <div className="set-buttons">
                          <button className="btn small danger" onClick={async () => { if (await save({ area: { slug: row.slug, remove: true } })) setConfirm(null); }}>Remove</button>
                          <button className="btn ghost small" onClick={() => setConfirm(null)}>Cancel</button>
                        </div>
                      </div>
                    </td></tr>
                  ) : (
                    <tr key={row.slug}>
                      <td>
                        {row.name}
                        <div className="small muted">{row.finished ? <span className="chip up">Finished</span> : 'Updated ' + date(row.at)}</div>
                      </td>
                      {row.cells.map(c => (
                        <td key={c.kind}>
                          {cellText(c) ?? <span className="muted">{unknown}</span>}
                          {c.share !== null && <div className="meter"><i style={{ width: c.share + '%' }} /></div>}
                        </td>
                      ))}
                      <td>{row.pct === null ? <span className="muted">{unknown}</span> : row.pct + '%'}</td>
                      <td>
                        <div className="set-buttons">
                          {!demo && <button className="btn ghost small" onClick={() => { setConfirm(null); setCreating(false); setEdit(row.slug); }}>Edit</button>}
                          <button className="btn ghost small" onClick={() => { close(); setConfirm(row.slug); }}>Remove</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {rows.length > 0 && (
        <div className="widget">
          <div className="w-head">Nearly done</div>
          {near.length === 0 && <div className="empty">Nothing close to done yet<span className="muted">Counters with a total show here.</span></div>}
          {near.map(r => (
            <div className="kv-row" key={r.slug + r.kind}>
              <span>{r.name}</span>
              <span className="muted">{r.label}</span>
              <span className="chip">{r.left} left</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function Exploration({ game, progress, demo }) {
  return <ExplorationView progress={progress} config={game.exploration} demo={!!demo}
    save={value => window.atlas.setProgress(game.id, value)} />;
}
