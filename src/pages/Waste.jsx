import { useMemo, useState } from 'react';
import { niceMax, HOUR } from '../time.js';
import { lostByDay, monthTotal, usualDays, chartDays, coverage, domainRuns } from '../wasted.js';

// Wasted resin (idea 118), Plan view. Reads only the resin log; never guesses where there is no reading.
export default function Waste({ game, log }) {
  const cfg = game.stamina;
  const view = useMemo(() => {
    const now = Date.now();
    if (!cfg || !Array.isArray(log) || !log.length) return null;
    const byDay = lostByDay(log, cfg, now);
    return { month: monthTotal(byDay, now), usual: usualDays(byDay, now), days: chartDays(byDay, now) };
  }, [log, cfg]);
  return <WasteView game={game} view={view} />;
}

const NOTE = 'Coloured days hit the cap. Grey days have no reading.';

// The page itself, so the render test can draw it without a log.
export function WasteView({ game, view }) {
  const [hover, setHover] = useState(null);
  if (!view) {
    return (
      <div className="plan">
        <section className="widget">
          <div className="w-head">Wasted resin</div>
          <div className="empty">
            <span>No resin readings yet.</span>
            <span className="muted">Atlas reads your resin while {game.name} is open and Read character screens is on.</span>
            <span><a className="btn" href="#/settings">Open settings</a></span>
          </div>
        </section>
      </div>
    );
  }
  const { month, usual, days } = view;
  const top = niceMax(Math.max(1, ...days.map((d) => d.lost)) * HOUR) / HOUR;
  const h = hover === null ? null : days[hover];
  return (
    <div className="plan">
      <p className="muted">How much resin hit the cap and was lost, from the readings Atlas has seen and the regen rate.</p>
      <div className="statbar kpis">
        <div className="stat"><span className="big">{month.known ? `~${month.lost}` : 'No reading'}</span><span className="label">Lost this month</span></div>
        <div className="stat"><span className="big">{month.known ? `~${domainRuns(month.lost)} runs` : 'No reading'}</span><span className="label">In domain runs</span></div>
        <div className="stat"><span className="big">{usual.length ? usual.join(', ') : 'Not enough data yet'}</span><span className="label">Usual days</span></div>
      </div>
      <p className="muted">Estimate from readings, assuming no resin was spent between them.</p>
      <section className="widget">
        <div className="w-head">Last 30 days<span className="w-note">{h ? h.text : NOTE}</span></div>
        <div className="chart2">
          <div className="y">
            {[1, 0.5].map((g) => <span key={g} style={{ bottom: `${g * 100}%` }}>{Math.round(top * g)}</span>)}
          </div>
          <div className="plot" onMouseLeave={() => setHover(null)}>
            {[1, 0.5].map((g) => <div key={g} className="gridline" style={{ bottom: `${g * 100}%` }} />)}
            {days.map((d, i) => (
              <div key={d.day} className={`col${hover === i ? ' hover' : ''}${d.now ? ' now' : ''}`} onMouseEnter={() => setHover(i)}>
                <div className={d.lost > 0 ? 'b' : d.known ? 'b none' : 'b unknown'} style={d.lost > 0 ? { height: `${Math.max(2, (d.lost / top) * 100)}%` } : undefined} />
                {(i % 7 === 0 || d.now) && <span className="tick">{d.label.split(' ').slice(1).join(' ')}</span>}
              </div>
            ))}
          </div>
        </div>
        <p className="muted">Readings on {coverage(days)} of the last 30 days.</p>
      </section>
    </div>
  );
}
