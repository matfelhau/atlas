import { useEffect, useState } from 'react';
import { weekWindow, weekDays, weekEmpty, weekKpis } from '../gameWeek.js';
import { lane } from '../lanes.js';

export default function OverviewWeek({ game, mod, feats, state, list }) {
  const [details, setDetails] = useState(null);
  const load = feats.includes('plan') && mod?.loadDetails;
  useEffect(() => {
    if (!load) return;
    let live = true;
    load().then((data) => { if (live) setDetails(data); }).catch(() => {});
    return () => { live = false; };
  }, [load]);

  const now = Date.now();
  const { marks } = lane(game, state, now, weekWindow(now));
  const days = weekDays(game, mod, state, list, load ? details : null, now, 4, marks);
  if (weekEmpty(days)) return (
    <div className="empty">Nothing this week yet<div className="muted small">Play time, resets and plan days show up here.</div></div>
  );

  return (
    <div className="ov">
      <div className="ov-kpis wk-kpis">
        {weekKpis(game, list, state, marks, now).map(({ key, value, label, note, chip }) => (
          <section key={key} className="widget ov-kpi">
            <div className="big">{value}</div>
            <div className="label">{label}</div>
            {note && <span className="muted small">{note}</span>}
            {chip && <span className={chip.tone ? `chip ${chip.tone}` : 'chip'}>{chip.text}</span>}
          </section>
        ))}
      </div>
      <div className="wk-grid">
        {days.map((d) => (
          <section key={d.day} className={`widget wk-day${d.today ? ' today' : ''}`} aria-current={d.today ? 'date' : undefined}>
            <div className="w-head">{d.name}<span className="w-note">{d.date}</span></div>
            {d.lines.map((line, i) => <div className="muted small" key={i}>{line.text}</div>)}
            {d.more > 0 && <div className="muted small">{d.more} more</div>}
            {d.foot && <footer><b>{d.foot}</b></footer>}
          </section>
        ))}
      </div>
      <div className="muted small">Material days come from your plan. Times are local.</div>
    </div>
  );
}
