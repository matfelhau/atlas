// Delt farming: det som gjenstår i oppgraderingskøen, gruppert etter hvor materialene dropper. Rene funksjoner
// (testes i test/shared-farming.test.mjs). Bare Genshin akkurat nå; andre spill kommer via egne spillfiler.
import { valid, bookTier, isBoss, levelExp, domainOpen, SERVER, DOMAIN_RUN, BOSS_RUN, BOOKS_PER_RUN, EXP_PER_RUN } from './upgrades.js';

const dayNum = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
const MORA = 202;
const SERIES = /^(?:Teachings of|Guide to|Philosophies of) (.+)$/;
import { bossOf, DISCOUNTED_RUNS, FULL_PRICE } from './weeklyBosses.js';

const KIND_ORDER = { domain: 0, 'weekly-boss': 1, boss: 2, leyline: 3, other: 4 };

// Hvor mange serverdøgn til domenet åpner (0 = i dag). Uten ukedager er det alltid åpent.
function daysUntilOpen(now, weekdays, server) {
  for (let i = 0; i < 7; i++) if (domainOpen(+now + i * 86400000, weekdays, server)) return i;
  return 7;
}

// Hvor et materiale dropper, eller null for Mora (regnes ikke med, som i stepCost). Ukjent kilde gir kind 'other'.
function sourceOf(id, details) {
  if (id === MORA) return null;
  const mat = details?.materials?.[id];
  if (!mat) return { kind: 'other', id: 'other', name: 'Other' };
  const tier = bookTier(id, details.materials);
  if (tier) {
    const series = SERIES.exec(mat.name)?.[1] || mat.name;
    const weekdays = (mat.days || []).map((d) => dayNum[d]).filter((d) => d != null);
    return { kind: 'domain', id: `books-${series.toLowerCase().replace(/\W+/g, '-')}`, name: `${series} books`, ...(weekdays.length && weekdays.length < 7 ? { weekdays } : {}), tier };
  }
  if (isBoss(id)) {
    const boss = bossOf(mat); // ukebossen fra datafilen (#117); uten den blir materialet sin egen gruppe
    return boss ? { kind: 'weekly-boss', id: `weekly-${boss.id}`, name: boss.name } : { kind: 'weekly-boss', id: `weekly-${id}`, name: mat.name };
  }
  return { kind: 'other', id: 'other', name: 'Other' };
}

// groupBySource(queue, details, now, server) -> [{ source, chars, items, runs, resin, separate, openToday }]
// Uløste behov per gruppe. resin = delte runder; separate = summen av hver karakters egne runder (resin).
// Alt er estimat (DOMAIN_RUN, BOSS_RUN, BOOKS_PER_RUN, EXP_PER_RUN). Bag-tall brukes ikke.
// discount = rabatterte ukeboss-runder igjen denne uka (#117): de første koster BOSS_RUN, resten FULL_PRICE, i listens rekkefølge.
export function groupBySource(queue, details, now = Date.now(), server = SERVER, discount = DISCOUNTED_RUNS) {
  const groups = new Map();
  const add = (source, char, materialId, need, unit) => {
    if (!(need > 0)) return;
    let g = groups.get(source.id);
    if (!g) groups.set(source.id, g = { source, chars: new Map(), items: new Map() });
    g.items.set(materialId, (g.items.get(materialId) || 0) + need);
    g.chars.set(char, (g.chars.get(char) || 0) + unit);
  };
  for (const item of (queue || []).filter(valid)) {
    if (item.kind === 'level') {
      add({ kind: 'leyline', id: 'leyline', name: 'Ley line · EXP' }, item.char, 'exp', levelExp(item.from, item.to), levelExp(item.from, item.to));
      continue;
    }
    const costs = details?.characters?.[item.char]?.costs?.talent || {};
    for (let l = item.from + 1; l <= item.to; l++) {
      for (const [id, n] of costs[`lvl${l}`] || []) {
        const src = sourceOf(id, details);
        if (!src) continue;
        // Bøker teller i grønne bøker, ukentlig boss i én runde per nivå (som stepCost), resten bare som behov.
        const unit = src.kind === 'domain' ? n * src.tier : src.kind === 'weekly-boss' ? 1 : 0;
        const { tier, ...source } = src; // eslint-disable-line no-unused-vars
        add(source, item.char, id, n, unit);
      }
    }
  }
  const out = [...groups.values()].map(({ source, chars, items }) => {
    const units = [...chars.values()];
    const total = units.reduce((s, u) => s + u, 0);
    let runs = 0;
    let separate = 0;
    let resin = 0;
    if (source.kind === 'domain') { runs = Math.ceil(total / BOOKS_PER_RUN); resin = runs * DOMAIN_RUN; separate = units.reduce((s, u) => s + Math.ceil(u / BOOKS_PER_RUN) * DOMAIN_RUN, 0); }
    else if (source.kind === 'leyline') { runs = Math.ceil(total / EXP_PER_RUN); resin = runs * DOMAIN_RUN; separate = units.reduce((s, u) => s + Math.ceil(u / EXP_PER_RUN) * DOMAIN_RUN, 0); }
    else if (source.kind === 'weekly-boss') { runs = total; resin = runs * BOSS_RUN; separate = resin; } // full pris, ingen kjent deling (#117)
    const sorted = (source.weekdays || []).slice().sort((a, b) => a - b);
    return {
      source: sorted.length ? { ...source, weekdays: sorted } : source,
      chars: [...chars.keys()],
      items: [...items].map(([materialId, need]) => ({ materialId, need })),
      runs, resin, separate,
      openToday: source.kind === 'domain' ? domainOpen(now, source.weekdays, server) : true,
      opensIn: source.kind === 'domain' ? daysUntilOpen(now, source.weekdays, server) : 0,
    };
  });
  // Other (ukjent kilde) er ikke et farmested, så den står alltid sist.
  out.sort((a, b) => (a.source.kind === 'other') - (b.source.kind === 'other') || b.chars.length - a.chars.length || a.opensIn - b.opensIn || KIND_ORDER[a.source.kind] - KIND_ORDER[b.source.kind] || a.source.id.localeCompare(b.source.id));
  let left = Number.isFinite(discount) ? Math.max(0, discount) : DISCOUNTED_RUNS;
  for (const g of out) {
    if (g.source.kind !== 'weekly-boss') continue;
    const cheap = Math.min(left, g.runs);
    left -= cheap;
    g.resin = cheap * BOSS_RUN + (g.runs - cheap) * FULL_PRICE;
    g.separate = g.resin; // en bossrunde deles ikke mellom karakterer på noen kjent måte
  }
  return out;
}

// Spart resin ved å ta de delte rundene først: sum av separate runder minus delte runder, aldri negativ.
export function resinSaved(groups) {
  const separate = (groups || []).reduce((s, g) => s + (g.separate || 0), 0);
  const shared = (groups || []).reduce((s, g) => s + (g.resin || 0), 0);
  return { separate, shared, saved: Math.max(0, separate - shared) };
}
