import { useMemo, useRef, useState } from 'react';
import {
  stats, hours, duration, ago, startOfDay, week, streak, records, daily, calendar, patches, dayKey, wrapped, HOUR,
} from '../time.js';
import StackChart, { Legend } from '../StackChart.jsx';

const fmt = (t, o) => new Date(t).toLocaleDateString('en-GB', o);
const shortDate = (t) => fmt(t, { day: 'numeric', month: 'short' });
const longDate = (t) => fmt(t, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

export default function Home({ state, setNote }) {
  const { games, sessions } = state;
  const rows = games
    .map((g) => ({ g, s: stats(sessions, g.id) }))
    .sort((a, b) => startOfDay(b.s.last) - startOfDay(a.s.last) || b.s.total - a.s.total);
  const thisWeek = useMemo(() => week(sessions), [sessions]);
  const weekTotal = thisWeek.reduce((n, d) => n + d.ms, 0);

  return (
    <div className="page">
      <header className="page-head">
        <h1>Library</h1>
        <span className="muted">{hours(weekTotal)} this week</span>
      </header>
      <div className="games">
        {rows.map(({ g, s }) => (
          <a key={g.id} className="game-card" href={`#/game/${g.id}`} style={{ '--accent': g.accent }}>
            <div className={g.focus ? 'game-art full' : 'game-art'}><img src={g.art} alt="" style={g.focus ? { objectPosition: g.focus } : undefined} /></div>
            <div className="game-info">
              <div className="game-name">{g.name}</div>
              <div className="game-meta">
                <span>{s.total ? <><b>{hours(s.total)}</b> played</> : null}</span>
                <span className="muted">{s.last ? ago(s.last) : 'Not played yet'}</span>
              </div>
            </div>
          </a>
        ))}
      </div>

      <div className="stats library">
        <aside className="side">
          <Streaks games={games} sessions={sessions} />
          {sessions.length > 0 && <Records games={games} sessions={sessions} />}
          {sessions.length > 0 && <WrappedCard games={games} sessions={sessions} />}
        </aside>
        <div className="feed">
          <Week games={games} sessions={sessions} days={thisWeek} />
          <Calendar games={games} sessions={sessions} notes={state.notes || {}} setNote={setNote} />
        </div>
      </div>
    </div>
  );
}

/* ---------- denne uken ---------- */

function Week({ games, sessions, days: d }) {
  const last = useMemo(() => week(sessions, Date.now(), -1), [sessions]);
  const total = d.reduce((n, x) => n + x.ms, 0);
  // Sammenlign med samme antall dager av forrige uke, så mandag ikke ser ut som et stort fall.
  const upTo = d.filter((x) => !x.future).length;
  const before = last.slice(0, upTo).reduce((n, x) => n + x.ms, 0);
  const delta = before ? (total - before) / before : null;
  const by = {};
  for (const x of d) for (const [g, ms] of Object.entries(x.by)) by[g] = (by[g] || 0) + ms;
  const bars = d.map((x) => ({
    key: x.day, ms: x.ms, by: x.by, now: x.now, future: x.future,
    tick: x.now ? 'Today' : fmt(x.day, { weekday: 'short' }),
    title: fmt(x.day, { weekday: 'short', day: 'numeric', month: 'short' }),
  }));
  const note = delta === null ? (total ? hours(total) : '') : (
    <>{hours(total)} · <span className={delta >= 0 ? 'up' : 'down'}>{delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(delta * 100))}%</span> vs last week</>
  );
  return (
    <div className="week">
      <StackChart title="This week" note={note} bars={bars} games={games} height={170} />
      <Legend games={games} by={by} />
    </div>
  );
}

/* ---------- daglig streak per spill ---------- */

function Streaks({ games, sessions }) {
  const rows = useMemo(() => {
    const today = startOfDay(Date.now());
    return games
      .map((g) => {
        const list = sessions.filter((s) => s.game === g.id);
        const played = daily(list);
        const last7 = Array.from({ length: 7 }, (_, i) => {
          const d = new Date(today);
          d.setDate(d.getDate() - 6 + i);
          return played.has(d.getTime());
        });
        return { g, ...streak(list), last7, any: list.length > 0 };
      })
      .filter((r) => r.any)
      .sort((a, b) => b.current - a.current || b.best - a.best);
  }, [games, sessions]);
  const best = Math.max(0, ...rows.map((r) => r.best));

  return (
    <section className="widget">
      <div className="w-head">Daily streak{best > 0 && <span className="w-note">Best {days(best)}</span>}</div>
      {!rows.length && <div className="muted small">Play a game two days in a row to start a streak.</div>}
      <div className="streaks">
        {rows.map((r) => (
          <a key={r.g.id} className="streak-row" href={`#/game/${r.g.id}`} style={{ '--accent': r.g.accent }}
            title={r.playedToday || !r.current ? r.g.name : `${r.g.name} · play today to keep the streak`}>
            <span className="thumb"><img src={r.g.art} alt="" className={r.g.focus ? 'focus' : undefined} style={r.g.focus ? { objectPosition: r.g.focus } : undefined} /></span>
            <span className="streak-days">{r.last7.map((on, i) => <i key={i} className={on ? 'on' : ''} />)}</span>
            <b className={r.current ? '' : 'muted'}>{r.current ? days(r.current) : '–'}</b>
          </a>
        ))}
      </div>
    </section>
  );
}

/* ---------- rekorder ---------- */

function Records({ games, sessions }) {
  const r = useMemo(() => records(sessions), [sessions]);
  const name = (id) => games.find((g) => g.id === id)?.name ?? id;
  return (
    <section className="widget">
      <div className="w-head">Records</div>
      <div className="recs">
        <div>
          <div className="big">{duration(r.longest.end - r.longest.start)}</div>
          <div className="label">Longest session</div>
          <span className="chip" title={name(r.longest.game)}>{shortDate(r.longest.start)}</span>
        </div>
        <div>
          <div className="big">{hours(r.bestDay.ms)}</div>
          <div className="label">Best day</div>
          <span className="chip">{shortDate(r.bestDay.day)}</span>
        </div>
        {r.bestStreak && (
          <div>
            <div className="big">{days(r.bestStreak.days)}</div>
            <div className="label">Longest streak</div>
            <span className="chip">{r.bestStreak.ongoing ? 'Ongoing' : `Ended ${shortDate(r.bestStreak.end)}`}</span>
          </div>
        )}
        <div>
          <div className="big">{r.milestone.hours}h</div>
          <div className="label">Next milestone</div>
          <span className="chip strong">{hours(r.milestone.left)} to go</span>
        </div>
      </div>
    </section>
  );
}

/* ---------- Wrapped-snarvei ---------- */

function WrappedCard({ games, sessions }) {
  const year = new Date().getFullYear();
  const w = useMemo(() => wrapped(sessions, new Date(year, 0, 1).getTime(), new Date(year + 1, 0, 1).getTime()), [sessions, year]);
  if (!w.total) return null;
  const top = games.find((g) => g.id === w.byGame[0]?.game);
  return (
    <a className="widget wrapped-card" href={`#/wrapped/${year}`} style={{ '--accent': top?.accent }}>
      {top && <img src={top.art} alt="" className={top.focus ? 'art-full' : undefined} style={top.focus ? { objectPosition: top.focus, transformOrigin: top.focus } : undefined} />}
      <div className="w-head link">{year} Wrapped<span className="w-note">›</span></div>
      <div className="big">{hours(w.total)}</div>
      <div className="label">{days(w.daysPlayed)} played</div>
    </a>
  );
}

/* ---------- årskalender med patcher og notater ---------- */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function Calendar({ games, sessions, notes, setNote }) {
  const now = new Date();
  const thisYear = now.getFullYear();
  const firstYear = sessions.length ? new Date(Math.min(...sessions.map((s) => s.start))).getFullYear() : thisYear;
  // Fra oktober vises neste år også, så man kan planlegge rundt patcher etter nyttår.
  const lastYear = now.getMonth() >= 9 ? thisYear + 1 : thisYear;
  const years = [];
  for (let y = Math.max(firstYear, lastYear - 4); y <= lastYear; y++) years.push(y);
  const [year, setYear] = useState(thisYear);
  const [hover, setHover] = useState(null);
  const [picked, setPicked] = useState(null);

  const played = useMemo(() => daily(sessions), [sessions]);
  const weeks = useMemo(() => calendar(year), [year]);
  const patchList = useMemo(
    () => games.flatMap((g) => patches(g, new Date(lastYear + 1, 0, 1).getTime())),
    [games, lastYear],
  );
  const patchByDay = useMemo(() => {
    const m = new Map();
    for (const p of patchList) m.set(p.day, [...(m.get(p.day) || []), p]);
    return m;
  }, [patchList]);
  const byId = Object.fromEntries(games.map((g) => [g.id, g]));
  const max = Math.max(HOUR, ...[...played.values()].map((d) => d.ms));
  const today = startOfDay(Date.now());

  const yearFrom = new Date(year, 0, 1).getTime(), yearTo = new Date(year + 1, 0, 1).getTime();
  let yearMs = 0, yearDays = 0;
  for (const [d, v] of played) if (d >= yearFrom && d < yearTo) { yearMs += v.ms; yearDays++; }
  const upcoming = games
    .map((g) => patchList.find((p) => p.game === g.id && p.day >= today))
    .filter(Boolean)
    .sort((a, b) => a.day - b.day);

  const patchName = (p) => `${byId[p.game].name} ${p.version ?? 'update'}${p.expected ? ' (expected)' : ''}`;
  const cellTitle = (t) => {
    const parts = [fmt(t, { weekday: 'short', day: 'numeric', month: 'short' })];
    const d = played.get(t);
    if (d) parts.push(duration(d.ms));
    for (const p of patchByDay.get(t) || []) parts.push(patchName(p));
    if (notes[dayKey(t)]) parts.push(notes[dayKey(t)]);
    return parts.join(' · ');
  };

  // Månedsnavn over første uke som starter i måneden.
  const monthAt = weeks.map((col, i) => {
    const first = col.find((t) => t !== null);
    const d = new Date(first);
    return d.getDate() <= 7 && (i === 0 || new Date(weeks[i - 1].find((t) => t !== null)).getMonth() !== d.getMonth()) ? MONTHS[d.getMonth()] : '';
  });

  return (
    <section className="widget">
      <div className="w-head">
        Calendar
        <span className="cal-head">
          <span className="w-note">{hover !== null ? cellTitle(hover) : yearMs ? `${days(yearDays)} played · ${hours(yearMs)}` : ''}</span>
          {years.length > 1 && (
            <span className="seg small">
              {years.map((y) => <button key={y} className={y === year ? 'on' : ''} onClick={() => { setYear(y); setPicked(null); }}>{y}</button>)}
            </span>
          )}
        </span>
      </div>

      <div className="cal" style={{ '--weeks': weeks.length }} onMouseLeave={() => setHover(null)}>
        <span />
        {monthAt.map((m, i) => <span key={i} className="cal-month">{m}</span>)}
        {[0, 1, 2, 3, 4, 5, 6].map((row) => (
          <Row key={row} row={row} weeks={weeks} played={played} max={max} byId={byId} patchByDay={patchByDay}
            notes={notes} today={today} picked={picked} setPicked={setPicked} setHover={setHover} />
        ))}
      </div>

      <div className="cal-foot">
        {upcoming.length > 0 && (
          <span className="cal-next">
            <span className="label">Next</span>
            {upcoming.map((p) => (
              <button key={p.game} className="chip" onClick={() => { setYear(new Date(p.day).getFullYear()); setPicked(p.day); }}>
                <i className="dot" style={{ background: byId[p.game].accent }} />
                {byId[p.game].name} {p.version ?? ''} · {p.expected ? '~' : ''}{shortDate(p.day)}
              </button>
            ))}
          </span>
        )}
        <span className="cal-key muted">
          <i className="key-patch" />Update <i className="key-patch expected" />Expected <i className="key-note" />Note
        </span>
      </div>

      {picked !== null && (
        <DayPanel key={picked} day={picked} played={played.get(picked)} patches={patchByDay.get(picked) || []} byId={byId}
          games={games} note={notes[dayKey(picked)] || ''} setNote={(text) => setNote(dayKey(picked), text)} patchName={patchName}
          close={() => setPicked(null)} />
      )}
    </section>
  );
}

const WEEKDAY = ['M', '', 'W', '', 'F', '', 'S'];

function Row({ row, weeks, played, max, byId, patchByDay, notes, today, picked, setPicked, setHover }) {
  return (
    <>
      <span className="cal-day">{WEEKDAY[row]}</span>
      {weeks.map((col, i) => {
        const t = col[row];
        if (t === null) return <span key={i} />;
        const d = played.get(t);
        let bg;
        if (d) {
          // Farge fra spillet du spilte mest den dagen; styrke etter hvor mye.
          const top = Object.entries(d.by).sort((a, b) => b[1] - a[1])[0][0];
          bg = `color-mix(in srgb, ${byId[top]?.accent ?? 'var(--muted)'} ${Math.round(25 + 75 * Math.sqrt(d.ms / max))}%, var(--raised))`;
        }
        const ps = patchByDay.get(t);
        const cls = ['cal-cell', t === today && 'today', t > today && 'future', t === picked && 'picked', notes[dayKey(t)] && 'noted', ps && (ps.every((p) => p.expected) ? 'patch expected' : 'patch')].filter(Boolean).join(' ');
        return (
          <button key={i} className={cls} style={{ background: bg, '--ring': ps ? byId[ps[0].game]?.accent : undefined }}
            onMouseEnter={() => setHover(t)} onClick={() => setPicked(picked === t ? null : t)} aria-label={new Date(t).toDateString()} />
        );
      })}
    </>
  );
}

function DayPanel({ day, played, patches: ps, byId, games, note, setNote, patchName, close }) {
  const [text, setText] = useState(note);
  const cancel = useRef(false);
  const save = () => { if (!cancel.current && text.trim() !== note) setNote(text); };
  return (
    <div className="day-panel">
      <div className="day-panel-head">
        <b>{longDate(day)}</b>
        {played && <span className="chip strong">{duration(played.ms)}</span>}
        {ps.map((p) => (
          <span key={p.game} className="chip"><i className="dot" style={{ background: byId[p.game].accent }} />{patchName(p)}</span>
        ))}
        <button className="day-close muted" onClick={close} aria-label="Close">×</button>
      </div>
      {played && <Legend games={games} by={played.by} />}
      <input className="search note" placeholder="Add a note" maxLength={200} value={text} autoFocus={!played && !ps.length}
        onChange={(e) => setText(e.target.value)} onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { cancel.current = true; close(); } }} />
    </div>
  );
}
