import { restDays } from '../breaks.js';
import { uiDate } from '../labels.js';
import { useMemo, useState } from 'react';
import {
  PERIODS, buckets, summary, streak, rhythm, niceMax, groupByDay, dayBlocks, activeDays, cumulative,
  duration, hours, playedLast, ago, clock, startOfDay, DAY, HOUR,
} from '../time.js';
import { mix } from '../mix.js';

const LABEL = { '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days', all: 'All time' };
const FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayTitle = (t) => {
  const d = Math.round((new Date().setHours(0, 0, 0, 0) - t) / DAY);
  return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : uiDate(t, { weekday: 'short', day: 'numeric', month: 'short' });
};

export default function Stats({ breaks, game, mod, list, owned }) {
  const [period, setPeriod] = useState('30d');
  const bars = useMemo(() => buckets(list, period), [list, period]);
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
        <Rhythm list={list} from={period === 'all' ? 0 : sum.from} />
        <HowYouPlay list={list} />
        {mod && <Roster gameId={game.id} mod={mod} owned={owned} />}
      </aside>
      <div className="feed">
        <Summary list={list} period={period} setPeriod={setPeriod} bars={bars} sum={sum} />
        <Chart bars={bars} period={period} />
        <Sessions list={list.filter((s) => s.end > sum.from)} />
      </div>
    </div>
  );
}

/* ---------- venstre kolonne ---------- */

function AllTime({ breaks, list, from }) {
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
            : <>{list.length} sessions · since {uiDate(first, { month: 'short', year: 'numeric' })}</>}
        </div>
      </div>
      <div className="gains">
        <span>Last 30d <b>{hours(playedLast(list, 30))}</b></span>
        <span>Last 7d <b>{hours(playedLast(list, 7))}</b></span>
      </div>
      <div className="area-wrap" onMouseMove={xy.length > 1 ? onMove : undefined} onMouseLeave={() => setHover(null)}>
        <svg className="area" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity=".35" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {xy.length > 1 && <path d={`${line}L${W},${H}L0,${H}Z`} fill="url(#fill)" />}
          {xy.length > 1 && <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
        </svg>
        {h && (
          <>
            <span className="area-after" style={{ left: `${(xy[hover][0] / W) * 100}%` }} />
            <span className="area-guide" style={{ left: `${(xy[hover][0] / W) * 100}%` }} />
            <span className="area-dot" style={{ left: `${(xy[hover][0] / W) * 100}%`, top: `${(xy[hover][1] / H) * 100}%` }} />
          </>
        )}
      </div>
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

function Rhythm({ list, from }) {
  const grid = useMemo(() => rhythm(list, from), [list, from]);
  const [hover, setHover] = useState(null);
  const max = Math.max(...grid.flat(), 1);
  // Mest aktive ukedag og 3-timers vindu
  const days = grid.map((r) => r.reduce((a, b) => a + b, 0));
  const topDay = days.indexOf(Math.max(...days));
  const hourSum = Array.from({ length: 24 }, (_, h) => grid.reduce((n, r) => n + r[h] + r[(h + 1) % 24] + r[(h + 2) % 24], 0));
  const topHour = hourSum.indexOf(Math.max(...hourSum));
  const pad = (h) => String(h % 24).padStart(2, '0');

  return (
    <section className="widget">
      <div className="w-head">
        When you play
        <span className="w-note">
          {hover ? `${WEEK[hover[0]]} ${pad(hover[1])}–${pad(hover[1] + 1)} · ${grid[hover[0]][hover[1]] ? `${duration(grid[hover[0]][hover[1]])} played` : 'No play'}` : `Mostly ${FULL[topDay]}s, ${pad(topHour)}–${pad(topHour + 3)}`}
        </span>
      </div>
      <div className="heat" onMouseLeave={() => setHover(null)}>
        {grid.map((row, d) => (
          <div key={d} className="heat-row">
            <span className={`heat-day${hover?.[0] === d ? ' hl' : ''}`}>{WEEK[d][0]}</span>
            {row.map((v, h) => {
              const at = hover?.[0] === d && hover?.[1] === h;
              const cross = !at && (hover?.[0] === d || hover?.[1] === h);
              return (
                <i key={h} onMouseEnter={() => setHover([d, h])}
                  style={{ opacity: v && !at ? 0.18 + 0.82 * Math.sqrt(v / max) : undefined }}
                  className={[v && 'on', at && 'at', cross && 'cross'].filter(Boolean).join(' ')} />
              );
            })}
          </div>
        ))}
        <div className="heat-row heat-axis"><span className="heat-day" />{[0, 6, 12, 18].map((h) => <span key={h}>{pad(h)}</span>)}</div>
      </div>
    </section>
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
        {parts.map(([k, t]) => m[k] > 0 && <i key={k} className={`mix-${k}`} style={{ flex: m[k] }} title={`${t} · ${m.n[k]} sessions`} />)}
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
  const to = Math.min(bars[bars.length - 1].to, Date.now());
  const span = Math.max(1, Math.round((startOfToday() + DAY - sum.from) / DAY));
  const played = activeDays(list, sum.from, to);
  const ratio = Math.min(1, played / span);
  const inPeriod = list.filter((s) => s.end > sum.from);
  const longest = inPeriod.reduce((m, s) => (s.end - s.start > m.end - m.start ? s : m), inPeriod[0] || { start: 0, end: 0 });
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
          <span className="chip">{sum.sessions} sessions</span>
        </div>
        <div className="sum-cell">
          <div className="big">{longest.end ? duration(longest.end - longest.start) : '–'}</div>
          <div className="label">Longest session</div>
          {longest.end > 0 && <span className="chip">{dayTitle(new Date(longest.start).setHours(0, 0, 0, 0))}</span>}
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
        {period === '90d' ? 'Per week' : period === 'all' ? 'Per month' : 'Per day'}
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

function Sessions({ list }) {
  const [shown, setShown] = useState(7);
  const [hover, setHover] = useState(null);
  const groups = useMemo(() => groupByDay(list), [list]);
  return (
    <section className="widget">
      <div className="w-head">
        Sessions
        <span className="w-note">{hover ? `${clock(hover.start)} – ${clock(hover.end)} · ${duration(hover.end - hover.start)}` : 'Time of day'}</span>
      </div>
      {groups.slice(0, shown).map((g) => (
        <div key={g.day} className="tl">
          <span className="tl-day">
            <b>{dayTitle(g.day)}</b>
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
        <span className="tl-ticks">{['00', '06', '12', '18', '24'].map((t, i) => <span key={t} style={{ left: `${i * 25}%` }}>{t}</span>)}</span>
        <span />
      </div>
      {groups.length > shown && (
        <button className="btn block more" onClick={() => setShown(shown + 14)}>Show more</button>
      )}
    </section>
  );
}
