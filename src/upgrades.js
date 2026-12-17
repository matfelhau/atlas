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
export const MAX_LEVEL = 90;

const expAt = (level) => EXP_BRACKETS.filter(([from]) => level >= from).pop()[1];

// Erfaring for å gå fra nivå `from` til `to`.
export function levelExp(from, to) {
  let sum = 0;
  for (let l = Math.max(1, from); l < to; l++) sum += expAt(l);
  return sum;
}

// Bøker (104301-104318) kommer i tre trinn per serie; regn alt om til grønne (1 / 3 / 9).
const isBook = (id) => id >= 104301 && id <= 104318;
const bookTier = (id) => [1, 3, 9][(id - 104301) % 3];
// Ukentlig boss-materiale i talentkostnader (113xxx).
const isBoss = (id) => id >= 113000 && id < 114000;

const dayNum = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

// Er oppgaven gyldig? Talent 1-10 (to > from), nivå 1-90.
export function valid(item) {
  if (!item || typeof item.char !== 'string' || !item.char) return false;
  const { from, to } = item;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to <= from) return false;
  if (item.kind === 'talent') return [0, 1, 2].includes(item.slot) && to <= 10;
  return item.kind === 'level' && to <= MAX_LEVEL;
}

// Kostnad for ett steg: { resin, days } der days er ukedager (0 = søndag) eller null når alle dager passer.
// `details` er genshin-details.json (characters[slug].costs.talent, materials).
export function stepCost(item, details) {
  if (!valid(item)) return { resin: 0, days: null };
  if (item.kind === 'level') return { resin: Math.ceil(levelExp(item.from, item.to) / EXP_PER_RUN) * DOMAIN_RUN, days: null };
  const costs = details?.characters?.[item.char]?.costs?.talent || {};
  let books = 0;
  let boss = 0;
  let days = null;
  for (let l = item.from + 1; l <= item.to; l++) {
    for (const [id, n] of costs[`lvl${l}`] || []) {
      if (isBook(id)) {
        books += n * bookTier(id);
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
export function finishDates(costs, perDay = RESIN_PER_DAY, from = Date.now(), server = SERVER) {
  const left = costs.map((c) => Math.max(0, c.resin || 0));
  const done = left.map(() => null);
  const start = serverDay(from, server);
  let pool = 0;
  for (let i = 0; i < 400 && done.some((d, k) => d === null); i++) {
    const day = start + i;
    pool += Math.max(0, perDay);
    const wd = weekdayOf(day);
    costs.forEach((c, k) => {
      if (done[k] !== null) return;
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
