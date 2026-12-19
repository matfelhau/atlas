// Brukerens egne spill: lagres som data (store.customGames), aldri som kode. Delt av main (IPC) og vinduet.
// Alt som kommer utenfra går gjennom checkEntry/cleanCustomGames. Prosessnavnet sammenlignes bare som
// en liten bokstavstreng med tasklist i tracker.cjs: det kjøres aldri og brukes aldri i en filsti.

const MAX = 50;
const NAME_MAX = 60;
const PROCESS_MAX = 64;
const SOURCES = ['manual', 'steam', 'epic', 'hoyoplay'];

// Mal -> spillkonfig. Bare sider som virker uten spilldata (journal og goals trenger ingen modul).
const TEMPLATES = {
  gacha: { id: 'gacha', name: 'Gacha game', text: 'Sessions, journal and goals. Pulls and versions need game data Atlas does not have.', genre: 'gacha', features: ['journal', 'goals'] },
  'life-sim': { id: 'life-sim', name: 'Life-sim', text: 'Sessions, journal and season goals.', genre: 'life-sim', features: ['journal', 'goals'] },
  playtime: { id: 'playtime', name: 'Play time only', text: 'Sessions and journal. Nothing else.', genre: 'playtime', features: ['journal'] },
};

const ACCENTS = [
  { id: 'coral', name: 'Coral', hex: '#FF9A72' },
  { id: 'blue', name: 'Blue', hex: '#75C0FF' },
  { id: 'mint', name: 'Mint', hex: '#6DE2BB' },
  { id: 'violet', name: 'Violet', hex: '#C4A3FF' },
  { id: 'green', name: 'Green', hex: '#B2D976' },
  { id: 'ice', name: 'Ice', hex: '#92E4F4' },
  { id: 'amber', name: 'Amber', hex: '#F9C66F' },
  { id: 'pink', name: 'Pink', hex: '#F7A8C4' },
];

// Launchere og systemprogrammer er aldri et spill (små bokstaver).
const BLOCKED = ['explorer.exe', 'svchost.exe', 'system.exe', 'csrss.exe', 'dwm.exe', 'cmd.exe', 'powershell.exe', 'tasklist.exe', 'atlas.exe', 'electron.exe', 'steam.exe', 'steamwebhelper.exe', 'epicgameslauncher.exe', 'hyp.exe', 'launcher.exe', 'chrome.exe', 'msedge.exe', 'firefox.exe', 'discord.exe'];

const ID = /^u-[a-z0-9]+(-[a-z0-9]+)*$/;
const EXE = /^[^\\/:*?"<>|\x00-\x1f]+\.exe$/i;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// Navn: bare tekst, uten kontrolltegn, med enkle mellomrom. { name } eller { error: 'empty' | 'long' }.
function parseName(v) {
  if (typeof v !== 'string') return { error: 'empty' };
  const name = v.replace(/[\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim();
  if (!name) return { error: 'empty' };
  if (name.length > NAME_MAX) return { error: 'long' };
  return { name };
}
const cleanName = (v) => parseName(v).name ?? null;

// Prosess: bare filnavnet (også når brukeren limte inn en full sti). { process } eller { error: 'not-exe' | 'blocked' }.
function parseProcess(v) {
  if (typeof v !== 'string') return { error: 'not-exe' };
  let p = v.trim();
  p = p.slice(Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')) + 1).trim();
  if (!p || p.length > PROCESS_MAX || !EXE.test(p) || /^[. ]/.test(p)) return { error: 'not-exe' };
  if (BLOCKED.includes(p.toLowerCase())) return { error: 'blocked' };
  return { process: p };
}
const cleanProcess = (v) => parseProcess(v).process ?? null;

const slug = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'game';

// 'u-' + slug, med -2, -3 ... når id-en er tatt. u-prefikset gjør at den aldri kolliderer med et innebygd spill.
function slugId(name, takenIds = []) {
  const taken = new Set(takenIds);
  const base = `u-${slug(name)}`;
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

const sameAccent = (v) => ACCENTS.find((a) => a.hex === String(v).toUpperCase());

// Alle feil per felt, så skjemaet kan vise dem samtidig: { entry, errors: { [field]: error } }.
// input: { name, process, template, accent, source? }. games: alle nåværende spill (innebygde og egne) unntatt det som redigeres.
function fieldErrors(input, games = []) {
  const i = isObj(input) ? input : {};
  const errors = {};
  const n = parseName(i.name);
  if (games.filter((g) => g.custom).length >= MAX) errors.limit = 'full';
  if (n.error) errors.name = n.error;
  else if (games.some((g) => String(g.name).toLowerCase() === n.name.toLowerCase())) errors.name = 'taken';
  const p = parseProcess(i.process);
  if (p.error) errors.process = p.error;
  else if (games.some((g) => (g.processes || []).some((x) => String(x).toLowerCase() === p.process.toLowerCase()))) errors.process = 'taken';
  if (typeof i.template !== 'string' || !Object.prototype.hasOwnProperty.call(TEMPLATES, i.template)) errors.template = 'unknown';
  const accent = sameAccent(i.accent);
  if (!accent) errors.accent = 'unknown';
  const entry = Object.keys(errors).length ? null : { name: n.name, process: p.process, template: i.template, accent: accent.hex, source: SOURCES.includes(i.source) ? i.source : 'manual' };
  return { entry, errors };
}

// { ok: true, entry: { name, process, template, accent, source } } eller { ok: false, field, error } (første feil).
function checkEntry(input, games = []) {
  const { entry, errors } = fieldErrors(input, games);
  if (entry) return { ok: true, entry };
  const field = ['limit', 'name', 'process', 'template', 'accent'].find((f) => errors[f]);
  return { ok: false, field, error: errors[field] };
}

// Lest fra filen: ugyldige, doble og overtallige rader droppes én for én. Aldri et kast.
function cleanCustomGames(raw, builtIn = []) {
  if (!Array.isArray(raw)) return [];
  const ids = new Set(builtIn.map((g) => g.id));
  const procs = new Set(builtIn.flatMap((g) => g.processes || []).map((p) => String(p).toLowerCase()));
  const out = [];
  for (const e of raw) {
    if (out.length >= MAX) break;
    if (!isObj(e) || typeof e.id !== 'string' || !ID.test(e.id) || ids.has(e.id)) continue;
    const name = cleanName(e.name);
    const process = cleanProcess(e.process);
    const accent = sameAccent(e.accent);
    if (!name || !process || !accent || !Object.prototype.hasOwnProperty.call(TEMPLATES, e.template)) continue;
    if (procs.has(process.toLowerCase())) continue;
    ids.add(e.id);
    procs.add(process.toLowerCase());
    out.push({ id: e.id, name, process, template: e.template, accent: accent.hex, added: Number.isFinite(e.added) ? e.added : 0, source: SOURCES.includes(e.source) ? e.source : 'manual' });
  }
  return out;
}

// Spillet som resten av appen ser: samme form som en fil i electron/games/, men uten patcher, pulls og moduler.
// Hentes først her, så vinduet (som bare trenger gameShape) ikke drar med seg alle spillfilene.
function gameShape(entry) {
  const t = TEMPLATES[entry.template];
  return { id: entry.id, name: entry.name, short: entry.name, processes: [entry.process], accent: entry.accent, genre: t.genre, features: [...t.features], custom: true, template: entry.template };
}
function toGame(entry) {
  const Games = require('./games/index.cjs');
  return Games.withDefaults(Games.validate(gameShape(entry)));
}

// Alle spill som en ny eller redigert oppføring må skille seg fra.
const others = (builtIn, list, exceptId) => [...builtIn, ...list.filter((e) => e.id !== exceptId).map((e) => ({ id: e.id, name: e.name, processes: [e.process], custom: true }))];

// Legger til: neste liste, eller null når input er ugyldig. now settes som `added`.
// reserved: id-er som aldri skal brukes på nytt; id: en bestemt id (et fjernet spill som kommer tilbake).
function applyAdd(list, builtIn, input, now, { reserved = [], id: want = null } = {}) {
  const cur = cleanCustomGames(list, builtIn);
  const r = checkEntry(input, others(builtIn, cur));
  if (!r.ok) return null;
  const id = want || slugId(r.entry.name, [...builtIn.map((g) => g.id), ...cur.map((e) => e.id), ...reserved]);
  return [...cur, { id, ...r.entry, added: Number.isFinite(now) ? now : 0 }];
}

// Endrer navn, prosess og farge. id, mal, added og source blir som de var.
function applyEdit(list, builtIn, id, input) {
  const cur = cleanCustomGames(list, builtIn);
  const old = cur.find((e) => e.id === id);
  if (!old) return null;
  const i = isObj(input) ? input : {};
  const r = checkEntry({ name: i.name, process: i.process, accent: i.accent, template: old.template }, others(builtIn, cur, id));
  if (!r.ok) return null;
  return cur.map((e) => (e.id === id ? { ...old, name: r.entry.name, process: r.entry.process, accent: r.entry.accent } : e));
}

function applyRemove(list, id) {
  if (!Array.isArray(list) || !list.some((e) => e?.id === id)) return null;
  return list.filter((e) => e?.id !== id);
}

// Fjernede spill (store.customGamesRemoved): { id, name, removed }. De husker hvilken id et spill hadde, så et spill som
// legges til igjen får tilbake økter og mål, og en ny, urelatert oppføring aldri arver dem ved et tilfelle.
const REMOVED_MAX = 50;
// keep: id-er som aldri skal strykes av taket (historikk finnes ennå). Taket gjelder bare de øvrige.
function cleanRemoved(raw, keep = new Set()) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const e of raw) {
    if (!isObj(e) || typeof e.id !== 'string' || !ID.test(e.id) || seen.has(e.id)) continue;
    const name = cleanName(e.name);
    if (!name) continue;
    seen.add(e.id);
    out.push({ id: e.id, name, removed: Number.isFinite(e.removed) ? e.removed : 0 });
  }
  const loose = out.filter((e) => !keep.has(e.id));
  const drop = new Set(loose.slice(0, Math.max(0, loose.length - REMOVED_MAX)).map((e) => e.id));
  return out.filter((e) => !drop.has(e.id));
}

// Alle u-id-er som allerede er brukt av data: fjernede spill og alt som er lagret under en spill-id (økter, mål, journal ...).
function dataIds(data) {
  const out = new Set();
  if (!isObj(data)) return out;
  if (Array.isArray(data.sessions)) for (const x of data.sessions) if (typeof x?.game === 'string' && ID.test(x.game)) out.add(x.game);
  if (isObj(data.breaks) && Array.isArray(data.breaks.trips)) for (const t of data.breaks.trips) if (typeof t?.game === 'string' && ID.test(t.game)) out.add(t.game); // tid fri for et fjernet spill
  for (const v of Object.values(data)) if (isObj(v)) for (const k of Object.keys(v)) if (ID.test(k)) out.add(k);
  return out;
}
function reservedIds(data) {
  const used = dataIds(data);
  return new Set([...cleanRemoved(data?.customGamesRemoved, used).map((e) => e.id), ...used]);
}

// Legger til i data (store.data). Gir { ok: true, id } eller { ok: false, field, error }. games: alle nåværende spill.
// Et navn som matcher et fjernet spill får tilbake den gamle id-en; ellers hoppes det over id-er som er brukt før.
// source: bare Atlas selv setter den (import av installerte spill, spec 68), aldri vinduet via input.
function add(data, builtIn, games, input, now, source = 'manual') {
  const i = isObj(input) ? input : {};
  const clean = { name: i.name, process: i.process, template: i.template, accent: i.accent, source };
  const r = checkEntry(clean, games);
  if (!r.ok) return { ok: false, field: r.field, error: r.error };
  const cur = cleanCustomGames(data.customGames, builtIn);
  const gone = cleanRemoved(data.customGamesRemoved, dataIds(data));
  const taken = new Set([...builtIn.map((g) => g.id), ...cur.map((e) => e.id)]);
  // Bare den sist fjernede med dette navnet (listen er i rekkefølge) kan gjenbrukes. Er den opptatt, lages ny id:
  // aldri fall tilbake til en eldre, da kunne historikken havne hos feil spill (Alpha fjernet, Beta omdøpt til Alpha og fjernet).
  const same = gone.filter((e) => e.name.toLowerCase() === r.entry.name.toLowerCase());
  const last = same[same.length - 1];
  const back = last && !taken.has(last.id) ? last : null;
  const next = applyAdd(cur, builtIn, clean, now, { reserved: [...reservedIds(data)], id: back?.id || null });
  if (!next) return { ok: false, field: 'name', error: 'empty' };
  const id = next[next.length - 1].id;
  data.customGames = next;
  data.customGamesRemoved = gone.filter((e) => e.id !== id);
  return { ok: true, id };
}

// Endrer navn, prosess og farge. Bare lagrede spill kan endres (aldri demospillet, som ikke ligger i dataene).
function edit(data, builtIn, games, id, input) {
  const cur = cleanCustomGames(data.customGames, builtIn);
  const old = typeof id === 'string' ? cur.find((e) => e.id === id) : null;
  if (!old) return { ok: false, field: 'name', error: 'unknown' };
  const i = isObj(input) ? input : {};
  const r = checkEntry({ name: i.name, process: i.process, accent: i.accent, template: old.template }, games.filter((g) => g.id !== id));
  if (!r.ok) return { ok: false, field: r.field, error: r.error };
  const next = applyEdit(cur, builtIn, id, i);
  if (!next) return { ok: false, field: 'name', error: 'unknown' };
  data.customGames = next;
  return { ok: true, id };
}

// Fjerner et lagret spill og husker navn og id. Økter og mål blir liggende i dataene.
function remove(data, builtIn, id, now) {
  const cur = cleanCustomGames(data.customGames, builtIn);
  const old = typeof id === 'string' ? cur.find((e) => e.id === id) : null;
  const next = old ? applyRemove(cur, id) : null;
  if (!next) return false;
  data.customGames = next;
  data.customGamesRemoved = cleanRemoved([...cleanRemoved(data.customGamesRemoved, dataIds(data)).filter((e) => e.id !== id), { id, name: old.name, removed: Number.isFinite(now) ? now : 0 }], dataIds(data));
  return true;
}

module.exports = { MAX, NAME_MAX, PROCESS_MAX, SOURCES, TEMPLATES, ACCENTS, BLOCKED, cleanName, cleanProcess, slugId, checkEntry, fieldErrors, cleanCustomGames, gameShape, toGame, applyAdd, applyEdit, applyRemove, cleanRemoved, dataIds, reservedIds, add, edit, remove };
