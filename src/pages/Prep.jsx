import { useEffect, useMemo, useState } from 'react';
import { prepSummary } from '../prep.js';

const fmt = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const PULL_TONE = { covered: ['up', 'Covered'], maybe: ['', 'Only with luck'], short: ['down', 'Short'] };

export default function Prep({ game, mod, value, settings, wishlist, plan }) {
  const [details, setDetails] = useState(null);
  useEffect(() => { let live = true; mod.loadDetails().then((d) => live && setDetails(d)).catch(() => {}); return () => { live = false; }; }, [mod]);
  const p = useMemo(() => prepSummary({ game, pulls: value, settings, wishlist, plan, details }, mod, Date.now()), [game, value, settings, wishlist, plan, details, mod]);
  if (!p.patch) return <div className="prep"><p className="muted">No patch date known for this game, so there is nothing to prepare for yet.</p></div>;
  const name = (id) => mod.find(id)?.name || id;
  const weekdays = mod.plan.weekdays;
  return (
    <div className="prep">
      <div className="statbar kpis">
        <div className="stat"><div className="stat-value">{p.daysLeft}</div><div className="label">Days to {p.patch.version ? `${game.name} ${p.patch.version}` : 'next patch'}</div><span className="chip">{fmt(p.patch.day)}</span></div>
        <div className="stat"><div className="stat-value">{p.pulls.byPatch}</div><div className="label">Pulls by then</div>{p.pulls.worst > 0 && <span className={`chip ${p.pulls.short ? 'down' : 'up'}`}>{p.pulls.short ? `${p.pulls.short} short` : 'Wishlist covered'}</span>}</div>
        <div className="stat"><div className="stat-value">{p.resin.need.toLocaleString('en-GB')}</div><div className="label">{mod.plan.unit} needed</div>{!details && p.farm.length ? <span className="chip">Loading</span> : <span className={`chip ${p.resin.enough ? 'up' : 'down'}`}>{p.resin.enough ? 'Enough' : `${p.resin.short} short`} of {p.resin.available.toLocaleString('en-GB')}</span>}</div>
        <div className="stat"><div className="stat-value">{p.strip.filter((d) => d.any).length}</div><div className="label">{mod.plan.farmLabel || 'Farm days left'}</div></div>
      </div>
      <div className="savings-cols">
        <section className="widget">
          <div className="label">Pulls for your wishlist</div>
          {!p.pulls.targets.length && <p className="muted savings-note">Your wishlist is empty.</p>}
          {p.pulls.targets.map((t) => { const [tone, text] = PULL_TONE[t.patch]; return <div key={t.id} className="savings-row"><b>{t.name}</b><span className="muted">Worst case {t.worstCum} of {p.pulls.byPatch}</span><span className={`chip ${tone}`}>{t.short ? `${t.short} short` : text}</span></div>; })}
          <div className="label pulls-sub">Upgrade queue</div>
          {!p.farm.length && <p className="muted savings-note">The plan is empty. Add upgrades on the Plan tab.</p>}
          {p.farm.map((f) => <div key={f.id} className="savings-row"><b>{name(f.char)}</b><span className="muted">{f.days ? f.days.map((d) => weekdays[d].slice(0, 3)).join(', ') + (mod.plan.openAllDay != null ? ` and ${weekdays[mod.plan.openAllDay].slice(0, 3)}` : '') : 'Any day'}</span><b>{f.resin} {mod.plan.unit}</b></div>)}
        </section>
        <section className="widget">
          <div className="label">Next {p.daysLeft} days</div>
          <div className="prep-strip">
            {p.strip.map((d) => <i key={d.day} className={d.any ? 'on' : ''} title={`${fmt(d.day)}: ${d.any ? `${d.open.length} open` : 'none open'}`} />)}
          </div>
          <div className="prep-ends muted"><span>Today</span><span>{fmt(p.patch.day)}</span></div>
          <div className="label pulls-sub">Not covered</div>
          {p.checklist.map((c) => <div key={c.id} className={`prep-note ${c.tone}`}>{c.text}</div>)}
        </section>
      </div>
    </div>
  );
}
