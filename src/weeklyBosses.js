// Ukentlige bosser: hvilke bosser som fortsatt dropper noe byggene dine trenger, og hva neste kamp koster.
// Rene funksjoner (testes i test/weekly-bosses.test.mjs). Lagring og ukenøkkel ligger i electron/weeklybosses.cjs.
import shared from '../electron/weeklybosses.cjs';
import { BOSS_RUN, isBoss } from './upgrades.js';

export const DISCOUNTED_RUNS = 3;
export const FULL_PRICE = 2 * BOSS_RUN; // 60 resin etter de tre rabatterte
export const UNKNOWN = 'unknown'; // bosser vi ikke vet kilden til, samlet i én gruppe

export const { weekKey, read, applyToggle } = shared;

// Antall rabatterte kamper igjen når `ticks` bosser er tatt.
export const discountLeft = (ticks) => Math.max(0, DISCOUNTED_RUNS - (Number.isFinite(ticks) ? ticks : 0));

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

// Rader til siden: [{ bossId, name, state: 'needed'|'skip'|'done', price: 30|60, needs }].
// needs = resultatet fra bossNeeds, bosses = [{ id, name }] fra allBosses, done = id-er som er tatt denne uka (i rekkefølge).
// Sortering: trengte først (flest materialer først), så tatte, og bosser ingen trenger sist.
// En tatt boss er alltid 'done' og blir aldri 'needed' igjen før uka skifter. Etter tre tatte koster resten full pris.
export function bossList(needs, bosses, done = []) {
  const ticked = [...new Set(Array.isArray(done) ? done : [])];
  const byId = new Map();
  for (const b of Array.isArray(bosses) ? bosses : []) if (b && b.id) byId.set(b.id, { bossId: b.id, name: b.name || b.id, needs: null });
  for (const n of Array.isArray(needs) ? needs : []) byId.set(n.bossId, { bossId: n.bossId, name: n.name, needs: n });
  for (const id of ticked) if (!byId.has(id)) byId.set(id, { bossId: id, name: id, needs: null });
  const open = discountLeft(ticked.length) > 0 ? BOSS_RUN : FULL_PRICE;
  const rank = { needed: 0, done: 1, skip: 2 };
  return [...byId.values()].map((r) => {
    const i = ticked.indexOf(r.bossId);
    const state = i >= 0 ? 'done' : r.needs?.materials.length ? 'needed' : 'skip';
    return { ...r, state, price: i >= 0 ? (i < DISCOUNTED_RUNS ? BOSS_RUN : FULL_PRICE) : open };
  }).sort((a, b) => rank[a.state] - rank[b.state] || (b.needs?.materials.length || 0) - (a.needs?.materials.length || 0) || (a.bossId === UNKNOWN) - (b.bossId === UNKNOWN) || a.name.localeCompare(b.name));
}

// Bossene som er tatt denne uka (id-er), fra lagret { week, done }. Tom liste når uka har skiftet eller data mangler.
export function doneThisWeek(weekly, now, reset) {
  return weekly?.week === weekKey(now, reset) && Array.isArray(weekly.done) ? weekly.done : [];
}
