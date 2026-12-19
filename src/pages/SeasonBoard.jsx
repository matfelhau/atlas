import { useRef, useState } from 'react';
import { dayKey, parseDay } from '../time.js';
import { uiDate } from '../labels.js';
import { shownTodoIds } from '../seasonSync.js';
import { shouldClearTodoForm } from '../seasonForm.js';
import { seasonList, defaultSeason, todoRows, kpis, seasonError, addSeason, editSeason, addTodo, keepConfirm, newId, MAX_SEASONS, MAX_TODOS, MAX_NAME, MAX_TEXT } from '../seasonBoard.js';

const dm = (day) => uiDate(parseDay(day), { day: 'numeric', month: 'short' });
const BLANK = { id: null, name: '', start: '', end: '' };

// Season board (docs/specs/69.md): seasons and to-dos typed in by the user. No season calendar, no countdown.
export default function SeasonBoard({ game, value, setValue }) {
  // Today is read on every render (no timer): a re-render after midnight shows the new day.
  const today = dayKey(Date.now());
  const [selected, onSelect] = useState(null);
  return <SeasonBoardView key={game?.id} value={value} today={today} selected={selected} onSelect={onSelect} onChange={setValue} />;
}

// Data-free view: everything comes in as props, so it renders the same in a test.
export function SeasonBoardView({ value, today, selected, onSelect, onChange }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [confirmFor, setConfirm] = useState(null); // the season id the Remove confirmation was opened for
  const [text, setText] = useState('');
  const [missable, setMissable] = useState(false);
  const draft = useRef({ text: '', missable: false }); // what the fields hold now, read by a delayed save reply
  draft.current = { text, missable };
  const todoSave = useRef(0); // id of the latest add; an older reply must not touch the form

  const list = seasonList(value, today);
  const id = list.some((s) => s.id === selected) ? selected : defaultSeason(value, today);
  const season = list.find((s) => s.id === id) || null;
  const confirm = keepConfirm(confirmFor, id);
  if (confirmFor && !confirm) setConfirm(null);
  const shownIds = shownTodoIds(value, id); // what the user sees in this season: the confirmation lists these and Remove sends exactly these
  const stat = kpis(value, id, today);
  const rows = todoRows(value, id, today);
  const gone = rows.filter((r) => r.state === 'missable' || r.state === 'missed');
  const past = season?.status === 'past';
  // Sample rows (id "demo-...") are read-only: nothing typed against them is saved. Adding a season starts the user's own board.
  const sample = list.some((s) => String(s.id).startsWith('demo-'));
  const base = sample ? null : value;
  const [refused, setRefused] = useState('');
  // The page only reports success once the main process has accepted the value.
  // onChange gets one operation, never a whole board: main applies it to what is stored (src/seasonSync.js).
  const commit = (op, ok) => {
    Promise.resolve(onChange(op)).then((saved) => {
      if (saved && typeof saved === 'object' && Number.isInteger(saved.confirm)) { setRefused(''); setConfirm(op.id); return; } // main held more to-dos than shown; the page was refreshed to the stored ones before this runs
      if (saved === false) { setRefused('Could not save that change.'); return; }
      setRefused(''); ok?.();
    });
  };

  const pick = (sid) => { onSelect(sid); setForm(null); setError(''); setConfirm(null); };
  const submit = () => {
    const err = seasonError(base, form, form.id);
    if (err) { setError(err); return; }
    const valid = form.id ? editSeason(base, form.id, form) : addSeason(base, form);
    if (!valid) { setError(`${MAX_SEASONS} seasons is the limit.`); return; }
    const { name, start, end } = form;
    const newSeason = form.id ? null : newId();
    commit(form.id ? { op: 'editSeason', id: form.id, patch: { name, start, end } } : { op: 'addSeason', id: newSeason, name, start, end }, () => {
      if (newSeason) onSelect(newSeason);
      setForm(null); setError('');
    });
  };
  const addTodoNow = () => {
    if (!text.trim() || !season || sample || todoLimit) return;
    if (!addTodo(value, season.id, { text, missable })) return;
    const saveId = ++todoSave.current;
    const sent = { text, missable };
    commit({ op: 'addTodo', id: newId(), season: season.id, text, missable }, () => {
      if (shouldClearTodoForm(todoSave.current, saveId, draft.current, sent)) { setText(''); setMissable(false); }
    });
  };
  // Always the season the button was shown for (the confirmation's own id), never whatever is selected when it is pressed.
  const removeNow = (seasonId, ids) => { commit({ op: 'removeSeason', id: seasonId, seen: ids }, () => { setConfirm(null); onSelect(null); }); };

  const todoLimit = (value?.todos || []).length >= MAX_TODOS; // the limit is per game, not per selected season
  const atLimit = !sample && list.length >= MAX_SEASONS;
  const addBtn = <button className="btn small" disabled={atLimit} title={atLimit ? `${MAX_SEASONS} seasons is the limit.` : undefined} onClick={() => { setForm(BLANK); setError(''); setConfirm(null); }}>Add season</button>;

  const formBox = form && (
    <div className="kv-row">
      <span className="ls-chips">
        <input className="search" placeholder="Season name" aria-label="Name" maxLength={MAX_NAME} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <label className="muted">First day <input className="search" type="date" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></label>
        <label className="muted">Last day <input className="search" type="date" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} /></label>
      </span>
      <span>
        <button className="btn small" onClick={submit}>Save</button>{' '}
        <button className="btn ghost small" onClick={() => { setForm(null); setError(''); }}>Cancel</button>
      </span>
    </div>
  );

  if (!list.length && !form) {
    return (
      <div className="ud">
        <div className="muted">Your own season dates and to-dos. Atlas does not know the game's calendar.</div>
        <div className="empty">
          <div>No seasons yet</div>
          <div className="muted">Add the season you are in, with its first and last day.</div>
          <button className="btn" onClick={() => setForm(BLANK)}>Add season</button>
        </div>
      </div>
    );
  }

  return (
    <div className="ud">
      <div className="muted">Your own season dates and to-dos. Atlas does not know the game's calendar.</div>

      {list.length > 0 && (
        <div className="statbar kpis">
          <div className="stat">
            <div className="big">{stat.now ? stat.now.name : <span className="muted">Not set</span>}</div>
            <div className="label">Season now</div>
            {stat.now && <span className="chip">Day {stat.now.n} of {stat.now.len}</span>}
          </div>
          <div className="stat">
            <div className="big">{stat.next ? stat.next.name : <span className="muted">Not set</span>}</div>
            <div className="label">Next season</div>
            {stat.next && <span className="chip">Starts {dm(stat.next.start)}</span>}
          </div>
          <div className="stat"><div className="big">{stat.done} of {stat.total}</div><div className="label">To-dos done</div></div>
          <div className="stat">
            <div className="big">{past ? stat.missed : stat.missable}</div>
            <div className="label">{past ? 'Missable missed' : 'Missable left'}</div>
            {season && (past ? <span className="chip">Missed</span> : <span className="chip strong">Before {dm(season.end)}</span>)}
          </div>
        </div>
      )}

      <section className="widget">
        <div className="w-head">Seasons<span className="w-note">Dates are set by you</span>{addBtn}</div>
        {list.length > 0 && (
          <div className="ls-chips">
            {list.map((s) => <button key={s.id} className={`chip${s.id === id ? ' on' : ''}`} aria-pressed={s.id === id} onClick={() => pick(s.id)}>{s.name}</button>)}
          </div>
        )}
        {formBox}
        {error && <div className="muted" role="alert">{error}</div>}
        {refused && <div className="muted" role="alert">{refused}</div>}
        {sample && <div className="muted">These are sample seasons and cannot be edited. Add your own season to start.</div>}
        {season && !sample && !form && !confirm && (
          <div className="kv-row">
            <span>{dm(season.start)} to {dm(season.end)}</span>
            <span>
              <button className="btn ghost small" onClick={() => { setForm({ id: season.id, name: season.name, start: season.start, end: season.end }); setError(''); }}>Edit</button>{' '}
              <button className="btn ghost small" onClick={() => (season.total ? setConfirm(season.id) : removeNow(season.id, []))}>Remove</button>
            </span>
          </div>
        )}
        {season && confirm && (
          <div className="kv-row">
            <span>Remove {season.name} and its {shownIds.length} to-dos{shownIds.length ? `: ${rows.map((r) => r.text).join(', ')}` : ''}?</span>
            <span>
              <button className="btn small danger" onClick={() => removeNow(confirm, shownIds)}>Remove</button>{' '}
              <button className="btn ghost small" onClick={() => setConfirm(null)}>Cancel</button>
            </span>
          </div>
        )}
      </section>

      {season && (
        <div className="tlw-lower">
          <section className="widget">
            <div className="w-head">{season.name} to-dos<span className="w-note">{dm(season.start)} to {dm(season.end)}</span></div>
            <div className="meter" role="img" aria-label={`${stat.done} of ${stat.total} to-dos done`}><i style={{ width: `${stat.total ? (stat.done / stat.total) * 100 : 0}%` }} /></div>
            <div className="kv-row">
              <input className="search" placeholder="New to-do" aria-label="New to-do" maxLength={MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)} disabled={sample} onKeyDown={(e) => { if (e.key === 'Enter') addTodoNow(); }} />
              <label className="muted"><input type="checkbox" disabled={sample} checked={missable} onChange={(e) => setMissable(e.target.checked)} /> Gone when the season ends</label>
              <button className="btn small" disabled={sample || todoLimit} title={todoLimit ? `${MAX_TODOS} to-dos is the limit.` : undefined} onClick={addTodoNow}>Add</button>
            </div>
            {rows.length ? rows.map((r) => (
              <div key={r.id} className="kv-row">
                <label className={`check-item${r.doneDay ? ' done' : ''}`}>
                  <input type="checkbox" disabled={sample} checked={!!r.doneDay} onChange={() => commit({ op: 'toggleTodo', id: r.id, day: dayKey(Date.now()) })} />
                  <span>{r.text}</span>
                </label>
                <span>
                  {r.doneDay ? <span className="muted">Done {dm(r.doneDay)}</span> : r.state === 'missable' ? <span className="chip strong">Missable</span> : r.state === 'missed' ? <span className="chip">Missed</span> : null}{' '}
                  {!sample && <button className="btn ghost small" onClick={() => commit({ op: 'removeTodo', id: r.id })}>Remove</button>}
                </span>
              </div>
            )) : <div className="empty"><div>No to-dos in {season.name}</div><div className="muted">Add what you want to finish before {dm(season.end)}.</div></div>}
          </section>
          <section className="widget">
            <div className="w-head">Gone after {season.name}</div>
            {gone.length ? gone.map((r) => <div key={r.id} className="kv-row"><span>{r.text}</span><span className="muted">Not done</span></div>)
              : <div className="empty"><div>Nothing missable is open.</div></div>}
            <div className="muted">These are your own to-dos marked missable.</div>
          </section>
        </div>
      )}
    </div>
  );
}
