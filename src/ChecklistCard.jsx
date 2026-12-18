import { overview, resetLabel, resetTime } from './checklist.js';

const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

// Sjekklisten på Home: alle spill i ett kort. Tall og nullstillingstider kommer fra src/checklist.js; ingen nedtelling.
export default function ChecklistCard({ games, data, setCheck }) {
  const now = Date.now();
  const o = overview(games, data, now);
  if (!o.rows.length) return null;
  const date = new Date(now).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const weekly = o.weeklyReset === null ? '–' : new Date(o.weeklyReset).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });

  return (
    <section className="widget checklist" id="w-checklist">
      <div className="w-head">Checklist <span className="w-note">{date}</span></div>
      <div className="statbar kpis">
        <div className="stat"><div className="stat-value">{o.done} of {o.total}</div><div className="label">Done</div></div>
        <div className="stat"><div className="stat-value">{o.leftToday}</div><div className="label">Left today</div></div>
        <div className="stat">
          <div className="stat-value">{o.streak.current ? days(o.streak.current) : '–'}</div>
          <div className="label">Dailies streak</div>
          {o.streak.current > 0 && o.streak.current >= o.streak.best && <span className="chip up">best so far</span>}
        </div>
        <div className="stat">
          <div className="stat-value">{weekly}</div>
          <div className="label">Weekly reset</div>
          <span className="chip">{o.weeklyOpen} open</span>
        </div>
      </div>
      <div className="check-games">
        {o.rows.map((r) => (
          <div key={r.game.id} className="check-game" style={{ '--accent': r.game.accent }}>
            <div className="check-title"><img src={r.game.icon} alt="" /><b>{r.game.short || r.game.name}</b><span className="muted">{r.done} of {r.total}</span></div>
            {[['Daily', r.daily, r.dailyReset, resetTime], ['Weekly', r.weekly, r.weeklyReset, resetLabel]].filter(([, list]) => list.length).map(([name, list, at, fmt]) => (
              <div key={name}>
                <div className="check-sub"><span>{name}</span><span>Resets {fmt(at)}</span></div>
                {list.map((i) => (
                  <label key={i.id} className={`check-item${i.done ? ' done' : ''}`}>
                    <input type="checkbox" checked={i.done} onChange={() => setCheck(r.game.id, i.id, !i.done)} />
                    <span>{i.label}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
