import { uiDate } from '../labels.js';
import { useMemo } from 'react';
import { stats, duration, hours, HOUR } from '../time.js';
import UpdateDay from './UpdateDay.jsx';
import Livestream from './Livestream.jsx';
import { versionsFrom, versionTable, rhythm, firstWeekShare } from '../versions.js';

const day = (t) => uiDate(t, { day: 'numeric', month: 'short' });
const label = (v) => v.name || day(v.start);

// Versions-siden har visningene Timeline (spilletid per versjon), Update day (src/pages/UpdateDay.jsx) og Livestream (src/pages/Livestream.jsx).
// Timeline: spilletid per spillversjon og patch rhythm (dag 1 til slutten av versjonen).
export default function Versions({ game, sessions, view, mod, ticks, setTick, board, setBoard }) {
  if (view === 'livestream') return <Livestream game={game} boards={board} setBoard={setBoard} />;
  if (view === 'update') return <UpdateDay game={game} mod={mod} ticks={ticks} setTick={setTick} />;
  return <Timeline game={game} sessions={sessions} />;
}

function Timeline({ game, sessions }) {
  const list = useMemo(() => stats(sessions, game.id).list, [sessions, game.id]);
  const versions = useMemo(() => versionsFrom(game, Date.now()), [game]);
  const rows = useMemo(() => versionTable(list, versions), [list, versions]);
  const rh = useMemo(() => rhythm(list, versions, game.patches?.cycle || 42), [list, versions, game]);

  if (!versions.length || !list.length)
    return (
      <div className="empty">
        <div>{versions.length ? 'No sessions yet' : 'No version dates for this game'}</div>
        <div className="muted">{versions.length ? 'Play time per version appears once Atlas has recorded a session.' : 'Patch dates are needed to split play time by version.'}</div>
      </div>
    );

  const cur = rows.find((r) => r.now);
  const done = rows.filter((r) => !r.now && r.end !== null && r.ms);
  const top = Math.max(...rows.map((r) => r.ms), 1);
  return (
    <div className="versions">
      <div className="statbar">
        <div className="stat"><div className="stat-value">{cur ? hours(cur.ms) : '–'}</div><div className="label">{cur ? `${label(cur)} so far` : 'Current version'}</div></div>
        <div className="stat"><div className="stat-value">{done.length ? hours(done.reduce((n, r) => n + r.ms, 0) / done.length) : '–'}</div><div className="label">Avg per version</div></div>
        <div className="stat"><div className="stat-value">{rh.past ? `${Math.round(firstWeekShare(rh) * 100)}%` : '–'}</div><div className="label">In the first week</div></div>
        <div className="stat"><div className="stat-value">{cur ? `${cur.played} / ${cur.days}` : '–'}</div><div className="label">Days played now</div></div>
      </div>
      <Rhythm rh={rh} phase2={game.patches?.phase2} name={cur && label(cur)} />
      <section className="widget">
        <div className="w-head">Per version<span className="w-note">Since {day(versions[0].start)}</span></div>
        <div className="roster-wrap flat">
          <table className="roster">
            <thead><tr>
              <th>Version</th><th>Dates</th><th>Play time</th>
              <th className="num">Days played</th><th className="num">Avg session</th><th className="num">Share</th>
            </tr></thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.start}>
                  <td><b>{label(r)}</b>{r.now && <span className="vnow">Now</span>}</td>
                  <td className="muted">{day(r.start)}{r.end ? ` – ${day(r.end - 1)}` : ''}</td>
                  <td><span className="roster-cv vbar"><i style={{ width: `${(r.ms / top) * 100}%` }} /></span><b>{r.ms ? hours(r.ms) : '–'}</b></td>
                  <td className="num">{r.played} / {r.now ? r.elapsed : r.days}</td>
                  <td className="num">{r.sessions ? duration(r.avg) : '–'}</td>
                  <td className="num">{r.ms ? `${Math.round(r.share * 100)}%` : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// Statisk SVG (som StackChart): søyler = snitt av tidligere versjoner, uthevet = inneværende versjon så langt.
function Rhythm({ rh, phase2, name }) {
  const W = 1000, H = 180, pad = 22, bw = W / rh.len;
  const top = Math.max(HOUR / 2, ...rh.avg, ...rh.current.filter((v) => v !== null));
  const y = (ms) => (ms / top) * (H - pad);
  return (
    <section className="widget">
      <div className="w-head">
        Patch rhythm
        <span className="w-note">
          <i className="dot" style={{ background: 'var(--accent)' }} />{name || 'Current'}
          <i className="dot dim" />Average per day{rh.past ? ` (${rh.past} past)` : ''}
        </span>
      </div>
      <svg className="rhythm" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Average play time per version day">
        {[1, 0.5].map((g) => <line key={g} x1="0" x2={W} y1={H - pad - y(top * g)} y2={H - pad - y(top * g)} className="grid" />)}
        {rh.avg.map((ms, d) => <rect key={d} x={d * bw + 2} width={bw - 4} y={H - pad - y(ms)} height={Math.max(ms ? 1 : 0, y(ms))} className="avg" />)}
        {rh.current.map((ms, d) => ms ? <rect key={d} x={d * bw + 2} width={bw - 4} y={H - pad - y(ms)} height={Math.max(1, y(ms))} className="cur" /> : null)}
        {phase2 < rh.len && <line x1={phase2 * bw} x2={phase2 * bw} y1="0" y2={H - pad} className="p2" />}
      </svg>
      <div className="rhythm-axis">
        <span>Day 1</span>{phase2 < rh.len && <span style={{ left: `${(phase2 / rh.len) * 100}%` }}>Phase 2</span>}<span className="end">{rh.len}</span>
      </div>
    </section>
  );
}
