import { useMemo } from 'react';
import { wrapped, daily, hours, duration, clock } from '../time.js';
import StackChart from '../StackChart.jsx';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
const fmt = (t, o) => new Date(t).toLocaleDateString('en-GB', o);
const pad = (h) => String(h % 24).padStart(2, '0');
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

// Oppsummering av et år eller en måned. Rute: #/wrapped/2026 eller #/wrapped/2026-12
export default function Wrapped({ state, period }) {
  const { games, sessions } = state;
  const now = new Date();
  const [y, m] = (period || String(now.getFullYear())).split('-').map(Number);
  const year = Number.isFinite(y) ? y : now.getFullYear();
  const month = m >= 1 && m <= 12 ? m - 1 : null;
  const from = new Date(year, month ?? 0, 1).getTime();
  const to = month === null ? new Date(year + 1, 0, 1).getTime() : new Date(year, month + 1, 1).getTime();
  const prevFrom = month === null ? new Date(year - 1, 0, 1).getTime() : new Date(year, month - 1, 1).getTime();

  const w = useMemo(() => wrapped(sessions, from, to), [sessions, from, to]);
  const prev = useMemo(() => wrapped(sessions, prevFrom, from), [sessions, prevFrom, from]);
  const byId = Object.fromEntries(games.map((g) => [g.id, g]));

  const firstYear = sessions.length ? new Date(Math.min(...sessions.map((s) => s.start))).getFullYear() : now.getFullYear();
  const years = [];
  for (let i = Math.max(firstYear, now.getFullYear() - 4); i <= now.getFullYear(); i++) years.push(i);
  const months = MONTHS.map((name, i) => ({ name, i, open: new Date(year, i, 1) <= now }));

  const bars = useMemo(() => {
    const out = [];
    if (month === null) {
      for (let i = 0; i < 12; i++) {
        const f = new Date(year, i, 1).getTime(), t = new Date(year, i + 1, 1).getTime();
        const x = wrapped(sessions, f, t);
        out.push({ key: i, ms: x.total, by: Object.fromEntries(x.byGame.map((b) => [b.game, b.ms])), tick: MONTHS[i],
          title: fmt(f, { month: 'long', year: 'numeric' }), now: i === now.getMonth() && year === now.getFullYear(), future: f > Date.now() });
      }
    } else {
      const d = daily(sessions);
      for (let t = new Date(from); t.getTime() < to; t.setDate(t.getDate() + 1)) {
        const v = d.get(t.getTime()) || { ms: 0, by: {} };
        const day = t.getDate();
        out.push({ key: t.getTime(), ms: v.ms, by: v.by, tick: day === 1 || day % 5 === 0 ? String(day) : '',
          title: fmt(t, { weekday: 'short', day: 'numeric', month: 'short' }), now: t.getTime() === new Date().setHours(0, 0, 0, 0), future: t.getTime() > Date.now() });
      }
    }
    return out;
  }, [sessions, year, month, from, to]);

  const label = month === null ? String(year) : fmt(from, { month: 'long', year: 'numeric' });
  // Sammenlign bare når perioden er over; en halv måned mot en hel gir et misvisende fall.
  const delta = prev.total && to <= Date.now() ? (w.total - prev.total) / prev.total : null;
  const top = w.byGame[0] && byId[w.byGame[0].game];

  return (
    <div className="page wrapped">
      <header className="page-head">
        <h1>{label} Wrapped</h1>
        <span className="wrapped-pick">
          {years.length > 1 && (
            <span className="seg small">
              {years.map((i) => <a key={i} className={i === year && month === null ? 'on' : ''} href={`#/insights/wrapped/${i}`}>{i}</a>)}
            </span>
          )}
          <span className="seg small">
            <a className={month === null ? 'on' : ''} href={`#/insights/wrapped/${year}`}>Year</a>
            {months.map((x) => x.open
              ? <a key={x.i} className={month === x.i ? 'on' : ''} href={`#/insights/wrapped/${year}-${pad(x.i + 1)}`}>{x.name}</a>
              : <span key={x.i} className="off">{x.name}</span>)}
          </span>
        </span>
      </header>

      {!w.total ? (
        <div className="empty">
          <div>No play time in {label}</div>
          <div className="muted">{sessions.length ? 'Pick another period above.' : 'Play time is recorded automatically while Atlas runs in the tray.'}</div>
        </div>
      ) : (
        <>
          <section className="widget wrapped-hero" style={{ '--accent': top?.accent }}>
            {top && <img src={top.art} alt="" className={top.focus ? 'art-full' : undefined} style={top.focus ? { objectPosition: top.focus, transformOrigin: top.focus } : undefined} />}
            <div className="hero-grid">
              <div>
                <div className="big">{hours(w.total)}</div>
                <div className="label">Play time</div>
                {delta !== null && (
                  <span className={`chip ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(delta * 100))}% vs {month === null ? year - 1 : fmt(prevFrom, { month: 'short' })}</span>
                )}
              </div>
              <div>
                <div className="big">{w.daysPlayed}</div>
                <div className="label">Days played</div>
              </div>
              <div>
                <div className="big">{w.sessions}</div>
                <div className="label">Sessions</div>
              </div>
              <div>
                <div className="big">{days(w.streak)}</div>
                <div className="label">Longest streak</div>
              </div>
            </div>
          </section>

          <div className="stats">
            <aside className="side">
              <section className="widget">
                <div className="w-head">Games</div>
                <div className="shares">
                  {w.byGame.map((b) => {
                    const g = byId[b.game];
                    if (!g) return null;
                    return (
                      <a key={b.game} className="share-row" href={`#/game/${g.id}`} style={{ '--accent': g.accent }}>
                        <span className="thumb"><img src={g.icon} alt="" /></span>
                        <span className="share-name">{g.name}<span className="meter"><i style={{ width: `${(b.ms / w.total) * 100}%` }} /></span></span>
                        <b>{hours(b.ms)}<span className="muted"> · {Math.round((b.ms / w.total) * 100)}%</span></b>
                      </a>
                    );
                  })}
                </div>
              </section>
              <section className="widget">
                <div className="w-head">Highlights</div>
                <div className="recs">
                  <div>
                    <div className="big">{hours(w.bestDay.ms)}</div>
                    <div className="label">Best day</div>
                    <span className="chip">{fmt(w.bestDay.day, { day: 'numeric', month: 'short' })}</span>
                  </div>
                  <div>
                    <div className="big">{duration(w.longest.end - w.longest.start)}</div>
                    <div className="label">Longest session</div>
                    <span className="chip" title={byId[w.longest.game]?.name}>{fmt(w.longest.start, { day: 'numeric', month: 'short' })}</span>
                  </div>
                  <div>
                    <div className="big small-big">{FULL[w.topWeekday]}</div>
                    <div className="label">Favourite day</div>
                  </div>
                  <div>
                    <div className="big small-big">{pad(w.topHour)}–{pad(w.topHour + 1)}</div>
                    <div className="label">Favourite hour</div>
                  </div>
                </div>
                <div className="kv">
                  <span className="muted">First session</span>
                  <b>{fmt(w.first, { day: 'numeric', month: 'short' })} · {clock(w.first)}</b>
                </div>
              </section>
            </aside>
            <div className="feed">
              <StackChart title={month === null ? 'Month by month' : 'Day by day'} bars={bars} games={games} height={230} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
