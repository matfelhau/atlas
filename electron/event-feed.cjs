// Åpne events i Genshin. Kilden er paimon.moe sin eventliste på GitHub (samme repo som bannerne).
// Den har navn og tider, men ingen belønningsbeløp: beløp legger brukeren inn selv (aldri oppdiktet).
// Vi tolker teksten selv (kjører den aldri), lagrer siste gode liste i datamappen og har en
// innebygd kopi, så appen viser noe også uten nett.
const fs = require('fs');
const path = require('path');

const SOURCE = 'https://raw.githubusercontent.com/MadeBaruna/paimon-moe/main/src/data/events.js';
const EVERY = 6 * 60 * 60 * 1000;
// Som paimon.moe: servertid er Europa (UTC+1), men med "timezoneDependent" er tidene UTC+8.
const SERVER = 1;
const CHINA = 8;
// Behold events som sluttet nylig (for "Done"), ikke hele historikken.
const KEEP = 3 * 24 * 60 * 60 * 1000;

function toMs(s, offset) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(s || '');
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - offset, +m[5], +m[6]);
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

// Stabil id: navn + sluttdato, så den samme eventet beholder avhaking mellom hentinger.
const idOf = (name, end) => `g-${slug(name)}-${new Date(end).toISOString().slice(0, 10)}`;

function parse(text, now = Date.now(), keep = KEEP) {
  if (typeof text !== 'string') return [];
  const clean = text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !/^\s*\/\//.test(l))
    .join('\n');
  const a = clean.indexOf('events = [');
  if (a < 0) return [];
  const out = [];
  for (const block of clean.slice(a).match(/\{[^{}]*\}/g) || []) {
    const str = (k) => (new RegExp(`\\b${k}:\\s*(?:'([^']*)'|"([^"]*)")`).exec(block) || []).slice(1).find((x) => x !== undefined);
    const offset = /\btimezoneDependent:\s*true/.test(block) ? CHINA : SERVER;
    const name = String(str('name') || '').trim().slice(0, 80);
    const start = toMs(str('start'), offset);
    const end = toMs(str('end'), offset);
    if (!name || !start || !end || end <= start || end < now - keep) continue;
    out.push({ id: idOf(name, end), name, start, end });
  }
  return out.sort((x, y) => x.end - y.end);
}

class EventFeed {
  // fetcher: (url) => Promise<Response>, i appen Electron sin net.fetch.
  constructor(dir, fetcher, onChange, snapshot = path.join(__dirname, 'events-snapshot.json')) {
    this.file = path.join(dir, 'events.json');
    this.fetcher = fetcher;
    this.onChange = onChange;
    this.timer = null;
    this.data = EventFeed.newest(EventFeed.read(this.file), EventFeed.read(snapshot));
  }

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
      const list = parse(await res.text());
      if (!list.length) return false;
      this.data = { genshin: list, updated: Date.now() };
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

module.exports = EventFeed;
module.exports.parse = parse;
module.exports.idOf = idOf;
module.exports.SOURCE = SOURCE;
