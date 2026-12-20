import { uiDate } from '../labels.js';
import { useEffect, useMemo, useState } from 'react';
import { prepSummary, prepHeadline, stripCells } from '../prep.js';

const fmt = (t) => uiDate(t, { day: 'numeric', month: 'short' });
const PULL_TONE = { covered: ['up', 'Covered'], maybe: ['', 'Only with luck'], short: ['strong', 'Short'], unknown: ['', 'Unknown'] };

export default function Prep({ game, mod, value, settings, wishlist, plan, events = [] }) {
  const [details, setDetails] = useState(null);
  useEffect(() => { let live = true; mod.loadDetails().then((d) => live && setDetails(d)).catch(() => {}); return () => { live = false; }; }, [mod]);
  const eventKey = events.map((e) => e.id).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const p = useMemo(() => prepSummary({ game, pulls: value, settings, wishlist, plan, details, events }, mod, Date.now()), [game, value, settings, wishlist, plan, details, mod, eventKey]);
  if (!p.patch) return <div className="prep"><p className="muted">No patch date known for this game, so there is nothing to prepare for yet.</p></div>;
  const h = prepHeadline(p, mod, Date.now(), game);
  const cells = stripCells(p, Date.now());
  const name = (id) => mod.find(id)?.name || id;
  const weekdays = mod.plan.weekdays;
  return (
    <div className="prep">
      <section className="prep-head">
        <div className="prep-top">
          <div>
            <span className="label">{h.label}</span>
            <h3 className="prep-title">{h.headline}</h3>
            <div className="prep-chips">{h.chips.map((c) => <span key={c.id} className={`chip ${c.tone}`}>{c.text}</span>)}</div>
            <p className="muted prep-note-line">{h.note}</p>
          </div>
          <div className="prep-days"><div className="prep-days-n">{h.days} {h.days === 1 ? 'day' : 'days'}</div><div className="label">Until patch</div></div>
        </div>
        <div className="prep-cells">
          {cells.map((c) => <div key={c.key} title={c.title} className={`prep-cell${c.today ? ' today' : ''}${c.next ? ' next' : ''}${c.patch ? ' patch' : ''}`}>{c.letter}<b>{c.num}</b><span>{c.farm && <i />}</span></div>)}
        </div>
        <div className="prep-legend muted">
          {h.legend && <span><i />{h.legend}</span>}
          <span className="prep-legend-fill" />
          {h.nextFarm && <span>Next farm day: <b>{h.nextFarm}</b></span>}
        </div>
      </section>
      <div className="savings-cols">
        <section className="widget">
          <div className="label">Pulls for your wishlist</div>
          {p.pulls.have === null && <p className="muted savings-note">Unknown. Enter your pulls on the Pulls page.</p>}
          {!p.pulls.targets.length && <p className="muted savings-note">Your wishlist is empty.</p>}
          {p.pulls.targets.map((t) => { const [tone, text] = PULL_TONE[t.patch]; return <div key={t.id} className="savings-row"><b>{t.name}</b><span className="muted">{p.pulls.have === null ? `Worst case ${t.worstCum}. Pulls unknown.` : `Worst case ${t.worstCum} of ${p.pulls.have} plus ${p.pulls.byPatch - p.pulls.have} est.`}</span><span className={`chip ${tone}`}>{t.short ? `${t.short} short` : text}</span></div>; })}
          <div className="label pulls-sub">Upgrade queue</div>
          {!p.farm.length && <p className="muted savings-note">The plan is empty. Add upgrades on the Plan tab.</p>}
          {p.farm.map((f) => <div key={f.id} className="savings-row"><b>{name(f.char)}</b><span className="muted">{f.days ? f.days.map((d) => weekdays[d].slice(0, 3)).join(', ') + (mod.plan.openAllDay != null ? ` and ${weekdays[mod.plan.openAllDay].slice(0, 3)}` : '') : 'Any day'}</span>{f.resin === null ? <b className="muted">Unknown</b> : <b>{f.resin} {mod.plan.unit}</b>}</div>)}
        </section>
        <section className="widget">
          <div className="label">Materials</div>
          {p.farm.length > 0 && <p className="muted savings-note">{p.resin.need.toLocaleString('en-GB')} {mod.plan.unit} needed{p.resin.unknown > 0 ? ` (${p.resin.unknown} unknown)` : ''}, {p.resin.available.toLocaleString('en-GB')} available by patch day.</p>}
          <div className="label pulls-sub">Not covered</div>
          {p.checklist.map((c) => <div key={c.id} className={`prep-note ${c.tone}`}>{c.text}</div>)}
        </section>
      </div>
    </div>
  );
}
