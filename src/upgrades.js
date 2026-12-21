// Oppgraderingsplan: én prioritert kø på tvers av karakterer. Rene funksjoner (testes i test/upgrades.test.mjs).
// En oppgave: { id, char, kind: 'talent' | 'level', slot (0-2, bare talent), from, to }.

// Antakelser for harseprisen (spillet oppgir dem ikke i datafilene). Alt er grove snittverdier.
export const RESIN_PER_DAY = 160;
export const DOMAIN_RUN = 20;         // ett talent-domene (eller ley line) koster 20 resin per runde
export const BOSS_RUN = 30;           // ukentlig boss: 30 resin (de tre første per uke er rabattert)
export const BOOKS_PER_RUN = 6.6;     // snitt ~2.2 lilla bøker per runde = ~6.6 grønne
export const EXP_PER_RUN = 40000;     // én ley line-runde (20 resin) gir ca. 40 000 erfaring
// Grov erfaring per nivå: [nivå fra og med, erfaring for å komme ett nivå videre].
const EXP_BRACKETS = [[1, 1500], [20, 4500], [40, 10000], [50, 16000], [60, 24000], [70, 32000], [80, 60000]];
import plan from '../electron/plan.cjs';

// Samme validering som main-prosessen (electron/plan.cjs).
export const { valid, MAX_LEVEL, MAX_ITEMS } = plan;

const expAt = (level) => EXP_BRACKETS.filter(([from]) => level >= from).pop()[1];

// Erfaring for å gå fra nivå `from` til `to`.
export function levelExp(from, to) {
  let sum = 0;
  for (let l = Math.max(1, from); l < to; l++) sum += expAt(l);
  return sum;
}

// Talentbøker kommer i tre trinn per serie (Teachings / Guide / Philosophies); regn alt om til
// grønne (1 / 3 / 9). Kjennes igjen på navnet i materials, så nye serier (104320 og oppover) virker.
const BOOK_TIER = { Teachings: 1, Guide: 3, Philosophies: 9 };
export const bookTier = (id, materials) => BOOK_TIER[String(materials?.[id]?.name || '').split(' ')[0]] || 0;

// Only direct neighbours in the same talent book series can be crafted.
export function bookConversions(materials) {
  const series = new Map();
  for (const [id, material] of Object.entries(materials || {})) {
    const name = /^(?:Teachings of|Guide to|Philosophies of) (.+)$/.exec(material?.name)?.[1];
    if (!name) continue;
    if (!series.has(name)) series.set(name, {});
    series.get(name)[bookTier(id, materials)] = id;
  }
  const pairs = [];
  for (const books of series.values()) {
    for (const tier of [1, 3]) {
      const from = books[tier], to = books[tier * 3];
      if (from && to) pairs.push({ from, to, ratio: 3 });
    }
  }
  return pairs;
}

// Ukentlig boss-materiale i talentkostnader (113xxx).
export const isBoss = (id) => id >= 113000 && id < 114000;

const dayNum = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

// Kostnad for ett steg: { resin, days } der days er ukedager (0 = søndag) eller null når alle dager passer.
// Nivåsteg er et anslag (snitt erfaring per runde). Ukjent kostnad gir { resin: null, days: null, unknown: true }:
// ugyldig steg, eller et talentsteg der costs.talent mangler eller mangler lvl{N} for et nivå i from+1..to.
// `details` er genshin-details.json (characters[slug].costs.talent, materials).
export function stepCost(item, details) {
  if (!valid(item)) return { resin: null, days: null, unknown: true };
  if (item.kind === 'level') return { resin: Math.ceil(levelExp(item.from, item.to) / EXP_PER_RUN) * DOMAIN_RUN, days: null };
  const costs = details?.characters?.[item.char]?.costs?.talent || {};
  for (let l = item.from + 1; l <= item.to; l++) if (!Array.isArray(costs[`lvl${l}`])) return { resin: null, days: null, unknown: true };
  let books = 0;
  let boss = 0;
  let days = null;
  for (let l = item.from + 1; l <= item.to; l++) {
    for (const [id, n] of costs[`lvl${l}`]) {
      const tier = bookTier(id, details?.materials);
      if (tier) {
        books += n * tier;
        const d = details?.materials?.[id]?.days;
        if (!days && d?.length && d.length < 7) days = d.map((x) => dayNum[x]).filter((x) => x != null);
      } else if (isBoss(id)) boss += 1;
    }
  }
  // Ett bosskamp per nivå som trenger ukentlig materiale (grovt).
  const resin = Math.ceil(books / BOOKS_PER_RUN) * DOMAIN_RUN + boss * BOSS_RUN;
  return { resin, days };
}

const HOUR = 3600000;
const DAY = 24 * HOUR;
// Spillets døgn bytter klokka `reset` (standard 04:00) i servertid, `offset` timer fra UTC (Europa +1, Asia +8).
export const SERVER = { reset: 4, offset: 1 };

// Serverdøgnet en tid ligger i, som dagnummer siden 1970-01-01 (i serverens døgn).
export function serverDay(date, { reset, offset } = SERVER) {
  return Math.floor((+date + (offset - reset) * HOUR) / DAY);
}
// "YYYY-MM-DD" for serverdøgnet.
export const dayKey = (day) => new Date(day * DAY).toISOString().slice(0, 10);
// Ukedag (0 = søndag) for serverdøgn.
const weekdayOf = (day) => (day + 4) % 7; // 1970-01-01 var torsdag

// Er domenet åpent i dette serverdøgnet? Søndag er alt åpent; uten ukedager (null/tom) er det alltid åpent.
export function domainOpen(date, weekdays, server = SERVER) {
  const d = weekdayOf(serverDay(date, server));
  if (d === 0 || !weekdays?.length) return true;
  return weekdays.includes(d);
}

// Ferdigdato per oppgave. `costs` er [{ resin, days }] i køens rekkefølge. Resin kommer inn `perDay` hver dag
// (første dag teller med) og brukes i køens rekkefølge på dager domenet er åpent; blokkerte oppgaver slipper
// de neste forbi. Gir "YYYY-MM-DD" per oppgave (null om det ikke blir ferdig innen 400 dager).
// En oppgave med ukjent kostnad (resin null) hoppes over og får dato null; de andre dateres som vanlig.
// When the whole plan is done: the latest finish date among the steps with a known cost, not the last row
// (a later row can finish first when its materials are open on more weekdays). null while any known step has no date.
export function planDone(dates, costs) {
  const known = (dates || []).filter((_, n) => !costs?.[n]?.unknown);
  return known.length && known.every(Boolean) ? known.reduce((m, d) => (d > m ? d : m)) : null;
}

export function finishDates(costs, perDay = RESIN_PER_DAY, from = Date.now(), server = SERVER) {
  const left = costs.map((c) => Math.max(0, c.resin || 0));
  const done = left.map(() => null);
  const skip = costs.map((c) => c.resin === null || c.resin === undefined);
  const start = serverDay(from, server);
  let pool = 0;
  for (let i = 0; i < 400 && done.some((d, k) => d === null && !skip[k]); i++) {
    const day = start + i;
    pool += Math.max(0, perDay);
    const wd = weekdayOf(day);
    costs.forEach((c, k) => {
      if (done[k] !== null || skip[k]) return;
      const open = wd === 0 || !c.days?.length || c.days.includes(wd);
      if (open) {
        const use = Math.min(pool, left[k]);
        left[k] -= use;
        pool -= use;
        if (left[k] <= 0) done[k] = dayKey(day);
      }
    });
  }
  return done;
}

// Flytt element `index` ett steg opp eller ned. Gir ny liste; ugyldig flytt gir uendret kopi.
export function move(list, index, dir) {
  const copy = [...(list || [])];
  const to = index + (dir === 'up' ? -1 : dir === 'down' ? 1 : 0);
  if (!Number.isInteger(index) || index < 0 || index >= copy.length || to < 0 || to >= copy.length || to === index) return copy;
  [copy[index], copy[to]] = [copy[to], copy[index]];
  return copy;
}
