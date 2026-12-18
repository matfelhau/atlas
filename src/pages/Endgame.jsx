import { useEffect, useMemo, useState } from 'react';
import { bossNeeds, bossList, allBosses, discountLeft, weekKey, DISCOUNTED_RUNS, UNKNOWN } from '../weeklyBosses.js';

const CHIP = { needed: 'Needed', skip: 'Skip', done: 'Done' };
const list = (names) => (names.length > 3 ? `${names.slice(0, 3).join(', ')} +${names.length - 3}` : names.join(', '));

// Progress › Endgame: ukentlige bosser. Bossene kommer fra oppgraderingsplanen (talentsteg som bruker bossmateriale).
export default function Endgame({ game, mod, plan, weekly, toggle }) {
  const [details, setDetails] = useState(null);
  useEffect(() => { let live = true; mod.loadDetails().then((d) => live && setDetails(d)); return () => { live = false; }; }, [mod]);

  // Avkrysninger fra en tidligere uke gjelder ikke lenger, selv om appen har stått på over nullstillingen.
  const week = weekKey(Date.now(), game.checklist?.reset);
  const done = weekly?.week === week ? weekly.done : [];
  const needs = useMemo(() => bossNeeds(plan, details), [plan, details]);
  const rows = useMemo(() => bossList(needs, allBosses(details), done), [needs, details, done]);
  const left = discountLeft(done.length);
  const name = (id) => details?.materials?.[id]?.name || id;
  const who = (id) => mod.find(id)?.name || id;

  return (
    <div className="endgame">
      <section className="widget">
        <div className="w-head">Weekly bosses</div>
        <div className="muted eg-sub">{left} of {DISCOUNTED_RUNS} discounted runs left this week · resets Monday 04:00</div>
        {needs.length === 0 && (
          <div className="eg-empty">
            <span className="muted">No build targets yet – every boss is Skip.</span>
            <a className="btn" href={`#/game/${game.id}/characters`}>Open Characters</a>
          </div>
        )}
        {rows.map((r) => (
          <div className={`eg-row ${r.state}`} key={r.bossId}>
            <div className="eg-what">
              <b>{r.name}</b>
              <span className="muted">
                {r.needs ? `Drops ${list(r.needs.materials.map((m) => name(m.id)))} for ${list(r.needs.chars.map(who))}` : r.state === 'done' ? 'Done this week' : 'Nothing in your plan needs this boss'}
              </span>
            </div>
            <span className={`chip eg-chip ${r.state}`}>{CHIP[r.state]}</span>
            <span className="eg-price">{r.price} resin</span>
            {r.bossId === UNKNOWN ? <span className="eg-tick" /> : (
              <label className="eg-tick"><input type="checkbox" checked={r.state === 'done'} onChange={() => toggle(r.bossId)} aria-label={`${r.name} done this week`} /></label>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
