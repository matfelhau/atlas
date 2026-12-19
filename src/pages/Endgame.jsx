import { useEffect, useMemo, useState } from 'react';
import Readiness from './Readiness.jsx';
import EndgameResults from './EndgameResults.jsx';
import { bossNeeds, bossList, allBosses, discountLeft, weekKey, DISCOUNTED_RUNS, UNKNOWN } from '../weeklyBosses.js';

const CHIP = { needed: 'Needed', skip: 'Skip', done: 'Done' };
const CHIP_CLASS = { needed: 'strong', skip: '', done: 'up' };
export const list = (names) => (names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', '));

// Progress › Endgame: ukentlige bosser. Bossene kommer fra oppgraderingsplanen (talentsteg som bruker bossmateriale).
export default function Endgame({ game, mod, plan, weekly, toggle, state, wish, setWish, results, scannerOn, setRun }) {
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
    <>
      <WeeklyBosses game={game} rows={rows} empty={needs.length === 0} left={left} name={name} who={who} toggle={toggle} />
      {mod.endgame && game.endgameRead && <EndgameResults game={game} mod={mod} runs={results?.runs || []} scannerOn={scannerOn} setRun={setRun} />}
      {mod.endgame && state && details && <Readiness game={game} mod={mod} details={details} state={state} wish={wish} setWish={setWish} />}
    </>
  );
}

// Selve tabellen, skilt ut så render-testen kan sjekke klassene uten spilldata (test/endgame-render.test.mjs).
export function WeeklyBosses({ game, rows, empty, left, name, who, toggle }) {
  return (
    <div className="endgame">
      <section className="widget">
        <div className="w-head">Weekly bosses<span className="w-note">{left} of {DISCOUNTED_RUNS} discounted runs left this week · resets Monday 04:00</span></div>
        {empty && (
          <div className="empty">
            <span>No build targets yet. Every boss shows Skip.</span>
            <span><a className="btn" href={`#/game/${game.id}/characters`}>Open characters</a></span>
          </div>
        )}
        {rows.map((r) => (
          <div className={`plan-row${r.state === 'done' ? ' done' : ''}`} key={r.bossId}>
            {r.bossId === UNKNOWN ? <span /> : (
              <input type="checkbox" checked={r.state === 'done'} onChange={() => toggle(r.bossId)} aria-label={`${r.name} done this week`} />
            )}
            <span className="ph" />
            <div className="plan-what">
              <b>{r.name}</b>
              <span className="muted">
                {r.needs ? `Drops ${list(r.needs.materials.map((m) => name(m.id)))} for ${list(r.needs.chars.map(who))}` : r.state === 'done' ? 'Done this week' : 'Nothing in your plan needs this boss'}
              </span>
            </div>
            <div className="plan-cost"><b>{r.price}</b><span className="muted">resin</span></div>
            <span><span className={`chip ${CHIP_CLASS[r.state]}`.trim()}>{CHIP[r.state]}</span></span>
            <span />
          </div>
        ))}
      </section>
    </div>
  );
}
