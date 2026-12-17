import { useEffect, useMemo, useState } from 'react';
import { loadDetails } from '../games/genshin.js';
import { buildFor, talentLevels, farmDays } from '../character.js';
import { stepCost, finishDates, move, valid, RESIN_PER_DAY } from '../upgrades.js';

const KINDS = [['0', 'Normal attack'], ['1', 'Elemental skill'], ['2', 'Elemental burst'], ['level', 'Level']];
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const day = (key) => new Date(key + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const label = (i) => (i.kind === 'level' ? 'Level' : KINDS[i.slot][1]);

export default function Plan({ gameId, mod, plan, setPlan, builds }) {
  const [all, setAll] = useState(null);
  useEffect(() => { let live = true; loadDetails().then((d) => live && setAll(d)); return () => { live = false; }; }, []);
  const [form, setForm] = useState({ char: '', kind: '0', from: '', to: '' });

  const items = plan.filter(valid);
  const costs = useMemo(() => items.map((i) => stepCost(i, all)), [items, all]);
  const dates = useMemo(() => finishDates(costs, RESIN_PER_DAY, Date.now()), [costs]);
  const total = costs.reduce((s, c) => s + c.resin, 0);
  const last = dates.length && dates.every(Boolean) ? dates[dates.length - 1] : null;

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
        <div className="w-head">Upgrade order<span className="w-note">{items.length ? `${total} resin · done by ${last ? day(last) : 'later'} at ${RESIN_PER_DAY} a day` : ''}</span></div>
        {items.length === 0 && <div className="muted">No upgrades planned.</div>}
        {items.map((i, n) => {
          const c = mod.find(i.char);
          const c0 = costs[n];
          return (
            <div className="plan-row" key={i.id}>
              <span className="plan-n">{n + 1}</span>
              {c?.icon || c?.remote ? <img src={c.icon || c.remote} alt="" /> : <span className="ph" />}
              <div className="plan-what"><b>{nameOf(i.char)}</b><span className="muted">{label(i)} {i.from} → {i.to}</span></div>
              <div className="plan-cost"><b>{c0.resin}</b><span className="muted">resin</span></div>
              <div className="plan-when"><b>{dates[n] ? day(dates[n]) : 'Later'}</b><span className="muted">{c0.days ? farmDays(c0.days.map((d) => WEEK[d])) : 'Any day'}</span></div>
              <div className="plan-act">
                <button className="icon-btn" aria-label="Move up" disabled={n === 0} onClick={() => setPlan(move(plan, plan.indexOf(i), 'up'))}>↑</button>
                <button className="icon-btn" aria-label="Move down" disabled={n === items.length - 1} onClick={() => setPlan(move(plan, plan.indexOf(i), 'down'))}>↓</button>
                <button className="icon-btn" aria-label="Remove" onClick={() => remove(i.id)}>×</button>
              </div>
            </div>
          );
        })}
        <div className="plan-add">
          <select className="search" value={form.char} onChange={(e) => pick({ char: e.target.value })} aria-label="Character">
            <option value="">Character</option>
            {mod.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="search" value={form.kind} onChange={(e) => pick({ kind: e.target.value })} aria-label="Upgrade">
            {KINDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
          <input className="search num" type="number" min="1" max="90" value={form.from} onChange={(e) => pick({ from: e.target.value })} aria-label="From level" />
          <span className="muted">→</span>
          <input className="search num" type="number" min="1" max="90" value={form.to} onChange={(e) => pick({ to: e.target.value })} aria-label="To level" />
          <button className="btn primary" disabled={!valid(draft)} onClick={add}>Add upgrade</button>
          {items.length > 0 && <button className="btn" onClick={() => setPlan([])}>Clear plan</button>}
        </div>
      </section>
    </div>
  );
}
