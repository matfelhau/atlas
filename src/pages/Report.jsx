import { uiDate as fmt, shortGame } from '../labels.js';
import { useMemo } from 'react';
import { duration, hours } from '../time.js';
import { monthReport, sentences, monthRange, monthLabel, parseMonth, monthKey, shiftMonth } from '../report.js';
import StackChart, { Legend } from '../StackChart.jsx';


// Månedsrapport på tvers av spill. Rute: #/report eller #/report/2026-12
export default function Report({ state, month }) {
  const { games, sessions } = state;
  const now = Date.now();
  const cur = monthKey(now);
  const key = parseMonth(month) ? parseMonth(month).key : cur;
  const r = useMemo(() => monthReport(sessions, key, now), [sessions, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const range = useMemo(() => monthRange(sessions, now), [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const options = range.includes(key) ? range : [...range, key].sort();
  const byId = Object.fromEntries(games.map((g) => [g.id, g]));
  const names = Object.fromEntries(games.map((g) => [g.id, g.name]));
  const prev = shiftMonth(key, -1), next = shiftMonth(key, 1);
  const prevName = fmt(parseMonth(prev).from, { month: 'short' });

  const bars = r.perDay.map((d, i) => {
    const day = i + 1;
    return {
      key: d.day, ms: d.ms, by: d.by, ghost: d.prev || 0, tick: day === 1 || day % 5 === 0 ? String(day) : '',
      title: fmt(d.day, { weekday: 'short', day: 'numeric', month: 'short' }) + (d.prev ? ` · ${prevName}: ${duration(d.prev)}` : ''),
      now: key === cur && day === new Date(now).getDate(), future: d.day > now,
    };
  });
  const by = Object.fromEntries(r.byGame.map((b) => [b.game, b.ms]));

  return (
    <div className="page">
      <header className="page-head">
        <h1>{monthLabel(key)} report</h1>
        <span className="report-pick">
          <span className="seg small">
            {options.includes(prev) ? <a href={`#/insights/report/${prev}`} title="Previous month">‹</a> : <span className="off">‹</span>}
            {next <= cur ? <a href={`#/insights/report/${next}`} title="Next month">›</a> : <span className="off">›</span>}
          </span>
          <select className="btn" value={key} aria-label="Month" onChange={(e) => { location.hash = `#/insights/report/${e.target.value}`; }}>
            {[...options].reverse().map((k) => <option key={k} value={k}>{monthLabel(k)}</option>)}
          </select>
        </span>
      </header>

      {!r.total ? (
        <div className="empty">
          <div>No play time in {monthLabel(key)}</div>
          <div className="muted">{sessions.length ? 'Pick another month above.' : 'Play time is recorded automatically while Atlas runs in the tray.'}</div>
        </div>
      ) : (
        <>
          <section className="widget">
            <div className="statstrip">
              <div><div className="big">{hours(r.total)}</div><div className="label">Play time</div>
                {r.cmp && <span className={`chip ${r.cmp.delta >= 0 ? 'up' : 'down'}`}>{r.cmp.delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(r.cmp.delta * 100))}% vs {prevName}</span>}</div>
              <div><div className="big">{r.sessions}</div><div className="label">Sessions</div></div>
              <div><div className="big">{r.daysPlayed}</div><div className="label">Days played</div></div>
              <div><div className="big">{duration(r.longest.ms)}</div><div className="label">Longest session</div>
                <span className="chip" title={names[r.longest.game]}>{fmt(r.longest.start, { day: 'numeric', month: 'short' })}</span></div>
            </div>
          </section>

          <StackChart title="Hours per day" note={`Line: ${prevName} same day`} bars={bars} games={games} />
          <Legend games={games} by={by} />

          <div className="stats" style={{ marginTop: 16 }}>
            <aside className="side">
              <section className="widget">
                <div className="w-head">Games</div>
                <div className="shares">
                  {r.byGame.map((b) => {
                    const g = byId[b.game];
                    if (!g) return null;
                    return (
                      <a key={b.game} className="share-row" href={`#/game/${g.id}`} style={{ '--accent': g.accent }}>
                        <span className="thumb"><img src={g.icon} alt="" /></span>
                        <span className="share-name" title={g.name}>{shortGame(g)}<span className="meter"><i style={{ width: `${(b.ms / r.total) * 100}%` }} /></span></span>
                        <b>{hours(b.ms)}<span className="muted"> · {Math.round((b.ms / r.total) * 100)}%</span></b>
                      </a>
                    );
                  })}
                </div>
              </section>
            </aside>
            <section className="widget">
              <div className="w-head">In plain words</div>
              <ul className="report-text">{sentences(r, names).map((x) => <li key={x}>{x}</li>)}</ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
