import { useMemo, useRef, useState } from 'react';
import { daily, duration, hours, month, gameEvents, resetEvents, dayKey, startOfDay, clock } from './time.js';
import { Legend } from './StackChart.jsx';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fmt = (t, o) => new Date(t).toLocaleDateString('en-GB', o);
const MAX_PILLS = 3;

// Vanlig månedskalender: nye versjoner og bannerfaser per spill, spilletid og notater per dag.
export default function Calendar({ games, sessions, notes, setNote }) {
  const now = new Date();
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [picked, setPicked] = useState(null);
  const today = startOfDay(Date.now());

  const played = useMemo(() => daily(sessions), [sessions]);
  const cells = useMemo(() => month(view.y, view.m), [view]);
  // Hendelser ett år frem, så man kan planlegge rundt neste patch og bannere.
  const events = useMemo(() => {
    const until = new Date(now.getFullYear() + 1, now.getMonth() + 1, 1).getTime();
    const since = new Date(now.getFullYear() - 1, now.getMonth(), 1).getTime();
    return games.flatMap((g) => [...gameEvents(g, until), ...resetEvents(g, since, until)]);
  }, [games]);
  const byDay = useMemo(() => {
    const m = new Map();
    for (const e of events) m.set(e.day, [...(m.get(e.day) || []), e]);
    // Patcher og bannere først, nullstillinger etter, så de viktigste vises når dagen er full.
    for (const list of m.values()) list.sort((a, b) => (a.kind === 'reset') - (b.kind === 'reset'));
    return m;
  }, [events]);
  const byId = Object.fromEntries(games.map((g) => [g.id, g]));

  const go = (delta) => { setView(({ y, m }) => { const d = new Date(y, m + delta, 1); return { y: d.getFullYear(), m: d.getMonth() }; }); setPicked(null); };
  const jump = (day) => { const d = new Date(day); setView({ y: d.getFullYear(), m: d.getMonth() }); setPicked(day); };
  const isNow = view.y === now.getFullYear() && view.m === now.getMonth();

  let monthMs = 0;
  for (const c of cells) if (c.inMonth) monthMs += played.get(c.day)?.ms || 0;
  const upcoming = games
    .map((g) => events.find((e) => e.game === g.id && e.kind !== 'reset' && e.day >= today))
    .filter(Boolean)
    .sort((a, b) => a.day - b.day);

  return (
    <section className="widget">
      <div className="w-head">
        Calendar
        <span className="cal-nav">
          {monthMs > 0 && <span className="w-note">{hours(monthMs)} played</span>}
          {!isNow && <button className="btn ghost small cal-today" onClick={() => { setView({ y: now.getFullYear(), m: now.getMonth() }); setPicked(null); }}>Today</button>}
          <button className="icon-btn" onClick={() => go(-1)} aria-label="Previous month">‹</button>
          <span className="cal-title">{fmt(new Date(view.y, view.m, 1), { month: 'long', year: 'numeric' })}</span>
          <button className="icon-btn" onClick={() => go(1)} aria-label="Next month">›</button>
        </span>
      </div>

      <div className="month">
        {WEEKDAYS.map((d) => <div key={d} className="month-wd">{d}</div>)}
        {cells.map(({ day, inMonth }) => {
          const evs = byDay.get(day) || [];
          const p = played.get(day);
          const note = notes[dayKey(day)];
          const cls = ['mday', !inMonth && 'out', day === today && 'today', day === picked && 'picked', day < today && 'past'].filter(Boolean).join(' ');
          return (
            <button key={day} className={cls} onClick={() => setPicked(picked === day ? null : day)}>
              <span className="mday-top">
                <span className="mday-num">{new Date(day).getDate()}</span>
                {p && <span className="mday-time" title={duration(p.ms)}>{hours(p.ms)}</span>}
              </span>
              {evs.slice(0, MAX_PILLS).map((e) => <Pill key={e.game + e.kind + (e.name || '')} e={e} g={byId[e.game]} />)}
              {evs.length > MAX_PILLS && <span className="mday-more">+{evs.length - MAX_PILLS} more</span>}
              {note && <span className="mday-note">{note}</span>}
            </button>
          );
        })}
      </div>

      {upcoming.length > 0 && (
        <div className="cal-foot">
          <span className="label">Next</span>
          {upcoming.map((e) => (
            <button key={e.game} className="chip" onClick={() => jump(e.day)}>
              <i className="dot" style={{ background: byId[e.game].accent }} />
              {title(e, byId[e.game])} · {e.expected ? '~' : ''}{fmt(e.day, { day: 'numeric', month: 'short' })}
            </button>
          ))}
        </div>
      )}

      {picked !== null && (
        <DayPanel key={picked} day={picked} played={played.get(picked)} events={byDay.get(picked) || []} byId={byId} games={games}
          note={notes[dayKey(picked)] || ''} setNote={(text) => setNote(dayKey(picked), text)} close={() => setPicked(null)} />
      )}
    </section>
  );
}

// "Genshin 7.3" eller "Genshin banners 2"; navnet på forventede versjoner er ukjent.
function title(e, g) {
  const name = g.short || g.name;
  if (e.kind === 'reset') return e.name;
  if (e.kind === 'phase2') return `${name} phase 2`;
  return e.version ? `${name} ${e.version}` : `${name} update`;
}

function Pill({ e, g }) {
  return (
    <span className={`pill${e.kind === 'phase2' ? ' soft' : ''}${e.kind === 'reset' ? ' reset' : ''}${e.expected ? ' expected' : ''}`} style={{ '--accent': g.accent }}
      title={long(e, g)}>
      {title(e, g)}
    </span>
  );
}

function long(e, g) {
  const what = e.kind === 'reset' ? `${g.short || g.name} · ${e.name} resets`
    : e.kind === 'phase2'
    ? `${g.name} phase 2 banners`
    : `${g.name} ${e.version ?? 'update'} and phase 1 banners`;
  const when = e.at ? (e.kind === 'update' ? ` · servers up ${clock(e.at)}` : ` · ${clock(e.at)}`) : '';
  return `${what}${when}${e.expected ? ' (expected)' : ''}`;
}

function DayPanel({ day, played, events, byId, games, note, setNote, close }) {
  const [text, setText] = useState(note);
  const cancel = useRef(false);
  const save = () => { if (!cancel.current && text.trim() !== note) setNote(text); };
  return (
    <div className="day-panel">
      <div className="day-panel-head">
        <b>{fmt(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</b>
        {played && <span className="chip strong">{duration(played.ms)}</span>}
        <button className="icon-btn day-close" onClick={close} aria-label="Close">×</button>
      </div>
      {events.map((e) => (
        <div key={e.game + e.kind + (e.name || '')} className="event-row" style={{ '--accent': byId[e.game].accent }}>
          <span className="event-name">{long(e, byId[e.game]).split(' · ')[0]}</span>
          <span className="muted">
            {e.at && (e.kind === 'update' ? `Servers up ~${clock(e.at)}` : clock(e.at))}
            {e.expected && ' · expected date'}
          </span>
        </div>
      ))}
      {played && <Legend games={games} by={played.by} />}
      <input className="search note" placeholder="Add a note" maxLength={200} value={text} autoFocus={!played && !events.length}
        onChange={(e) => setText(e.target.value)} onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { cancel.current = true; close(); } }} />
    </div>
  );
}
