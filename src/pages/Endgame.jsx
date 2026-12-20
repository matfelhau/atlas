import { useEffect, useMemo, useState } from 'react';
import Readiness from './Readiness.jsx';
import FirstClear from './FirstClear.jsx';
import EndgameResults from './EndgameResults.jsx';
import BossTeams from './BossTeams.jsx';
import { bossNeeds, bossList, bossesFor, rulesOf, discountLeft, noteText, weekKey, DISCOUNTED_RUNS, FULL_PRICE, UNKNOWN } from '../weeklyBosses.js';
import { BOSS_RUN } from '../upgrades.js';

const CHIP = { needed: 'Needed', skip: 'Skip', done: 'Done', open: 'Unknown' };
const CHIP_CLASS = { needed: 'strong', skip: '', done: 'up', open: '' };
// Reglene når spillfilen ikke har noen (Genshin-verdiene fra før #151).
const DEFAULT_RULES = { name: 'Weekly bosses', runs: DISCOUNTED_RUNS, cost: BOSS_RUN, after: FULL_PRICE, unit: 'resin' };
export const list = (names) => (names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', '));

// Progress › Endgame: ukentlige bosser. Bossene kommer fra oppgraderingsplanen (talentsteg som bruker bossmateriale).
export default function Endgame({ game, mod, plan, weekly, toggle, state, wish, setWish, results, scannerOn, setRun, targets, setTarget }) {
  const [details, setDetails] = useState(null);
  useEffect(() => {
    if (!mod?.loadDetails) return undefined;
    let live = true;
    mod.loadDetails().then((d) => live && setDetails(d));
    return () => { live = false; };
  }, [mod]);

  const needsKnown = !!(mod?.plan && mod?.loadDetails);
  // Standalone boss lists (151) do not need planning data.
  const rules = needsKnown || Array.isArray(game.weeklyBosses?.bosses) ? rulesOf(game) : null;
  // Avkrysninger fra en tidligere uke gjelder ikke lenger, selv om appen har stått på over nullstillingen.
  const week = weekKey(Date.now(), game.checklist?.reset);
  const done = weekly?.week === week ? weekly.done : [];
  const needs = useMemo(() => (needsKnown ? bossNeeds(plan, details) : []), [needsKnown, plan, details]);
  const bosses = useMemo(() => bossesFor(game, details), [game, details]);
  const rows = useMemo(() => (rules ? bossList(needs, bosses, done, rules, needsKnown) : []), [needs, bosses, done, rules, needsKnown]);
  const left = discountLeft(done.length, rules?.runs);
  const loading = !!mod?.loadDetails && !details && !Array.isArray(game.weeklyBosses?.bosses);
  const name = (id) => details?.materials?.[id]?.name || id;
  const who = (id) => mod?.find?.(id)?.name || id;

  const readiness = mod?.endgame?.cycles?.length > 0 && state && details;
  const showResults = mod?.endgame?.modes?.length > 0 && game.endgameRead;
  if (!rules && !showResults && !mod?.teams && !(mod?.bosses && state && details) && !readiness) {
    return <div className="empty">
      <span>Nothing to show here yet</span>
      <span className="muted">Results appear when the scanner can read this game's result screens.</span>
    </div>;
  }

  return (
    <>
      {rules && <WeeklyBosses game={game} rows={rows} empty={needsKnown && !loading && needs.length === 0 && rows.length > 0} loading={loading} rules={rules} needsKnown={needsKnown} note={noteText(left, rules, game.checklist?.reset)} name={name} who={who} toggle={toggle} />}
      {showResults && <EndgameResults game={game} mod={mod} canRead={!!game.features?.includes('scanner')} demo={state?.endgameLogDemo?.includes(game.id)} runs={results?.runs || []} scannerOn={scannerOn} setRun={setRun} />}
      {mod?.teams && <FirstClear mod={mod} targets={targets} setTarget={setTarget} />}
      {mod?.bosses && state && details && <BossTeams game={game} mod={mod} details={details} state={state} wish={wish} setWish={setWish} />}
      {readiness && <Readiness game={game} mod={mod} details={details} state={state} wish={wish} setWish={setWish} />}
    </>
  );
}

// Selve tabellen, skilt ut så render-testen kan sjekke klassene uten spilldata (test/endgame-render.test.mjs).
export function WeeklyBosses({ game, rows, empty, loading = false, left, rules = DEFAULT_RULES, needsKnown = true, note, name, who, toggle }) {
  const text = note ?? noteText(left, rules, game.checklist?.reset || { hour: 4, utcOffset: 1 });
  const sub = (r) => (r.needs ? `Drops ${list(r.needs.materials.map((m) => name(m.id)))} for ${list(r.needs.chars.map(who))}`
    : r.state === 'done' ? 'Done this week' : !needsKnown ? 'Atlas has no upgrade plan for this game yet' : 'Nothing in your plan needs this boss');
  return (
    <div className="endgame">
      <section className="widget">
        <div className="w-head">{rules.name}<span className="w-note">{text}</span></div>
        {empty ? (
          <div className="empty">
            <span>No build targets yet. Every boss shows Skip.</span>
            <span><a className="btn" href={`#/game/${game.id}/characters`}>Open characters</a></span>
          </div>
        ) : rows.length === 0 && !loading && (
          <div className="empty">
            <span>Boss list unknown</span>
            <span className="muted">Atlas has no boss list for this game yet.</span>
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
              <span className="muted">{sub(r)}</span>
            </div>
            {r.noRuns ? <div className="plan-cost"><span className="muted">No runs left</span></div>
              : r.price === null ? <div className="plan-cost"><span className="muted">Unknown</span></div>
                : <div className="plan-cost"><b>{r.price}</b><span className="muted">{rules.unit}</span></div>}
            <span><span className={`chip ${CHIP_CLASS[r.state]}`.trim()}>{CHIP[r.state]}</span></span>
            <span />
          </div>
        ))}
      </section>
    </div>
  );
}
