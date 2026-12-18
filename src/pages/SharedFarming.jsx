import { useEffect, useMemo, useState } from 'react';
import { groupBySource, resinSaved } from '../sharedFarming.js';
import { valid } from '../upgrades.js';

// By source (idea 111): the upgrade plan grouped by where the materials drop.
export default function SharedFarming({ gameId, mod, plan }) {
  const [all, setAll] = useState(null);
  useEffect(() => { let live = true; mod.loadDetails().then((d) => live && setAll(d)); return () => { live = false; }; }, [mod]);
  const items = (plan || []).filter(valid);
  const groups = useMemo(() => (all ? groupBySource(items, all, Date.now()) : []), [items, all]); // eslint-disable-line react-hooks/exhaustive-deps
  const { saved } = resinSaved(groups);
  const names = mod.plan.weekdays.map((d) => d.slice(0, 3));
  const header = (g) => `${g.source.name} · ${g.source.weekdays ? g.source.weekdays.map((d) => names[d]).join(', ') : g.source.kind === 'weekly-boss' ? 'Weekly boss' : g.source.kind === 'other' ? 'source unknown' : 'Any day'}`;
  const title = (g) => (g.source.kind === 'other' ? 'Other · source unknown' : header(g));
  const matName = (id) => (id === 'exp' ? 'Character EXP' : all?.materials?.[id]?.name || `Material ${id}`);
  const hasBoss = groups.some((g) => g.source.kind === 'weekly-boss');

  return (
    <div className="plan shared-farm">
      <div className="sf-head">
        <h3>Shared farming</h3>
        <p className="muted">Runs that help more than one character come first.</p>
      </div>
      {items.length === 0 ? (
        <section className="widget empty">
          <div className="muted">Add a build target to see shared runs.</div>
          <div><a className="btn" href={`#/game/${gameId}/characters`}>Open Characters</a></div>
        </section>
      ) : (
        <section className="widget">
          {saved > 0 && <div className="sf-stat"><b>~{saved}</b> resin saved by doing shared runs first</div>}
          {groups.map((g) => (
            <div className="sf-row" key={g.source.id}>
              <div className="sf-what">
                <b>{title(g)}</b>
                <span className="muted">{g.items.map((i) => `${matName(i.materialId)} ×${i.need.toLocaleString('en-GB')}`).join(' · ')}</span>
              </div>
              <div className="sf-chars">
                {g.chars.map((id) => { const c = mod.find(id); return c?.icon || c?.remote ? <img key={id} src={c.icon || c.remote} alt={c.name} title={c.name} /> : <span key={id} className="ph" title={mod.find(id)?.name || id} />; })}
              </div>
              <div className="sf-meta">
                {g.chars.length > 1 && <span className="chip up">Helps {g.chars.length}</span>}
                {g.source.kind === 'domain' && g.openToday && <span className="chip">Open today</span>}
                {g.source.kind !== 'other' && <b>{g.runs} runs · ~{g.resin} resin</b>}
              </div>
            </div>
          ))}
          <p className="muted sf-note">Resin is an estimate.{hasBoss ? ' Weekly boss runs count the full 30 resin; weekly discounts are not included yet.' : ''}</p>
        </section>
      )}
    </div>
  );
}
