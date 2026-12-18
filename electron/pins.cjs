// Pins, nylig besøkt og favorittspill: én felles validering for main (set-pins) og renderer (src/pins.js).
// Testes i test/pins.test.cjs. Lagret form (store.data.pins):
// { version: 1, pinned: [{ game, id }], recents: [{ href, at }], favourites: [spillId] }
// Pins gjelder på tvers av spill. recents er nyeste først. favourites styrer rekkefølgen i venstre rail.
// Main kjenner bare spill-id-ene; om en figur fortsatt finnes sjekkes i renderer (src/pins.js), så en fjernet figur ignoreres.

const VERSION = 1;
const PINNED_MAX = 12;
const RECENTS_MAX = 20;
const HREF_MAX = 200;
// Hjemsider utenfor spillene som kan komme i "Recently viewed".
const PAGES = ['insights', 'records', 'collection', 'pulls', 'achievements', 'profile', 'compare', 'timeline', 'report', 'wrapped'];

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const eid = (v) => typeof v === 'string' && v.length > 0 && v.length <= 80;

const emptyPins = () => ({ version: VERSION, pinned: [], recents: [], favourites: [] });

// "#/game/genshin/characters/Furina/talents" -> ['game', 'genshin', ...]. Samme regler som parseRoute i src/nav.js.
const parts = (href) => href.replace(/^#\/?/, '').split('/').filter(Boolean).map((p) => {
  try { return decodeURIComponent(p); } catch { return p; }
});

// Er hashen en side som huskes? Spillsider (med kjent spill) og et fast sett hjemsider.
function recordable(href, gameIds) {
  if (typeof href !== 'string' || href.length > HREF_MAX || !href.startsWith('#/') || /[\s?]/.test(href)) return false;
  const [page, id] = parts(href);
  if (page === 'game') return gameIds.includes(id);
  return PAGES.includes(page);
}

// Nøkkel for å fjerne duplikater: alle fanene til én figur er samme innslag; ellers selve hashen.
function recentKey(href) {
  const [page, game, tab, item] = parts(href);
  return page === 'game' && tab === 'characters' && item ? `char:${game}/${item}` : href;
}

const cleanChar = (c, gameIds) => (plain(c) && gameIds.includes(c.game) && eid(c.id) ? { game: c.game, id: c.id } : null);

// Renser hele objektet: ukjente spill, ugyldige hasher, duplikater og for mange innslag droppes. Endrer ikke input.
// games: [{ id }] fra spill-registeret. Gir null når value ikke er et objekt.
function applyPins(current, games, value) {
  if (!plain(value) || !Array.isArray(games)) return null;
  const gameIds = games.map((g) => g.id);
  const pinned = [];
  const seen = new Set();
  for (const p of Array.isArray(value.pinned) ? value.pinned : []) {
    const c = cleanChar(p, gameIds);
    const k = c && `${c.game}/${c.id}`;
    if (!c || seen.has(k)) continue;
    seen.add(k);
    if (pinned.length < PINNED_MAX) pinned.push(c);
  }
  const recents = [];
  const keys = new Set();
  const list = (Array.isArray(value.recents) ? value.recents : [])
    .filter((r) => plain(r) && recordable(r.href, gameIds) && Number.isFinite(r.at) && r.at > 0)
    .map((r) => ({ href: r.href, at: Math.floor(r.at) }))
    .sort((a, b) => b.at - a.at);
  for (const r of list) {
    const k = recentKey(r.href);
    if (keys.has(k)) continue;
    keys.add(k);
    if (recents.length < RECENTS_MAX) recents.push(r);
  }
  const favourites = [...new Set(Array.isArray(value.favourites) ? value.favourites.filter((g) => gameIds.includes(g)) : [])];
  return { ...(plain(current) ? current : {}), version: VERSION, pinned, recents, favourites };
}

// Lagret verdi fra en gammel eller manglende datafil: alltid et komplett objekt.
function readPins(raw) {
  const p = plain(raw) ? raw : {};
  return {
    ...emptyPins(),
    ...p,
    version: VERSION,
    pinned: Array.isArray(p.pinned) ? p.pinned : [],
    recents: Array.isArray(p.recents) ? p.recents : [],
    favourites: Array.isArray(p.favourites) ? p.favourites : [],
  };
}

module.exports = { VERSION, PINNED_MAX, RECENTS_MAX, PAGES, emptyPins, recordable, recentKey, applyPins, readPins };
