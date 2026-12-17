import { useMemo } from 'react';
import {
  stats, hours, duration, ago, startOfDay, week, streak, records, daily, wrapped, gameEvents, clock, DAY,
} from '../time.js';
import StackChart, { Legend } from '../StackChart.jsx';
import Calendar from '../Calendar.jsx';

const fmt = (t, o) => new Date(t).toLocaleDateString('en-GB', o);
const shortDate = (t) => fmt(t, { day: 'numeric', month: 'short' });
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

export default function Home({ state, setNote }) {
  const { games, sessions } = state;
  const rows = games
    .map((g) => ({ g, s: stats(sessions, g.id) }))
    .sort((a, b) => startOfDay(b.s.last) - startOfDay(a.s.last) || b.s.total - a.s.total);
  const thisWeek = useMemo(() => week(sessions), [sessions]);
  // Avhenger av dagens dato, så listen er riktig også om appen står åpen over midnatt.
  const today = startOfDay(Date.now());
  const events = useMemo(() => {
    const now = new Date(today);
    const until = new Date(now.getFullYear(), now.getMonth() + 3, 1).getTime();
    return games.flatMap((g) => gameEvents(g, until)).filter((e) => e.day >= today).sort((a, b) => a.day - b.day);
  }, [games, today]);
  // Felles skala for mini-grafene, så kortene kan sammenlignes.
  const weekMax = Math.max(1, ...thisWeek.flatMap((d) => Object.values(d.by)));

  return (
    <div className="page library-page">
      <header className="page-head">
        <h1>Library</h1>
        <span className="muted">{fmt(Date.now(), { weekday: 'short', day: 'numeric', month: 'short' })}</span>
      </header>

      <Kpis games={games} sessions={sessions} days={thisWeek} next={events.find((e) => e.kind === 'update')} />

      <div className="games compact">
        {rows.map(({ g, s }) => (
          <a key={g.id} className="game-row" href={`#/game/${g.id}`} style={{ '--accent': g.accent }}>
            <span className={g.focus ? 'game-thumb full' : 'game-thumb'}><img src={g.art} alt="" style={g.focus ? { objectPosition: g.focus, transformOrigin: g.focus } : undefined} /></span>
            <div className="game-info">
              <div className="game-meta">
                <span className="game-name" title={g.name}><span className="long">{g.name}</span><span className="short">{g.short || g.name}</span></span>
                <span className="muted">{s.last ? ago(s.last) : 'Not played yet'}</span>
              </div>
              <div className="game-meta">
                <span>{s.total ? <><b>{hours(s.total)}</b> played</> : <span className="muted">No sessions yet</span>}</span>
                <span className="muted week-txt">{s.week ? `${hours(s.week)} last 7 days` : ''}</span>
              </div>
              <div className="mini" title="This week">
                {thisWeek.map((d) => {
                  const ms = d.by[g.id] || 0;
                  return <i key={d.day} className={ms ? (d.now ? 'now' : '') : 'zero'} style={ms ? { height: `${Math.max(12, (ms / weekMax) * 100)}%` } : undefined} />;
                })}
              </div>
            </div>
          </a>
        ))}
      </div>

      <div className="lib-grid">
        <div className="span2"><Week games={games} sessions={sessions} days={thisWeek} /></div>
        <ComingUp games={games} events={events} />
        <Streaks games={games} sessions={sessions} />
        {sessions.length > 0 && <Records games={games} sessions={sessions} />}
        {sessions.length > 0 && <WrappedCard games={games} sessions={sessions} />}
      </div>
      <div className="library-cal">
        <Calendar games={games} sessions={sessions} notes={state.notes || {}} setNote={setNote} />
      </div>
    </div>
  );
}

/* ---------- tallrad øverst ---------- */

function Kpis({ games, sessions, days: d, next }) {
  const total = d.reduce((n, x) => n + x.ms, 0);
  const last = useMemo(() => week(sessions, Date.now(), -1), [sessions]);
  // Samme antall dager av forrige uke, så mandag ikke ser ut som et stort fall.
  const before = last.slice(0, d.filter((x) => !x.future).length).reduce((n, x) => n + x.ms, 0);
  const delta = before ? (total - before) / before : null;
  const best = useMemo(() => games
    .map((g) => ({ g, ...streak(sessions.filter((s) => s.game === g.id)) }))
    .sort((a, b) => b.current - a.current)[0], [games, sessions]);
  const year = new Date().getFullYear();
  const y = useMemo(() => wrapped(sessions, new Date(year, 0, 1).getTime(), new Date(year + 1, 0, 1).getTime()), [sessions, year]);
  const g = next && games.find((x) => x.id === next.game);
  const inDays = next ? Math.round((next.day - startOfDay(Date.now())) / DAY) : 0;

  return (
    <div className="statbar kpis">
      <div className="stat">
        <div className="stat-value">{hours(total)}</div>
        <div className="label">This week</div>
        {delta !== null && <span className={`chip ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(delta * 100))}% vs last week</span>}
      </div>
      <div className="stat">
        <div className="stat-value">{best?.current ? days(best.current) : '–'}</div>
        <div className="label">Current streak</div>
        {best?.current > 0 && <span className="chip">{best.g.name}</span>}
      </div>
      <div className="stat">
        <div className="stat-value">{hours(y.total)}</div>
        <div className="label">{year} so far</div>
        {y.daysPlayed > 0 && <span className="chip">{days(y.daysPlayed)} played</span>}
      </div>
      <div className="stat">
        <div className="stat-value">{next ? `${next.expected ? '~' : ''}${shortDate(next.day)}` : '–'}</div>
        <div className="label">Next update</div>
        {g && <span className="chip">{g.short || g.name} {next.version ?? ''} · {inDays === 0 ? 'today' : inDays === 1 ? 'tomorrow' : `in ${inDays} days`}</span>}
      </div>
    </div>
  );
}

/* ---------- kommende patcher og bannere ---------- */

function ComingUp({ games, events }) {
  const byId = Object.fromEntries(games.map((g) => [g.id, g]));
  const list = events.slice(0, 4);
  return (
    <section className="widget">
      <div className="w-head">Coming up</div>
      {!list.length && <div className="muted small">No updates scheduled.</div>}
      <div className="events">
        {list.map((e) => {
          const g = byId[e.game];
          const what = e.kind === 'phase2' ? `${g.short || g.name} phase 2 banners` : `${g.short || g.name} ${e.version ?? 'update'}`;
          return (
            <div key={e.game + e.kind + e.day} className={`event-row${e.expected ? ' expected' : ''}`} style={{ '--accent': g.accent }}
              title={e.expected ? 'Expected date' : undefined}>
              <span className="event-name">{what}</span>
              <span className="muted">{e.expected ? '~' : ''}{fmt(e.day, { weekday: 'short', day: 'numeric', month: 'short' })}{e.at && !e.expected ? ` · ${clock(e.at)}` : ''}</span>
            </div>
          );
        })}
      </div>
    </section>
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
  const today = startOfDay(Date.now());
  // De siste 7 dagene, eldst først; siste kolonne er i dag.
  const cols = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - 6 + i);
    return d.getTime();
  }), [today]);
  const rows = useMemo(() => games
    .map((g) => {
      const list = sessions.filter((s) => s.game === g.id);
      const played = daily(list);
      const st = streak(list);
      // Den pågående rekken slutter i dag, eller i går hvis du ikke har spilt ennå i dag.
      const end = st.playedToday ? 6 : 5;
      const cells = cols.map((day, i) => ({
        day,
        on: played.has(day),
        run: st.current > 0 && i <= end && i > end - st.current,
      }));
      return { g, ...st, cells, any: list.length > 0 };
    })
    .filter((r) => r.any)
    .sort((a, b) => b.current - a.current || b.best - a.best), [games, sessions, cols]);
  const top = rows.reduce((m, r) => (!m || r.best > m.best ? r : m), null);

  return (
    <section className="widget">
      <div className="w-head">Daily streak<span className="w-note">Last 7 days</span></div>
      {!rows.length ? (
        <div className="muted small">Play a game two days in a row to start a streak.</div>
      ) : (
        <>
          <div className="streak-grid streak-head">
            <span />
            {cols.map((d, i) => <span key={d} className={i === 6 ? 'now' : ''} title={i === 6 ? 'Today' : undefined}>{fmt(d, { weekday: 'narrow' })}</span>)}
            <span>Streak</span>
          </div>
          {rows.map((r) => (
            <a key={r.g.id} className="streak-grid streak-row" href={`#/game/${r.g.id}`} style={{ '--accent': r.g.accent }}
              title={r.current && !r.playedToday ? `${r.g.name} · play today to keep the streak` : r.g.name}>
              <span className="thumb"><img src={r.g.icon} alt="" /></span>
              {r.cells.map((c, i) => (
                <i key={c.day} className={[c.run ? 'run' : c.on ? 'on' : '', i === 6 ? 'now' : ''].join(' ')}
                  title={fmt(c.day, { weekday: 'short', day: 'numeric', month: 'short' })} />
              ))}
              <b className={r.current ? '' : 'muted'}>{r.current ? `${r.current}d` : '–'}</b>
            </a>
          ))}
          {top?.best > 0 && (
            <div className="kv streak-best"><span className="muted">Best streak</span><b>{days(top.best)} · {top.g.short || top.g.name}</b></div>
          )}
        </>
      )}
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
