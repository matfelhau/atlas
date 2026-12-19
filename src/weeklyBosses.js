// Ukentlige bosser: hvilke bosser som fortsatt dropper noe byggene dine trenger, og hva neste kamp koster.
// Rene funksjoner (testes i test/weekly-bosses.test.mjs). Lagring og ukenøkkel ligger i electron/weeklybosses.cjs.
import shared from '../electron/weeklybosses.cjs';
import { BOSS_RUN, isBoss } from './upgrades.js';

export const DISCOUNTED_RUNS = 3;
export const FULL_PRICE = 2 * BOSS_RUN; // 60 resin etter de tre rabatterte
export const UNKNOWN = 'unknown'; // bosser vi ikke vet kilden til, samlet i én gruppe

export const { weekKey, read, applyToggle } = shared;

// Antall rabatterte kamper igjen når `ticks` bosser er tatt. `runs` null (ukjent) gir null.
export function discountLeft(ticks, runs = DISCOUNTED_RUNS, ...viaMap) {
  if (viaMap.length) runs = DISCOUNTED_RUNS; // [..].map(discountLeft) passes the index as a second argument: not a run count
  return runs === null || runs === undefined ? null : Math.max(0, runs - (Number.isFinite(ticks) ? ticks : 0));
}

// Reglene til et spill fra game.weeklyBosses (electron/games/): { name, runs, cost, after, unit }, eller null uten config.
export function rulesOf(game) {
  const w = game?.weeklyBosses;
  if (!w || typeof w !== 'object') return null;
  const n = (v) => (Number.isFinite(v) ? v : null);
  return { name: w.name, runs: n(w.runs), cost: n(w.cost), after: n(w.after), unit: w.unit };
}

// Bosslisten til et spill: fra spillfilen når den har en liste, ellers fra detaljfilen.
export function bossesFor(game, details) {
  const list = game?.weeklyBosses?.bosses;
  return Array.isArray(list) ? list : allBosses(details);
}

// "Monday 04:00" fra nullstillingen ({ hour, utcOffset }); tom streng uten gyldig nullstilling.
export function resetText(reset) {
  const h = reset?.hour;
  return Number.isInteger(h) && h >= 0 && h <= 23 ? `Monday ${String(h).padStart(2, '0')}:00` : '';
}

// Teksten i .w-note: kamper igjen og når uka skifter.
export function noteText(left, rules, reset) {
  const at = resetText(reset);
  const tail = at ? ` · resets ${at}` : '';
  if (!rules || rules.runs === null || rules.runs === undefined || left === null || left === undefined) return `Runs per week unknown${tail}`;
  return `${left} of ${rules.runs} ${rules.after > 0 ? 'discounted runs' : 'runs'} left this week${tail}`;
}

// Bossen til et materiale fra datafilen ({ boss: { id, name } }); null når det mangler.
export function bossOf(material) {
  const b = material?.boss;
  return b && typeof b.id === 'string' && b.id && typeof b.name === 'string' && b.name ? { id: b.id, name: b.name } : null;
}

// Alle bosser datafilen kjenner, sortert på navn.
export function allBosses(details) {
  const seen = new Map();
  for (const m of Object.values(details?.materials || {})) {
    const b = bossOf(m);
    if (b && !seen.has(b.id)) seen.set(b.id, b);
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// Bossmateriale (113xxx) som talentstegene i køen trenger, gruppert per boss:
// [{ bossId, name, materials: [{ id, need }], chars: [charId] }]. Ukjent boss samles i bossId 'unknown'.
export function bossNeeds(queue, details) {
  const groups = new Map();
  for (const item of Array.isArray(queue) ? queue : []) {
    if (!item || item.kind !== 'talent' || !Number.isInteger(item.from) || !Number.isInteger(item.to)) continue;
    const costs = details?.characters?.[item.char]?.costs?.talent || {};
    for (let l = item.from + 1; l <= item.to; l++) {
      for (const [id, n] of costs[`lvl${l}`] || []) {
        if (!isBoss(id) || !(n > 0)) continue;
        const boss = bossOf(details?.materials?.[id]) || { id: UNKNOWN, name: 'Source unknown' };
        if (!groups.has(boss.id)) groups.set(boss.id, { bossId: boss.id, name: boss.name, materials: [], chars: [] });
        const g = groups.get(boss.id);
        const m = g.materials.find((x) => x.id === id);
        if (m) m.need += n; else g.materials.push({ id, need: n });
        if (!g.chars.includes(item.char)) g.chars.push(item.char);
      }
    }
  }
  return [...groups.values()];
}

// Rader til siden: [{ bossId, name, state: 'needed'|'skip'|'done'|'open', price: number | null, noRuns, needs }].
// needs = resultatet fra bossNeeds, bosses = [{ id, name }], done = id-er som er tatt denne uka (i rekkefølge).
// rules = { runs, cost, after } (standard: Genshin). needsKnown false (ingen oppgraderingsplan) gir 'open' i stedet for needed/skip.
// Sortering: trengte og åpne først (flest materialer først), så tatte, og bosser ingen trenger sist.
// En tatt boss er alltid 'done' og blir aldri åpen igjen før uka skifter. Etter de rabatterte koster resten `after`.
export function bossList(needs, bosses, done = [], rules = { runs: DISCOUNTED_RUNS, cost: BOSS_RUN, after: FULL_PRICE }, needsKnown = true) {
  const ticked = [...new Set(Array.isArray(done) ? done : [])];
  const { runs = null, cost = null, after = null } = rules || {};
  const byId = new Map();
  for (const b of Array.isArray(bosses) ? bosses : []) if (b && b.id) byId.set(b.id, { bossId: b.id, name: b.name || b.id, needs: null });
  if (needsKnown) for (const n of Array.isArray(needs) ? needs : []) byId.set(n.bossId, { bossId: n.bossId, name: n.name, needs: n });
  for (const id of ticked) if (!byId.has(id)) byId.set(id, { bossId: id, name: id, needs: null });
  const left = discountLeft(ticked.length, runs);
  const noRuns = left === 0 && after === 0;
  const openPrice = left === null ? null : left > 0 ? cost : noRuns ? null : after;
  const rank = { needed: 0, open: 0, done: 1, skip: 2 };
  return [...byId.values()].map((r) => {
    const i = ticked.indexOf(r.bossId);
    const state = i >= 0 ? 'done' : !needsKnown ? 'open' : r.needs?.materials.length ? 'needed' : 'skip';
    const price = i >= 0 ? (runs === null ? null : i < runs ? cost : after || null) : openPrice;
    return { ...r, state, price, noRuns: i < 0 && noRuns };
  }).sort((a, b) => rank[a.state] - rank[b.state] || (b.needs?.materials.length || 0) - (a.needs?.materials.length || 0) || (a.bossId === UNKNOWN) - (b.bossId === UNKNOWN) || a.name.localeCompare(b.name));
}

// Bossene som er tatt denne uka (id-er), fra lagret { week, done }. Tom liste når uka har skiftet eller data mangler.
export function doneThisWeek(weekly, now, reset) {
  return weekly?.week === weekKey(now, reset) && Array.isArray(weekly.done) ? weekly.done : [];
}
