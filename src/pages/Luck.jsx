import { luckReport, MIN_FOR_VERDICT } from '../luck.js';

const pct = (r) => (r === null ? '–' : `${Math.round(r * 100)}%`);
const round = (n) => (n === null ? '–' : Math.round(n));

export default function Luck({ game, value }) {
  const cfg = game.pulls;
  const rank = cfg.ranks?.[5] || 'top-rank';
  const r = luckReport(value?.log, cfg);
  const rec = r.record;
  const names = Object.fromEntries(cfg.banners.map((b) => [b.id, b.name]));
  if (!r.sample) {
    return <div className="widget luck-page"><div className="muted pulls-empty">No {rank} logged yet. Add {rank} pulls on the Pity tab and the luck report fills in.</div></div>;
  }
  return (
    <div className="luck-page" style={{ '--accent': game.accent }}>
      <div className="statbar kpis">
        <div className="stat"><div className="stat-value">{r.sample}</div><div className="label">{rank} logged</div></div>
        <div className="stat"><div className="stat-value">{round(r.avg)}</div><div className="label">Average pity</div></div>
        <div className="stat"><div className="stat-value">{pct(rec.rate)}</div><div className="label">50/50 won</div>{rec.won + rec.lost > 0 && <span className="chip">{rec.won} of {rec.won + rec.lost}</span>}</div>
      </div>
      {!r.enough && <div className="muted pulls-empty">Only {r.sample} {rank} logged. Luck comparisons need at least {MIN_FOR_VERDICT}, so the numbers below are shown without a verdict.</div>}
      <section className="widget">
        <div className="label">{rank} pity distribution</div>
        <div className="luck-hist">
          {r.buckets.map((b) => (
            <div key={b.from} className="luck-col" title={`${b.from}-${b.to}: ${b.count}`}>
              <span className="luck-n">{b.count || ''}</span>
              <i style={{ height: `${b.pct}%` }} />
              <span className="luck-x">{b.from}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="widget">
        <div className="label">Average pity vs soft and hard pity</div>
        {r.banners.map((b) => (
          <div key={b.id} className="pulls-row">
            <span>{b.name}</span>
            <b>{b.count ? `${round(b.avg)} avg of ${b.count}` : `No ${rank} yet`}</b>
            <span className="muted">soft {b.soft} · hard {b.hard}</span>
            {b.verdict === 'early' && <span className="chip up">Before soft pity</span>}
            {b.verdict === 'late' && <span className="chip down">In soft pity</span>}
            {b.count > 0 && !b.enough && <span className="chip">Needs {MIN_FOR_VERDICT}</span>}
          </div>
        ))}
      </section>
      <section className="widget">
        <div className="label">50/50 record</div>
        <div className="pulls-row"><span className="muted">Won</span><b>{rec.won}</b></div>
        <div className="pulls-row"><span className="muted">Lost</span><b>{rec.lost}</b></div>
        <div className="pulls-row"><span className="muted">Guaranteed or unknown</span><b>{rec.guaranteed}</b></div>
      </section>
      <section className="widget">
        <div className="label">Latest {rank}</div>
        {r.latest.map((e, i) => (
          <div key={i} className="pulls-row">
            <b>{e.name}</b>
            <span className="muted">{names[e.banner]} · at {e.pity} · {e.date}</span>
            {e.won5050 === true && <span className="chip up">Won</span>}
            {e.won5050 === false && <span className="chip down">Lost</span>}
            {e.won5050 === null && <span className="chip">Guaranteed</span>}
          </div>
        ))}
      </section>
    </div>
  );
}
