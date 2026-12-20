// Delt validering og lagring for Home journal (idé 72): brukes av main.cjs (set-home-journal, home-shot-read)
// og av renderen (src/homeJournal.js). Lagret form (store-nøkkel "homeJournal"):
//   { [spill]: [{ id, name, started, finished, steps: [{ id, label, done }], need: [{ name, count }], shots: [{ path, day }] }] }
// Bildene lagres aldri, bare stien og filens dato. Testes i test/home-journal-store.test.cjs.
const fs = require('fs');
const { validDay } = require('./goals.cjs');

const MAX_PROJECTS = 30;
const MAX_STEPS = 20;
const MAX_NEED = 20;
const MAX_SHOTS = 12;
const MAX_NAME = 60;
const MAX_STEP = 80;
const MAX_ITEM = 40;
const MAX_ID = 40;
const MAX_PATH = 500;
const MAX_COUNT = 999;
const MAX_SHOT_BYTES = 15 * 1024 * 1024;
const SHOT_EXT = ['png', 'jpg', 'jpeg', 'webp'];
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const text = (v, max) => {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\s+/g, ' ').trim();
  return t && t.length <= max ? t : null;
};
// Teksten kuttes til makslengden i stedet for å avvises (navn og etiketter brukeren har skrevet).
const cut = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max).trim() : '');

const extOf = (p) => {
  const m = /\.([A-Za-z0-9]+)$/.exec(p);
  return m ? m[1].toLowerCase() : '';
};

// Stien slik den kan stå lagret: absolutt (Windows, Unix eller nettverk) til en bildefil. Ingen "..", ingen kontrolltegn.
const NETWORK = /^[\\/]{2}/;
function shotPathShape(p) {
  if (typeof p !== 'string' || !p || p.length > MAX_PATH) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(p)) return false;
  const absolute = /^[A-Za-z]:[\\/]/.test(p) || /^[\\/]{2}[^\\/]+[\\/][^\\/]+/.test(p) || (p.startsWith('/') && !NETWORK.test(p));
  if (!absolute) return false;
  if (p.split(/[\\/]/).includes('..')) return false;
  return SHOT_EXT.includes(extOf(p));
}

// Sti Atlas får lese og ta imot som ny: bare lokale. Nettverksstier (\\server\share, //server/share, \\?\, \\.\) avvises:
// på Windows sender bare det å åpne en slik sti brukerens påloggings-hash til serveren, og stien kan komme fra en importert fil (#474).
const validShotPath = (p) => shotPathShape(p) && !NETWORK.test(p);

function cleanStep(s) {
  if (!plain(s)) return null;
  const id = text(s.id, MAX_ID);
  const label = cut(s.label, MAX_STEP);
  if (!id || !label) return null;
  if (s.done !== null && s.done !== undefined && !validDay(s.done)) return null;
  return { id, label, done: s.done || null };
}

function cleanNeed(n) {
  if (!plain(n)) return null;
  const name = cut(n.name, MAX_ITEM);
  if (!name || !Number.isInteger(n.count) || n.count < 1 || n.count > MAX_COUNT) return null;
  return { name, count: n.count };
}

// En nettverkssti som allerede er lagret (eldre data). Den beholdes som en oppføring brukeren kan se og fjerne,
// men filen leses aldri (readShot krever validShotPath). Nye nettverksstier slipper ikke inn (applyHomeJournal).
const storedShotPath = shotPathShape;

function cleanShot(s) {
  if (!plain(s) || !storedShotPath(s.path) || !validDay(s.day)) return null;
  return { path: s.path, day: s.day };
}

// Dagen siste steg ble krysset av, når alle stegene er gjort (og det finnes minst ett). Ellers null.
function finishedOf(steps) {
  if (!Array.isArray(steps) || !steps.length || !steps.every((s) => s && validDay(s.done))) return null;
  return steps.map((s) => s.done).sort().at(-1);
}

const list = (v, max, fn) => {
  const out = [];
  for (const x of Array.isArray(v) ? v : []) {
    const c = fn(x);
    if (c) out.push(c);
    if (out.length >= max) break;
  }
  return out;
};

// Ett renset prosjekt, eller null når id, navn eller startdag er ugyldig.
function cleanProject(p) {
  if (!plain(p)) return null;
  const id = text(p.id, MAX_ID);
  const name = cut(p.name, MAX_NAME);
  if (!id || !name || !validDay(p.started)) return null;
  const seen = new Set();
  const steps = list(p.steps, MAX_STEPS, (s) => {
    const c = cleanStep(s);
    if (!c || seen.has(c.id)) return null;
    seen.add(c.id);
    return c;
  });
  return {
    id, name, started: p.started, finished: finishedOf(steps),
    steps,
    need: list(p.need, MAX_NEED, cleanNeed),
    shots: list(p.shots, MAX_SHOTS, cleanShot),
  };
}

function cleanProjects(l) {
  const seen = new Set();
  return list(l, MAX_PROJECTS, (p) => {
    const c = cleanProject(p);
    if (!c || seen.has(c.id)) return null;
    seen.add(c.id);
    return c;
  });
}

const hasHomes = (game) => !!game && Array.isArray(game.features) && game.features.includes('homes');

// Lagrer prosjektlisten for ett spill i `all` (store.data.homeJournal). Gir nytt objekt, eller null når spillet er ukjent,
// ikke har feature "homes" eller verdien ikke er en liste.
function applyHomeJournal(all, games, gameId, l) {
  const game = Array.isArray(games) ? games.find((g) => g && g.id === gameId) : null;
  if (!hasHomes(game) || !Array.isArray(l)) return null;
  // Nettverksstier som ikke allerede ligger i lagret data for spillet, avvises: bare eldre oppføringer får bli.
  const before = plain(all) && Array.isArray(all[gameId]) ? all[gameId] : [];
  const known = new Set(before.flatMap((pr) => (pr && Array.isArray(pr.shots) ? pr.shots.map((sh) => sh && sh.path) : [])));
  const next = cleanProjects(l).map((pr) => ({ ...pr, shots: pr.shots.filter((sh) => validShotPath(sh.path) || known.has(sh.path)) }));
  return { ...(plain(all) ? all : {}), [gameId]: next };
}

// Er stien lagret i et prosjekt for dette spillet? Bare da får hovedprosessen lese filen.
function shotStored(all, gameId, p) {
  const projects = plain(all) && Array.isArray(all[gameId]) ? all[gameId] : [];
  return projects.some((pr) => pr && Array.isArray(pr.shots) && pr.shots.some((s) => s && s.path === p));
}

// data:-URL for et lagret bilde, eller null (ikke lagret, ugyldig sti, for stort, mangler eller kan ikke leses).
function readShot(all, gameId, p) {
  if (!validShotPath(p) || !shotStored(all, gameId, p)) return null;
  try {
    const st = fs.statSync(p);
    if (!st.isFile() || st.size > MAX_SHOT_BYTES) return null;
    return `data:${MIME[extOf(p)]};base64,${fs.readFileSync(p).toString('base64')}`;
  } catch {
    return null;
  }
}

// Lokal kalenderdag (YYYY-MM-DD) for et tidspunkt, til filens endringsdato.
function dayOf(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

module.exports = {
  MAX_PROJECTS, MAX_STEPS, MAX_NEED, MAX_SHOTS, MAX_NAME, MAX_STEP, MAX_ITEM, MAX_COUNT, MAX_SHOT_BYTES, SHOT_EXT,
  validShotPath, storedShotPath, cleanStep, cleanNeed, cleanShot, finishedOf, cleanProject, cleanProjects, applyHomeJournal, shotStored, readShot, dayOf,
};
