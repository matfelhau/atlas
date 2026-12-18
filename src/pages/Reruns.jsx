import { useMemo } from 'react';
import { DAY, bannerId, left } from '../banners.js';
import { runsByCharacter, typicalGap, forecast } from '../rerun.js';

const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const short = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

// Rerun forecast for the wishlist: an estimate from past banner runs, always with its basis.
export default function Reruns({ game, mod, banners, last, runs, wish = [] }) {
  const now = Date.now();
  const by = useMemo(() => runsByCharacter(banners, runs, last), [banners, runs, last]);
  const typical = useMemo(() => typicalGap(by, now), [by]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = wish.map((id) => ({ id, c: mod.find(id), f: forecast(bannerId(id), by, typical, now) })).filter((r) => r.c);

  return (
    <div className="reruns">
      <section className="widget">
        <div className="w-head">Rerun forecast<span className="w-note">Estimates from past banners, not announcements</span></div>
        {!rows.length && <div className="muted small">Add characters to your wishlist on the Banners view, and Atlas estimates when they may return.</div>}
        {rows.map(({ id, c, f }) => (
          <div key={id} className="rerun-row">
            <a href={`#/game/${game.id}/characters/${id}`} className="rerun-who">
              <img src={c.icon} alt="" />
              <span>{mod.label ? mod.label(c.name) : c.name}</span>
            </a>
            <div className="rerun-main">{mainText(f, now)}</div>
            <div className="rerun-basis">{basisText(f)}</div>
          </div>
        ))}
        {typical && <div className="rerun-foot muted small">Typical rerun gap in this game: {Math.round(typical.gap / DAY)} days, from {typical.n} past gaps.</div>}
      </section>
    </div>
  );
}

function mainText(f, now) {
  if (f.kind === 'now') return <><b className="rerun-now">On banner now</b> <span className="muted">{left(f.end, now)}</span></>;
  if (f.kind === 'next') return <><b>Scheduled</b> <span className="muted">starts {short(f.start)}</span></>;
  if (f.kind === 'none') return <span className="muted">No reruns yet</span>;
  if (f.kind === 'unknown') return <span className="muted">Not enough history to estimate</span>;
  return (
    <>
      <b>{f.overdue ? 'Overdue, any time from ' : 'Estimate: '}{day(f.from)}{f.overdue ? '' : ` to ${day(f.to)}`}</b>
      <span className={`rerun-conf ${f.confidence}`}>{f.confidence} confidence</span>
    </>
  );
}

function basisText(f) {
  if (f.kind === 'estimate') return `Estimate based on ${f.basis}`;
  return '';
}
