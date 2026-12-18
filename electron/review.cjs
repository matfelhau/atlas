// Review misreads (idé 74): verdier skanneren var usikker på, med valgene brukeren har tatt.
// Delt av main (lagring, IPC) og rendereren (src/scanReview.js). Ren logikk, testet i test/scan-review.test.cjs.
// Lagret form (store-nøkkel "review"):
//   { items: [{ id, char, field, screen, at, raw, value, conf, options }], choices: { 'char|field|raw': verdi | null } }
// null i choices = hoppet over (ikke spør igjen om samme tekst). Én åpen sak per karakter og felt.
const C = require('./scan-confidence.cjs');
const { SCREENS } = require('./scanlog.cjs');

const MAX_ITEMS = 50;
const MAX_CHOICES = 200;

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const idOf = (char, field) => `${char}|${field}`;
const keyOf = (char, field, raw) => `${char}|${field}|${raw}`;
const str = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n;

// Ren, gyldig sak eller null.
function cleanItem(x) {
  if (!isObj(x) || !str(x.char, 80) || !C.isField(x.field) || !str(x.raw, 40)) return null;
  if (!Number.isFinite(x.at) || x.at <= 0) return null;
  if (!C.validValue(x.field, x.value)) return null;
  if (!Number.isInteger(x.conf) || x.conf < 0 || x.conf > 100) return null;
  const screen = x.screen == null ? null : x.screen;
  if (screen !== null && !SCREENS.includes(screen)) return null;
  const options = (Array.isArray(x.options) ? x.options : []).filter((o) => C.validValue(x.field, o)).slice(0, C.MAX_OPTIONS);
  return { id: idOf(x.char, x.field), char: x.char, field: x.field, screen, at: x.at, raw: x.raw, value: x.value, conf: x.conf, options };
}

// Renser lagret form: ugyldige saker og valg droppes, nyeste først, maks 50 saker og 200 valg.
function read(raw) {
  const r = isObj(raw) ? raw : {};
  const seen = new Set();
  const items = [];
  for (const x of Array.isArray(r.items) ? r.items : []) {
    const it = cleanItem(x);
    if (!it || seen.has(it.id)) continue;
    seen.add(it.id);
    items.push(it);
  }
  items.sort((a, b) => b.at - a.at);
  const choices = {};
  for (const [k, v] of Object.entries(isObj(r.choices) ? r.choices : {})) {
    const [char, field, ...rest] = k.split('|');
    const text = rest.join('|');
    if (!char || !C.isField(field) || !text || text.length > 40) continue;
    if (v !== null && !C.validValue(field, v)) continue;
    choices[k] = v;
  }
  const keys = Object.keys(choices);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_CHOICES))) delete choices[k];
  return { items: items.slice(0, MAX_ITEMS), choices };
}

// Legger usikre verdier i listen. En ny sak for samme karakter og felt erstatter den gamle. Samme objekt tilbake når ingenting gyldig kom inn.
function hold(review, items, now) {
  const cur = read(review);
  const add = (Array.isArray(items) ? items : []).map((x) => cleanItem({ ...x, at: now })).filter(Boolean);
  if (!add.length) return review;
  const ids = new Set(add.map((i) => i.id));
  return read({ items: [...add, ...cur.items.filter((i) => !ids.has(i.id))], choices: cur.choices });
}

// Løser en sak. value: valgt verdi, eller null for å hoppe over. Gir { ok, review, item } eller { ok: false, error }.
// Valget huskes under char|felt|tekst, så samme feillesing ordnes av seg selv neste gang.
function resolve(review, id, value) {
  const cur = read(review);
  const item = cur.items.find((i) => i.id === id);
  if (!item) return { ok: false, error: 'This case is already closed.' };
  if (value !== null && !C.validValue(item.field, value)) return { ok: false, error: 'That value is not valid for this field.' };
  const choices = { ...cur.choices };
  delete choices[keyOf(item.char, item.field, item.raw)]; // nyeste valg sist
  choices[keyOf(item.char, item.field, item.raw)] = value;
  return { ok: true, item, review: read({ items: cur.items.filter((i) => i.id !== id), choices }) };
}

// Husket valg for en feillesing: { has, value }. value er null når den ble hoppet over.
function choiceFor(review, char, field, raw) {
  const c = read(review).choices;
  const k = keyOf(char, field, raw);
  return Object.hasOwn(c, k) ? { has: true, value: c[k] } : { has: false, value: null };
}

// Brukeren rettet feltet for hånd: husk ingenting for det, og lukk en åpen sak.
function forget(review, char, field) {
  const cur = read(review);
  const prefix = `${char}|${field}|`;
  const choices = Object.fromEntries(Object.entries(cur.choices).filter(([k]) => !k.startsWith(prefix)));
  const items = cur.items.filter((i) => !(i.char === char && i.field === field));
  if (items.length === cur.items.length && Object.keys(choices).length === Object.keys(cur.choices).length) return review;
  return { items, choices };
}

// Fagnavn for feltet, med liten forbokstav (store bokstaver bare i forkortelser).
const STAT = { hp: 'max HP', atk: 'ATK', def: 'DEF', em: 'elemental mastery', cr: 'CRIT rate', cd: 'CRIT DMG', er: 'energy recharge', heal: 'healing bonus', physical: 'physical DMG bonus' };
function fieldName(field) {
  if (field === 'level') return 'level';
  if (field === 'cons') return 'constellation';
  if (field === 'talents') return 'talents';
  if (field === 'weapon.level') return 'weapon level';
  if (field === 'weapon.refinement') return 'refinement';
  const k = String(field).slice(5);
  return STAT[k] || (k ? `${k} DMG bonus` : 'value');
}

module.exports = { MAX_ITEMS, MAX_CHOICES, read, hold, resolve, choiceFor, forget, fieldName, idOf, keyOf };
