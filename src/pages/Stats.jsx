import { restDays } from '../breaks.js';
import { uiDate, countOf } from '../labels.js';
import { useMemo, useState } from 'react';
import {
  PERIODS, buckets, summary, streak, niceMax, groupByDay, dayBlocks, activeDays, cumulative,
  duration, hours, playedLast, ago, clock, startOfDay, getDayStart, playDay, timelineTicks, DAY, HOUR,
} from '../time.js';
import { mix } from '../mix.js';
import WhenYouPlay from '../WhenYouPlay.jsx';

const LABEL = { '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days', '1y': 'Last 12 months', all: 'All time' };
const dayTitle = (t, today = startOfDay(Date.now())) => {
  const d = Math.round((today - t) / DAY);
  return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : uiDate(t, { weekday: 'short', day: 'numeric', month: 'short' });
};

export default function Stats({ breaks, game, mod, list, owned }) {
  const [period, setPeriod] = useState('30d');
  const rollover = getDayStart();
  const bars = useMemo(() => buckets(list, period), [list, period, rollover]);
  const sum = useMemo(() => summary(list, period, bars), [list, period, bars]);

  if (!list.length)
    return (
      <div className="empty">
        <div>No sessions yet</div>
        <div className="muted">Play time is recorded automatically while Atlas runs in the tray.</div>
      </div>
    );

  return (
    <div className="stats">
      <aside className="side">
        <AllTime breaks={breaks} list={list} from={period === 'all' ? 0 : sum.from} />
        <WhenYouPlay sessions={list} from={period === 'all' ? 0 : sum.from} />
        <HowYouPlay list={list} />
        {mod && <Roster gameId={game.id} mod={mod} owned={owned} />}
      </aside>
      <div className="feed">
        <Summary list={list} period={period} setPeriod={setPeriod} bars={bars} sum={sum} />
        <Chart bars={bars} period={period} />
        <Sessions list={list} from={sum.from} to={bars.at(-1).to} rollover={rollover} />
      </div>
    </div>
  );
}

/* ---------- venstre kolonne ---------- */

export function AllTime({ breaks, list, from }) {
  const all = useMemo(() => cumulative(list), [list]);
  const total = all.length ? all[all.length - 1].v : 0;
  const first = Math.min(...list.map((s) => s.start));
  // Grafen følger valgt periode (7D/30D/90D/All): kurven starter på totalen før perioden.
  const k = Math.max(0, all.findIndex((p) => p.t > from));
  const pts = all.slice(k);
  const base = all[k - 1]?.v ?? 0;
  const before = (i) => all[k + i - 1]?.v ?? 0;
  const W = 260, H = 84;
  const span = Math.max(total - base, 1);
  // Kurven sier noe først med spill på minst to dager; før det blir den en flat blokk eller et tomt felt.
  const curve = pts.filter((p, i) => p.v > before(i)).length > 1;
  const xy = pts.map((p, i) => [(i / Math.max(1, pts.length - 1)) * W, H - 4 - ((p.v - base) / span) * (H - 10)]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  // Hover viser dagen under musa: dato, total så langt og hva som ble spilt den dagen.
  const [hover, setHover] = useState(null);
  const h = hover !== null ? pts[hover] : null;
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1)))));
  };

  return (
    <section className="widget">
      <div className="w-head">All time</div>
      {/* Ved hover viser tallet og linjen under den dagen musa står på. */}
      <div className="alltime">
        <div className="big">{hours(h ? h.v : total)}</div>
        <div className="muted small">
          {h
            ? <><b className="hl">{dayTitle(startOfDay(h.t - 1))}</b> · {h.v > before(hover) ? `${duration(h.v - before(hover))} played` : 'No play'}</>
            : <>{countOf(list.length, 'session')} · since {uiDate(first, { month: 'short', year: 'numeric' })}</>}
        </div>
      </div>
      <div className="gains">
        <span>Last 30d <b>{hours(playedLast(list, 30))}</b></span>
        <span>Last 7d <b>{hours(playedLast(list, 7))}</b></span>
      </div>
      {curve ? (
        <div className="area-wrap" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
          <svg className="area" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
            <defs>
              <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--accent)" stopOpacity=".35" />
                <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${line}L${W},${H}L0,${H}Z`} fill="url(#fill)" />
            <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          {h && (
            <>
              <span className="area-after" style={{ left: `${(xy[hover][0] / W) * 100}%` }} />
              <span className="area-guide" style={{ left: `${(xy[hover][0] / W) * 100}%` }} />
              <span className="area-dot" style={{ left: `${(xy[hover][0] / W) * 100}%`, top: `${(xy[hover][1] / H) * 100}%` }} />
            </>
          )}
        </div>
      ) : <p className="muted small area-empty">The graph starts after your second day of play.</p>}
      <Streak breaks={breaks} list={list} />
      <div className="kv">
        <span className="muted">Avg session</span><b>{duration(list.reduce((n, s) => n + s.end - s.start, 0) / list.length)}</b>
      </div>
    </section>
  );
}

function Streak({ breaks, list }) {
  const st = streak(list, Date.now(), restDays(breaks, list[0]?.game));
  const d = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
  return (
    <div className="kv">
      <span className="muted">Daily streak</span>
      <b>{st.current ? d(st.current) : '–'}<span className="muted"> · best {d(st.best)}</span></b>
    </div>
  );
}

// Fordeling av korte/vanlige/lange økter siste 12 uker (logikk i src/mix.js).
function HowYouPlay({ list }) {
  const m = useMemo(() => mix(list), [list]);
  if (!m.total) return null;
  const parts = [['short', 'Check-ins', 'under 20m'], ['normal', 'Normal', '20m–1h 30m'], ['long', 'Deep dives', 'over 1h 30m']];
  return (
    <section className="widget">
      <div className="w-head">How you play <span className="w-note">{m.trend && m.trend !== 'Steady' ? m.trend : 'Last 12 weeks'}</span></div>
      <div className="mixbar">
        {parts.map(([k, t]) => m[k] > 0 && <i key={k} className={`mix-${k}`} style={{ flex: m[k] }} title={`${t} · ${countOf(m.n[k], 'session')}`} />)}
      </div>
      <div className="mixkey">
        {parts.map(([k, t, d]) => (
          <div key={k} className="kv-row"><span className="muted"><i className={`mix-dot mix-${k}`} />{t} · {d}</span><b>{Math.round(m[k] * 100)}%</b></div>
        ))}
      </div>
      <div className="kv"><span className="muted">Median session</span><b>{duration(m.median)}</b></div>
    </section>
  );
}

// Karakterer per element for spill med en karaktermodul (src/games/). Uten elementer vises bare totalen.
function Roster({ gameId, mod, owned }) {
  const { characters, elements = [], elementIcon = () => null, tone = {} } = mod;
  const have = new Set(owned);
  const rows = elements.map(([e]) => {
    const all = characters.filter((c) => c.element === e);
    return { e, n: all.filter((c) => have.has(c.id)).length, of: all.length };
  });
  return (
    <section className="widget">
      <a className="w-head link" href={`#/game/${gameId}/characters`}>
        Characters <span className="w-note">{have.size} / {characters.length} ›</span>
      </a>
      <div className="roster">
        {rows.map((r) => (
          <div key={r.e} className="roster-row">
            <img src={elementIcon(r.e)} alt="" />
            <span>{r.e}</span>
            <span className="meter"><i style={{ width: `${r.of ? (r.n / r.of) * 100 : 0}%`, background: tone[r.e] }} /></span>
            <b>{r.n}<span className="muted">/{r.of}</span></b>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- hovedkolonne ---------- */

function Gauge({ value }) {
  const r = 42, c = Math.PI * r;
  return (
    <svg className="gauge" viewBox="0 0 100 58">
      <path d="M8,50 A42,42 0 0 1 92,50" fill="none" stroke="var(--line)" strokeWidth="8" strokeLinecap="round" />
      <path d="M8,50 A42,42 0 0 1 92,50" fill="none" stroke="var(--accent)" strokeWidth="8" strokeLinecap="round"
        strokeDasharray={`${Math.max(0.001, value) * c} ${c}`} />
    </svg>
  );
}

function Summary({ list, period, setPeriod, bars, sum }) {
  const to = bars.at(-1).to;
  const span = period === '7d' || period === '30d' ? bars.length : Math.max(1, Math.round((startOfToday() + DAY - sum.from) / DAY));
  const played = activeDays(list, sum.from, to);
  const ratio = Math.min(1, played / span);
  const longest = list.reduce((best, s) => {
    const start = Math.max(s.start, sum.from), end = Math.min(s.end, to);
    return end - start > best.end - best.start ? { start, end } : best;
  }, { start: 0, end: 0 });
  const delta = sum.previous ? (sum.total - sum.previous) / sum.previous : null;

  return (
    <section className="widget summary">
      <div className="w-head">
        {LABEL[period]}
        <div className="seg small">
          {PERIODS.map(([k, t]) => <button key={k} className={period === k ? 'on' : ''} onClick={() => setPeriod(k)}>{t}</button>)}
        </div>
      </div>
      <div className="sum-grid">
        <div className="sum-gauge">
          <Gauge value={ratio} />
          <div className="gauge-text"><b>{Math.round(ratio * 100)}%</b><span className="label">Days played</span></div>
          <div className="muted small center">{played} of {span} days</div>
        </div>
        <div className="sum-cell">
          <div className="big">{hours(sum.total)}</div>
          <div className="label">Play time</div>
          {delta !== null && Number.isFinite(delta) && (
            <span className={`chip ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(delta * 100))}% vs previous</span>
          )}
          {sum.previous === 0 && sum.total > 0 && <span className="chip up">New this period</span>}
        </div>
        <div className="sum-cell">
          <div className="big">{played ? hours(sum.total / played) : '–'}</div>
          <div className="label">Per day played</div>
          <span className="chip">{countOf(sum.sessions, 'session')}</span>
        </div>
        <div className="sum-cell">
          <div className="big">{longest.end ? duration(longest.end - longest.start) : '–'}</div>
          <div className="label">Longest session</div>
          {longest.end > 0 && <span className="chip">{dayTitle(playDay(longest.start), playDay(Date.now()))}</span>}
        </div>
      </div>
    </section>
  );
}

const axis = (ms) => (ms >= HOUR ? `${+(ms / HOUR).toFixed(1)}h` : `${Math.round(ms / 60_000)}m`);
const startOfToday = () => new Date().setHours(0, 0, 0, 0);

function Chart({ bars, period }) {
  const [hover, setHover] = useState(null);
  const top = niceMax(Math.max(...bars.map((b) => b.ms), HOUR / 2));
  const grid = [1, 0.5];
  const h = hover !== null ? bars[hover] : null;

  return (
    <section className="widget">
      <div className="w-head">
        {period === '90d' ? 'Per week' : period === 'all' || period === '1y' ? 'Per month' : 'Per day'}
        <span className="w-note">{h ? `${h.title} · ${h.ms ? duration(h.ms) : 'No play'}` : ''}</span>
      </div>
      <div className="chart2">
        <div className="y">
          {grid.map((g) => <span key={g} style={{ bottom: `${g * 100}%` }}>{axis(top * g)}</span>)}
        </div>
        <div className="plot" onMouseLeave={() => setHover(null)}>
          {grid.map((g) => <div key={g} className="gridline" style={{ bottom: `${g * 100}%` }} />)}
          {bars.map((b, i) => (
            <div key={b.from} className={`col${hover === i ? ' hover' : ''}${b.now ? ' now' : ''}`} onMouseEnter={() => setHover(i)}>
              <div className={b.ms ? 'b' : 'b none'} style={{ height: b.ms ? `${Math.max(2, (b.ms / top) * 100)}%` : undefined }} />
              <span className="tick">{b.tick}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Sessions({ list, from, to, rollover }) {
  const [shown, setShown] = useState(7);
  const [hover, setHover] = useState(null);
  const groups = useMemo(() => groupByDay(list, from, to), [list, from, to, rollover]);
  const rows = groups.slice(0, shown);
  const ticks = timelineTicks(rows.map(g => g.day));
  const today = playDay(Date.now());
  return (
    <section className="widget">
      <div className="w-head">
        Sessions
        <span className="w-note">{hover ? `${clock(hover.start)} – ${clock(hover.end)} · ${duration(hover.end - hover.start)}` : ticks[0] === '0%' ? 'Share of play day' : 'Time of day'}</span>
      </div>
      {rows.map((g) => (
        <div key={g.day} className="tl">
          <span className="tl-day">
            <b>{dayTitle(g.day, today)}</b>
            <span>{g.items.length} {g.items.length === 1 ? 'session' : 'sessions'}</span>
          </span>
          <span className="tl-track" onMouseLeave={() => setHover(null)}>
            {[6, 12, 18].map((h) => <span key={h} className="tl-grid" style={{ left: `${(h / 24) * 100}%` }} />)}
            {dayBlocks(g.day, g.items).map(({ s, left, width }) => (
              <i key={s.start} className={hover === s ? 'on' : ''} onMouseEnter={() => setHover(s)}
                style={{ left: `${left * 100}%`, width: `max(4px, ${width * 100}%)` }} />
            ))}
          </span>
          <b className="tl-total">{duration(g.ms)}</b>
        </div>
      ))}
      <div className="tl tl-axis">
        <span />
        <span className="tl-ticks">{ticks.map((t, i) => <span key={i} style={{ left: `${i * 25}%` }}>{t}</span>)}</span>
        <span />
      </div>
      {groups.length > shown && (
        <button className="btn block more" onClick={() => setShown(shown + 14)}>Show more</button>
      )}
    </section>
  );
}
