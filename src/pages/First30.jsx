import { useState } from 'react';
import { ahead, curve, defaultGame, firstDay, milestones, summary } from '../first30.js';
import { hours, niceMax, HOUR } from '../time.js';
import { insightsHref } from '../nav.js';
import { chartKey } from '../a11y.js';
import { useColourBlind } from '../a11yContext.js';
import { Legend } from '../StackChart.jsx';
import { uiDate } from '../labels.js';

const W = 300, H = 120, DAYS = 30;
const TICKS = [1, 10, 20, 30];
const dateLabel = (t) => uiDate(t, { day: 'numeric', month: 'short', year: 'numeric' });

// Chip under "Total so far": plain, because Atlas does not judge the pace.
export function aheadChip(a) {
  if (!a) return null;
  if (Math.abs(a.diff) < 60_000) return `Same as ${a.game.name}`;
  return `${hours(Math.abs(a.diff))} ${a.diff > 0 ? 'ahead of' : 'behind'} ${a.game.name}`;
}

// Resolves the chosen game: a typed id without sessions or an unknown id falls back to the default game.
export function pickGame(sessions, games, param) {
  const withPlay = games.filter((g) => firstDay(sessions, g.id) !== null);
  return withPlay.find((g) => g.id === param) || withPlay.find((g) => g.id === defaultGame(sessions, games)) || null;
}

// Presentational view: everything is derived from props, so it renders without a browser.
export function First30View({ sessions, games, gameId, now, onPick = () => {}, colourBlind = 'off' }) {
  const [hover, setHover] = useState(null);
  const withPlay = games.filter((g) => firstDay(sessions, g.id) !== null);
  const game = withPlay.find((g) => g.id === gameId);
  if (!game) {
    return (
      <div className="empty">
        <span>No play time yet.</span>
        <span className="muted">Play a tracked game and its first 30 days show up here.</span>
      </div>
    );
  }
  const key = chartKey(games, colourBlind);
  const s = summary(sessions, game.id, now);
  const mine = curve(sessions, game.id, now);
  const others = withPlay.filter((g) => g.id !== game.id).map((g) => ({ game: g, pts: curve(sessions, g.id, now) }));
  const a = ahead(sessions, games, game.id, now);
  const ms = milestones(sessions, game.id, now);
  const top = niceMax(Math.max(HOUR / 2, ...mine.map((p) => p.ms), ...others.flatMap((o) => o.pts.map((p) => p.ms))));
  const xy = (p) => `${(((p.day - 1) / (DAYS - 1)) * W).toFixed(1)},${(H - (p.ms / top) * H).toFixed(1)}`;
  const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${xy(p)}`).join('');
  const h = hover !== null ? mine[Math.min(hover, mine.length) - 1] : null;
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.max(1, Math.min(DAYS, Math.round(((e.clientX - r.left) / r.width) * (DAYS - 1)) + 1)));
  };
  const first = dateLabel(firstDay(sessions, game.id));
  const by = Object.fromEntries([[game.id, mine[mine.length - 1].ms], ...others.map((o) => [o.game.id, o.pts[o.pts.length - 1].ms])]);
  const dayDone = s.day >= DAYS;
  const gapChip = s.longestGap === 0 ? <span className="chip up">No gaps</span> : <span className="chip">Longest gap {s.longestGap} days</span>;

  return (
    <>
      <p className="muted">{s.done ? 'First 30 days complete.' : `Day ${s.day} of 30.`} First tracked session {first}.</p>
      <div className="f30-pick">
        {withPlay.map((g) => <button key={g.id} className={`chip${g.id === game.id ? ' on' : ''}`} onClick={() => onPick(g.id)}>{g.name}</button>)}
      </div>
      <div className="statbar kpis">
        <div className="stat"><div className="big">{hours(s.total)}</div><div className="label">Total so far</div>{a && <span className="chip">{aheadChip(a)}</span>}</div>
        <div className="stat"><div className="big">{hours(s.perDay)}</div><div className="label">Per day</div></div>
        <div className="stat"><div className="big">{s.played} of {s.day}</div><div className="label">Days played</div>{gapChip}</div>
        <div className="stat">
          <div className="big">{s.pace === null ? <span className="muted">Unknown</span> : dayDone ? hours(s.pace) : `About ${hours(s.pace)}`}</div>
          <div className="label">{dayDone ? 'Day 30 total' : 'Pace to day 30'}</div>
          {s.pace === null && <span className="chip">Needs 7 days</span>}
        </div>
      </div>
      <div className="f30">
        <section className="widget">
          <div className="w-head">Hours since first tracked session<span className="w-note">{h ? `Day ${h.day} · ${hours(h.ms)}` : game.name}</span></div>
          <div className="area-wrap f30-chart" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
            <svg className="area" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
              {others.map((o) => o.pts.length > 1 && <path key={o.game.id} d={path(o.pts)} fill="none" stroke={key[o.game.id].color} strokeWidth="1" opacity="0.5" vectorEffect="non-scaling-stroke" />)}
              {mine.length > 1 && <path d={path(mine)} fill="none" stroke={key[game.id].color} strokeWidth="2" vectorEffect="non-scaling-stroke" />}
            </svg>
            {h && <>
              <span className="area-guide" style={{ left: `${((h.day - 1) / (DAYS - 1)) * 100}%` }} />
              <span className="area-dot" style={{ left: `${((h.day - 1) / (DAYS - 1)) * 100}%`, top: `${(1 - h.ms / top) * 100}%`, background: key[game.id].color }} />
            </>}
          </div>
          <div className="muted small" style={{ position: 'relative', height: 16 }}>
            {TICKS.map((d) => <span key={d} style={{ position: 'absolute', whiteSpace: 'nowrap', left: `${((d - 1) / (DAYS - 1)) * 100}%`, transform: d === 1 ? 'none' : d === DAYS ? 'translateX(-100%)' : 'translateX(-50%)' }}>Day {d}</span>)}
          </div>
          <Legend games={withPlay} by={by} />
        </section>
        <section className="widget">
          <div className="w-head">Milestones</div>
          {ms.map((m) => (
            <div key={m.id} className="kv-row">
              <span>{m.label}</span>
              {m.day === null ? <span className="muted">Not yet</span> : <span className="chip up">Day {m.day}</span>}
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

export default function First30({ state, param }) {
  const colourBlind = useColourBlind();
  const game = pickGame(state.sessions, state.games, param);
  return <First30View sessions={state.sessions} games={state.games} gameId={game?.id} now={Date.now()} colourBlind={colourBlind} onPick={(id) => { window.location.hash = insightsHref('first30', id); }} />;
}
