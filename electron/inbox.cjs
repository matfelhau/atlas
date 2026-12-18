// Varslinnboks: de siste sendte/holdte varslene fra electron/notify.cjs, og hva som er lest.
// Delt av main.cjs (lagring) og rendereren (optimistisk oppdatering). Ren logikk, ingen timere.
const MAX_ITEMS = 20;
const MAX_READ = 100;
const STATUS = ['sent', 'held'];
const { TYPES } = require('./notify.cjs');

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
// Lenke til en side i appen: bare "#/..." godtas, ellers ingen lenke.
const href = (v) => { const h = str(v, 200); return h.startsWith('#/') ? { href: h } : {}; };

// Leser lagret/ukjent form til { items, read }. Ugyldige oppføringer droppes.
function read(raw) {
  const r = isObj(raw) ? raw : {};
  const seen = new Set();
  const items = [];
  for (const x of Array.isArray(r.items) ? r.items : []) {
    if (!isObj(x) || typeof x.key !== 'string' || !x.key || seen.has(x.key) || !TYPES.includes(x.type) || !Number.isFinite(x.at) || !STATUS.includes(x.status)) continue;
    seen.add(x.key);
    items.push({ key: x.key, type: x.type, game: str(x.game, 40), title: str(x.title, 200), body: str(x.body, 400), ...href(x.href), at: x.at, status: x.status });
  }
  items.sort((a, b) => b.at - a.at);
  const keep = new Set(items.map((i) => i.key));
  return { items: items.slice(0, MAX_ITEMS), read: [...new Set((Array.isArray(r.read) ? r.read : []).filter((k) => typeof k === 'string' && keep.has(k)))].slice(0, MAX_READ) };
}

// Legger sendte/holdte hendelser i innboksen. Samme nøkkel finnes bare én gang: holdt -> sendt oppdaterer
// status og tid, ellers beholdes den første. Returnerer samme objekt hvis ingenting endret seg.
function record(inbox, events, status, now) {
  const cur = read(inbox);
  if (!STATUS.includes(status) || !Number.isFinite(now) || !Array.isArray(events)) return inbox;
  const items = cur.items.map((i) => ({ ...i }));
  let changed = false;
  for (const e of events) {
    if (!isObj(e) || typeof e.key !== 'string' || !e.key || !TYPES.includes(e.type)) continue;
    const at = items.findIndex((i) => i.key === e.key);
    if (at >= 0) {
      if (items[at].status === 'held' && status === 'sent') { items[at].status = 'sent'; items[at].at = now; changed = true; }
      continue;
    }
    items.push({ key: e.key, type: e.type, game: str(e.game, 40), title: str(e.title, 200), body: str(e.body, 400), ...href(e.href), at: now, status });
    changed = true;
  }
  if (!changed) return inbox;
  return read({ items, read: cur.read });
}

// Marker som lest: 'all' eller en liste med nøkler. null ved ugyldig input (ingenting lagres).
function applyRead(inbox, value) {
  const cur = read(inbox);
  let keys;
  if (value === 'all') keys = cur.items.map((i) => i.key);
  else if (Array.isArray(value) && value.every((k) => typeof k === 'string')) keys = value;
  else return null;
  const known = new Set(cur.items.map((i) => i.key));
  return { items: cur.items, read: [...new Set([...cur.read, ...keys.filter((k) => known.has(k))])] };
}

module.exports = { MAX_ITEMS, read, record, applyRead };
