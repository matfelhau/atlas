import { uiDate } from './labels.js';
import { useState } from 'react';
import { allowance, canRestToday, rangeError, timeOffRows, MAX_TRIPS, MAX_REST } from './breaks.js';
import { dayKey, parseDay, startOfDay } from './time.js';

const hints = {
  already: 'Today is already a rest day.',
  used: 'All 4 rest days this month are used.',
  played: 'You have already played today.',
};
const short = key => uiDate(parseDay(key), { day: 'numeric', month: 'short' });
function dates({ from, to }) {
  if (from === to) return short(to);
  return (from.slice(0,7) === to.slice(0,7) ? Number(from.slice(-2)) : short(from)) + ' to ' + short(to);
}

export default function TimeOff({ state }) {
  const [draft, setDraft] = useState(null);
  const [failed, setFailed] = useState(false);
  const now = Date.now();
  const playedToday = state.playing?.length > 0 || state.sessions.some(s => s.start <= now && s.end > startOfDay(now) && s.end > s.start);
  async function save(action) {
    const ok = await window.atlas.setBreaks(action);
    setFailed(!ok);
    if (ok && action.trip) setDraft(null);
  }
  return <TimeOffView games={state.games} breaks={state.breaks} now={now} demo={state.settings?.demo}
    playedToday={playedToday} draft={draft} setDraft={setDraft} save={save} failed={failed} />;
}

export function TimeOffView({ games, breaks, now, demo, playedToday, draft, setDraft, save, failed }) {
  const today = dayKey(now);
  const { used, of, month } = allowance(breaks, now);
  const { reason } = canRestToday(breaks, today, playedToday);
  const rows = timeOffRows(breaks, games, now);
  const single = breaks?.rest?.includes(today);
  const error = draft && rangeError(draft, today);
  const field = key => ({ value: draft[key] || '', onChange: e => setDraft({ ...draft, [key]: e.target.value }) });
  return (
    <section className="widget">
      <div className="w-head">Time off<span className="w-note">{used} of {of} rest days used in {month}</span></div>
      {single && <div className="kv-row"><span className="chip strong">Rest day today</span>
        <button className="btn ghost small" disabled={demo} onClick={() => save({ unrest: today })}>Undo</button></div>}
      {!rows.length && !single && <div className="empty">No time off planned
        <div className="muted">Take a rest day or plan time off to keep your streak while you are away.</div></div>}
      {rows.map(row => (
        <div key={row.id} className="kv-row" style={{ flexWrap: 'wrap' }}>
          <div style={{ overflowWrap: 'anywhere' }}>{row.name}
            <div className="muted">{row.scope} · {dates(row)}</div>
          </div>
          <span className="chip">{row.days} {row.days === 1 ? 'day' : 'days'}</span>
          {row.state === 'now' && <span className="chip strong">Now</span>}
          <button className="btn ghost small" disabled={demo} onClick={() => save({ removeTrip: row.id })}>Remove</button>
        </div>
      ))}
      <div className="kv-row" style={{ flexWrap: 'wrap' }}>
        <button className="btn small" disabled={demo || !!reason || breaks?.rest?.length >= MAX_REST}
          onClick={() => save({ rest: 'today' })}>Take today off</button>
        <button className="btn small" disabled={demo || !!draft || breaks?.trips?.length >= MAX_TRIPS}
          onClick={() => setDraft({ name: '', from: today, to: today, game: '' })}>Plan time off</button>
      </div>
      {reason && <div className="muted small">{hints[reason]}</div>}
      {draft && <form onSubmit={e => {
        e.preventDefault();
        if (!error && draft.name.trim()) save({ trip: { ...draft, game: draft.game || null } });
      }}>
        <label className="kv-row">Name<input className="search" placeholder="Trip, exams" required maxLength={40} {...field('name')} /></label>
        <label className="kv-row">From<input type="date" className="search" required {...field('from')} /></label>
        <label className="kv-row">To<input type="date" className="search" required {...field('to')} /></label>
        <label className="kv-row">Applies to<select className="btn" style={{ maxWidth: '65%' }} {...field('game')}>
          <option value="">All games</option>
          {games.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select></label>
        {error && <div role="alert">{error}</div>}
        <div className="kv-row">
          <button className="btn small" disabled={demo || !!error || !draft.name.trim()}>Save</button>
          <button type="button" className="btn ghost small" onClick={() => setDraft(null)}>Cancel</button>
        </div>
      </form>}
      {failed && <div role="alert">Could not save time off.</div>}
      <p className="muted small">A rest day keeps your streak but is not counted as a played day. No streak warnings or reminders on those days.</p>
    </section>
  );
}
