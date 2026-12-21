import { uiDate } from '../labels.js';
import { useEffect, useState } from 'react';
import { buildFor, talentLevels, farmDays } from '../character.js';
import { move, valid } from '../upgrades.js';
import { planDrops } from '../doubleDrops.js';
import SharedFarming from './SharedFarming.jsx';
import Waste from './Waste.jsx';
import Bag from './Bag.jsx';
import CapItem from './Crowns.jsx';

const day = (key) => uiDate(key + 'T12:00:00Z', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

// By source (idea 111) is a view of the same plan; Upgrades stays the default.
export default function Plan(props) {
  if (props.view === 'waste') return <Waste game={props.game} log={props.resinLog} />;
  if (props.view === 'bag') return <Bag gameId={props.gameId} mod={props.mod} plan={props.plan} bag={props.bagAll} scannerOn={props.scannerOn} setBag={props.setBag} />;
  return props.view === 'sources' ? <SharedFarming {...props} /> : <Upgrades {...props} />;
}

export function Upgrades({ gameId, game, mod, plan, setPlan, builds, details, doubleDrops, sample, bag, bagDemo, setBag, now = Date.now() }) {
  const { kinds, weekdays, unit, perDay, stepCost, finishDates } = mod.plan;
  const label = (i) => (i.kind === 'level' ? 'Level' : kinds[i.slot][1]);
  const [all, setAll] = useState(details || null);
  useEffect(() => { let live = true; mod.loadDetails().then((d) => live && setAll(d)); return () => { live = false; }; }, [mod]);
  const [form, setForm] = useState({ char: '', kind: '0', from: '', to: '' });

  const items = plan.filter(valid);
  const base = items.map(i => stepCost(i, all));
  const { costs, notes } = planDrops(items, all, base, game, doubleDrops, now, sample);
  const dates = finishDates(costs, perDay, now);
  const unknown = costs.filter((c) => c.unknown).length;
  const total = costs.reduce((s, c) => s + (c.unknown ? 0 : c.resin), 0);
  const estimated = items.some((i, n) => i.kind === 'level' && !costs[n].unknown); // nivåsteg er et snitt: totalen får ~
  const knownDates = dates.filter((_, n) => !costs[n].unknown);
  const last = knownDates.length && knownDates.every(Boolean) ? knownDates[knownDates.length - 1] : null;

  // Forslag til fra/til ut fra karakterens build (nåværende nivå -> ett opp).
  const suggest = (char, kind) => {
    const d = all?.characters?.[char];
    const b = buildFor(builds, d);
    const now = kind === 'level' ? b?.level : talentLevels(b, d)[+kind]?.base;
    const from = now > 0 ? now : 1;
    return { from: String(from), to: String(Math.min(from + 1, kind === 'level' ? 90 : 10)) };
  };
  const pick = (patch) => setForm((f) => {
    const next = { ...f, ...patch };
    return patch.char !== undefined || patch.kind !== undefined ? { ...next, ...suggest(next.char, next.kind) } : next;
  });

  const draft = { id: `p${Date.now().toString(36)}`, char: form.char, kind: form.kind === 'level' ? 'level' : 'talent', slot: +form.kind, from: +form.from, to: +form.to };
  if (draft.kind === 'level') delete draft.slot;
  const add = () => { setPlan([...plan, draft]); setForm({ ...form, ...suggest(form.char, form.kind) }); };
  const remove = (id) => setPlan(plan.filter((i) => i.id !== id));
  const nameOf = (id) => mod.find(id)?.name || id;

  return (
    <div className="plan">
      <section className="widget">
        <div className="w-head">Upgrade order<span className="w-note">{items.length ? `${estimated ? '~' : ''}${total} ${unit}${unknown ? ` · ${unknown} unknown` : ''}${knownDates.length ? ` · done by ${last ? day(last) : 'later'} at ${perDay} ${unit} a day` : ''}` : ''}</span></div>
        {items.length === 0 && <div className="muted">No upgrades planned.</div>}
        {items.map((i, n) => {
          const c = mod.find(i.char);
          const c0 = costs[n];
          return (
            <div className="plan-row" key={i.id}>
              <span className="plan-n">{n + 1}</span>
              {c?.icon || c?.remote ? <img src={c.icon || c.remote} alt="" /> : <span className="ph" />}
              <div className="plan-what"><b>{nameOf(i.char)}</b><span className="muted">{label(i)} {i.from} → {i.to}</span></div>
              <div className="plan-cost">{c0.unknown ? <b className="muted">Unknown</b> : <><b>{i.kind === 'level' ? `~${c0.resin}` : c0.resin}</b><span className="muted">{unit}</span></>}</div>
              <div className="plan-when">{c0.unknown ? <b className="muted">Unknown</b> : <b>{dates[n] ? day(dates[n]) : 'Later'}</b>}<span className="muted">{c0.days ? farmDays(c0.days.map((d) => weekdays[d])) : 'Any day'}</span></div>
              <div className="plan-act">
                <button className="icon-btn" aria-label="Move up" disabled={n === 0} onClick={() => setPlan(move(plan, plan.indexOf(i), 'up'))}>↑</button>
                <button className="icon-btn" aria-label="Move down" disabled={n === items.length - 1} onClick={() => setPlan(move(plan, plan.indexOf(i), 'down'))}>↓</button>
                <button className="icon-btn" aria-label="Remove" onClick={() => remove(i.id)}>×</button>
              </div>
            </div>
          );
        })}
        {items.some((i) => i.kind === 'level') && <div className="muted savings-note">~ means estimated from averages.</div>}
        {notes.map(note => <p className="muted small" key={note}>{note}</p>)}
        <div className="plan-add">
          <select className="search" value={form.char} onChange={(e) => pick({ char: e.target.value })} aria-label="Character">
            <option value="">Character</option>
            {mod.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="search" value={form.kind} onChange={(e) => pick({ kind: e.target.value })} aria-label="Upgrade">
            {kinds.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
          <input className="search num" type="number" min="1" max="90" value={form.from} onChange={(e) => pick({ from: e.target.value })} aria-label="From level" />
          <span className="muted">→</span>
          <input className="search num" type="number" min="1" max="90" value={form.to} onChange={(e) => pick({ to: e.target.value })} aria-label="To level" />
          <button className="btn primary" disabled={!valid(draft)} onClick={add}>Add upgrade</button>
          {items.length > 0 && <button className="btn" onClick={() => setPlan([])}>Clear plan</button>}
        </div>
      </section>
      {mod.plan.capItem && all && <CapItem key={gameId} gameId={gameId} mod={mod} plan={plan} builds={builds} details={all} bag={bag} bagDemo={bagDemo} setBag={setBag} />}
    </div>
  );
}
