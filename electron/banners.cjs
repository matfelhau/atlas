// Bannere som er oppe i Genshin. Kilden er paimon.moe sin bannerliste på GitHub, som oppdateres
// hver patch. Vi tolker teksten selv (kjører den aldri), lagrer siste gode liste i datamappen
// og har en innebygd kopi, så appen viser noe også uten nett.
const fs = require('fs');
const path = require('path');

const SOURCE = 'https://raw.githubusercontent.com/MadeBaruna/paimon-moe/main/src/data/banners.js';
const EVERY = 6 * 60 * 60 * 1000;
// Slik paimon.moe selv leser tidene: start er servertid (Europa, UTC+1), men med
// "timezoneDependent" er den UTC+8 (oppdateringen skjer samtidig overalt). Slutt er servertid,
// men med "timezoneDependentEnd" UTC+8.
const SERVER = 1;
const CHINA = 8;
// Hold bare bannere fra den siste tiden og fremover.
const KEEP = 60 * 24 * 60 * 60 * 1000;

function toMs(s, offset) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(s || '');
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - offset, +m[5], +m[6]);
}

// Leser figurbannerne ut av banners.js. Kommenterte bannere (dobbeltbanner nr. 2) hoppes over.
function parse(text, now = Date.now(), keep = KEEP) {
  if (typeof text !== 'string') return [];
  const clean = text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !/^\s*\/\//.test(l))
    .join('\n');
  const a = clean.indexOf('characters: [');
  const b = clean.indexOf('weapons: [', a);
  if (a < 0 || b < 0) return [];
  const out = [];
  for (const block of clean.slice(a, b).match(/\{[^{}]*\}/g) || []) {
    const str = (k) => (new RegExp(`\\b${k}:\\s*(['"])(.*?)\\1`).exec(block) || [])[2];
    const ids = (k) => {
      const m = new RegExp(`\\b${k}:\\s*\\[([^\\]]*)\\]`).exec(block);
      return m ? [...m[1].matchAll(/['"]([a-z0-9_]+)['"]/g)].map((x) => x[1]) : [];
    };
    const flag = (k) => new RegExp(`\\b${k}:\\s*true`).test(block);
    const start = toMs(str('start'), flag('timezoneDependent') ? CHINA : SERVER);
    const end = toMs(str('end'), flag('timezoneDependentEnd') ? CHINA : SERVER);
    const featured = ids('featured');
    if (!start || !end || end <= start || !featured.length || end < now - keep) continue;
    out.push({
      name: String(str('name') || '').slice(0, 80),
      version: str('version') || null,
      start,
      end,
      featured,
      featuredRare: ids('featuredRare'),
    });
  }
  return out.sort((x, y) => x.start - y.start);
}

// Når hver figur sist var på et banner som er over (slutt-tid og versjon), så ønskelisten kan si
// "Last banner 6.1". Bannere som slutter etter hentingen ligger uansett i den vanlige listen.
function lastRuns(list, now = Date.now()) {
  const out = {};
  for (const b of list) if (b.end <= now) for (const id of [...b.featured, ...b.featuredRare]) {
    if (!out[id] || b.end > out[id].end) out[id] = { end: b.end, version: b.version };
  }
  return out;
}

// Alle avsluttede runder per figur: { id: [{ start, end }] }, til rerun-prognosen (src/rerun.js).
function allRuns(list, now = Date.now()) {
  const out = {};
  for (const b of list) if (b.end <= now) for (const id of [...b.featured, ...b.featuredRare]) (out[id] ||= []).push({ start: b.start, end: b.end });
  return out;
}

class Banners {
  // fetcher: (url) => Promise<Response>, i appen Electron sin net.fetch.
  constructor(dir, fetcher, onChange, snapshot = path.join(__dirname, 'banners-snapshot.json')) {
    this.file = path.join(dir, 'banners.json');
    this.fetcher = fetcher;
    this.onChange = onChange;
    this.timer = null;
    const cached = Banners.read(this.file);
    this.data = Banners.newest(cached, Banners.read(snapshot));
    this.checkedAt = cached?.updated > 0 ? cached.updated : null; // siste vellykkede henting; den innebygde kopien teller ikke
  }

  // Den nyeste av cachen og den innebygde kopien, så en gammel cache ikke vinner over en
  // nyere kopi fra en appoppdatering når hentingen feiler.
  static newest(...list) {
    const found = list.filter(Boolean);
    if (!found.length) return { genshin: [], updated: 0 };
    return found.reduce((a, b) => ((b.updated || 0) > (a.updated || 0) ? b : a));
  }

  static read(file) {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      return Array.isArray(d.genshin) ? d : null;
    } catch {
      return null;
    }
  }

  async refresh() {
    try {
      const res = await this.fetcher(SOURCE);
      if (!res.ok) return false;
      const text = await res.text();
      const list = parse(text);
      if (!list.length) return false;
      const full = parse(text, Date.now(), Infinity);
      this.data = { genshin: list, last: lastRuns(full), runs: allRuns(full), updated: Date.now() };
      this.checkedAt = this.data.updated;
      const tmp = this.file + '.tmp';
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      fs.renameSync(tmp, this.file);
      this.onChange?.();
      return true;
    } catch {
      return false; // uten nett: behold det vi har
    }
  }

  start() {
    this.refresh();
    this.timer = setInterval(() => this.refresh(), EVERY);
  }

  stop() {
    clearInterval(this.timer);
  }
}

module.exports = Banners;
module.exports.parse = parse;
module.exports.lastRuns = lastRuns;
module.exports.allRuns = allRuns;
module.exports.SOURCE = SOURCE;
