// Ett register for alle spill: én fil per spill i denne mappen, og rekkefølgen her er rekkefølgen i appen.
// Nytt spill = ny fil + én linje i LIST. validate() stopper appen (og testene) hvis en fil er feil.
//
// Felter per spill:
//   id, name, short           id brukes i URL-er og lagrede data; ikke endre den etterpå.
//   processes                 .exe-navn som betyr at spillet kjører (aldri launcheren).
//   icon, art, focus          app-ikon, banner og hvor i banneret ansiktet er. Valgfrie: mangler de,
//                             lages et ikon og et banner fra navnet og "accent".
//   accent                    spillets farge (#RRGGBB).
//   genre                     'gacha' (standard) eller 'life-sim': velger malen for sidemenyen i spillet (se src/workspace.js).
//   features                  ekstra faner: 'characters', 'banners', 'plan', 'events', 'savings' (premiumvaluta som kan hentes), 'prep' (før neste patch), 'versions' (trenger patches), 'goals' (mål med fremdrift fra spilletid og samling), 'codex' (krever codex-fil i src/games/), 'records' (Hall of fame; krever `records` i spillmodulen), 'journal' (krever en modul i src/games/ bortsett fra versions og journal), 'homes' (Home journal, ingen modul).
//   modeRuns                  { label, pathWord, modes, paths } for manuelle løp og ukepoeng. Kreves av 'mode-runs'.
//   ranks                     { word, plural, short, max } for kopier av karakterer. Kreves av 'ranks'. Maks 20 tegn per navn, max fra 1 til 12.
//   gear                      { piece, pieces, source, maxLevel, slots, props, sets, steps } for 'rolls' (#61).
//                             'builds' leser skannede deler, 'manual' bruker egne oppføringer. steps er null uten bekreftede verdier.
//   tags                      merkelapper for Journal-fanen (valgfri; uten den brukes en generell liste, se electron/journal.cjs).
//   uidLength                 [min, maks] sifre i spiller-UID (valgfri; standard 9–10), brukes av profilen.
//   realm                     { ranks: { [trust rank]: { perHour: coins per hour, or null when not confirmed in game } } }: Serenitea Pot (Today-siden). Valgfri. Se electron/realm.cjs.
//   daily                     { reader?: false, commissions: { name, label, check? }, pass: { name, label } }: daily commissions and Battle Pass read from the screen (Today-siden, spec 101). check = id til et daglig sjekklisteelement. Valgfri. Se electron/daily-read.cjs.
//   collections               { source, window, reader, categories: [{ id, label }] }: samlingsboken i spillet (Collections-siden). reader er false til lesingen er målt mot ekte skjermbilder. Valgfri. Se electron/dex.cjs.
//   cooldowns                 [{ id, name, own: true }], [{ id, name, hours: [lengder] }] eller [{ id, name, checklist: id til et ukentlig sjekklisteelement }]: ting med egen ventetid (Today-siden). Valgfri. Se electron/cooldowns.cjs.
//   stamina                   { name, max, minutes, checklist? }: stamina-verdi (resin m.m.), tak og minutter per punkt. checklist = id til et daglig sjekklisteelement som bruker staminaen (Busy day). reserve = { name, max, minutes } for en andre pool over taket (Star Rail); max og minutter er begge null til datasjekken har fylt dem. Valgfri.
//   patches                   known: [[versjon, 'YYYY-MM-DD']], cycle: dager mellom patcher (valgfri),
//                             tredje verdi per patch (valgfri): { maintenance: { start, end, confirmed }, compensation, predownload } for Update day (se electron/updateday.cjs).
//                             open: når serverne åpner ('11:00 UTC+8'), phase2/phase2At: bannerfase 2.
//   livestream                { known: [{ version, date: 'YYYY-MM-DD', at?: '20:00 UTC+8', confirmed?: true }] }: strømmedato fra den offisielle kunngjøringen (valgfri, trenger patches). Fylles av den ukentlige datasjekken. Se electron/livestream.cjs.
//   savings                   inntektsmodell for Savings-fanen: { income: [{ id, name, amount, unit, per, on?, toggle? }] }. Se electron/savings.cjs.
//   spending                  valgfritt, krever pulls: { presets: [{ id, type, name }] } = forslag til kjøp i Spending-fanen. Bare navn og type, aldri pris. Se electron/spending.cjs.
//   pulls                     bare for gacha-spill: { currency, item, rate, ranks: { 5, 4 }, banners: [{ id, name, hard, soft, guarantee, item?, path?, carry? }], pair?: { first, second }, radiance?: { name, banner } }.
//                             item = valgfritt: navnet på en annen pull-gjenstand som banneret bruker (ikke i budsjettet).
//                             pair = de to banneridene Banner plan (#186) setter på ett budsjett. Feature 'pair' krever pair; et pair-banner kan ikke ha item.
//                             path = { name, points, max }: en valgt-gjenstand-regel. max = poengene der neste 5★ er den valgte, eller null til datasjekken har lest det.
//                             carry = { pity, guarantee, path }: true følger med til neste banner av samme type, false nullstilles, null ikke bekreftet.
//                             radiance = en regel som bare gjelder ett banner (Banner plan). Den er ikke med i noen sjanse.
//   checklist                 daglige/ukentlige oppgaver: { reset: { hour, utcOffset }, daily: [{ id, label }], weekly: [{ id, label, day? }] }.
//                             Valgfri; spill uten den vises ikke i sjekklisten. Se electron/checklist.cjs.
//   exploration               { area, areas, reader: false, kinds: [{ id, label }] }: the counters typed per area on Progress › Exploration (spec 71). Valgfri.
//   weeklyCaps                [{ id, name, max: number | null, checklist?: id of a weekly checklist item }]: things the game limits per week, shown under the lane in Reset lanes (spec 141). 1 to 8. max stays null until confirmed. Valgfri; krever checklist. Se electron/weeklycaps.cjs.
//   passes                    [{ id, name }]: optional monthly passes, using the checklist reset.
//   checkin                   { name, url: null | https address, reset: { hour, utcOffset } }: daily web check-in reminder on Home (spec 129). Valgfri. Se electron/checkin.cjs.
//   endgameRead               { [navn i resets]: { label, depth: 'floor-chamber' | 'act' | 'stage', starsMax: null | 1-99, slots?: [lagplasser], value?, scoreLabel?, cyclesLabel? } }: hva resultatskjermen til en endgame-modus viser (idé 100, se scan/genshin-hud.cjs parseEndgame). Valgfri.
//   expiring                  [{ id, name, kind: 'claim' | 'shop', monthly: 1-28, at: '04:00 UTC+1' }]: faste månedlige frister (idé 136), vises i Reset lanes og Next 24 hours. Valgfri, kan være tom. Legges til først når den ukentlige datasjekken har bekreftet dem. Se electron/expiring.cjs.
//   resets                    endgame-nullstillinger: { name, monthly: dag } eller { name, every, from }, med at. Valgfri until: 'YYYY-MM-DD' = ingen ny syklus starter på eller etter den datoen.
//   sources                   valgfritt: { [blokk]: { from: tekst på 1–200 tegn, read: 'YYYY-MM-DD' } }. Har et spill feltet, må hver av processes, patches, checklist, stamina, pulls og resets i filen ha en kilde.
//   weeklyBosses              { name, runs, cost, after, unit, bosses }: the Weekly bosses widget on Progress › Endgame (#117, #151). runs = reward runs per week, cost = price of one, after = price after them (0 = none), unit = word after a price; runs, cost and after may be null (unknown). bosses = [{ id, name }] or null when the list comes from the game's details file. Optional.
//   servers                   [{ id, name, utcOffset }]: 1 to 6 servers, the first is the default and must have the same utcOffset as checklist.reset (spec 194). Required with checklist or resets. Other servers are never guessed: the weekly data check adds them with a sources.servers line.
//   doubleDrops  Optional official domain or ley line notices. See doubledrops.cjs.
const DoubleDrops = require('../doubledrops.cjs');
const { validateChecklist } = require('../checklist.cjs');
const { validateConfig: validateWeeklyCaps } = require('../weeklycaps.cjs');
const { validateConfig: validatePasses } = require('../passes.cjs');
const { validateConfig: validateCheckin } = require('../checkin.cjs');
const { validateConfig: validateCooldowns } = require('../cooldowns.cjs');
const { validateModel } = require('../savings.cjs');
const { validBoss } = require('../weeklybosses.cjs'); // same id rule as the stored ticks
const { validatePresets } = require('../spending.cjs');
const { validateExtra } = require('../updateday.cjs');
const { validateConfig: validateExpiring } = require('../expiring.cjs');
const { ID: SERVER_ID } = require('../servers.cjs');
const { validateConfig: validateLivestream } = require('../livestream.cjs');
// 'wuwa' is NOT listed: its process name is unconfirmed, and the spec (docs/specs/wuwa.md) says the file
// cannot ship until the name is read from Task Manager. Add it here once `sources.processes` is a real read.
const LIST = ['genshin', 'hsr', 'zzz', 'petit-planet', 'nte'];

const GENRES = ['gacha', 'life-sim', 'playtime'];
const FEATURES = ['characters', 'ranks', 'gaps', 'teams', 'plan', 'banners', 'events', 'savings', 'prep', 'journal', 'versions', 'codex', 'records', 'goals', 'endgame', 'mode-runs', 'achievements', 'odds', 'gear', 'rolls', 'waste', 'realm', 'scanner', 'cooldowns', 'patch-changes', 'story', 'bag', 'exploration', 'homes', 'gallery', 'collections', 'season-board', 'pair'];
const TIME = /^\d{1,2}:\d{2} UTC[+-]\d{1,2}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function validateModeRuns(config, bad) {
  const text = v => typeof v === 'string' && !!v.trim() && v.length <= 60;
  const names = list => Array.isArray(list) && list.every(text);
  if (!text(config?.label) || !text(config?.pathWord)) bad('modeRuns needs a label and pathWord');
  if (!names(config.paths)) bad('modeRuns.paths must be a list of names up to 60 characters');
  if (!Array.isArray(config.modes) || config.modes.length < 1 || config.modes.length > 6) bad('modeRuns needs 1 to 6 modes');
  const ids = new Set();
  for (const mode of config.modes) {
    if (!text(mode?.id) || ids.has(mode.id) || !text(mode.name)) bad('modeRuns modes need unique ids and a name');
    ids.add(mode.id);
    const { pointsLabel, pointsMax, levels, stages } = mode;
    if (pointsLabel !== null && !text(pointsLabel)) bad('modeRuns pointsLabel must be a name or null');
    if (pointsMax !== null && !(Number.isInteger(pointsMax) && pointsMax >= 1 && pointsMax <= 999999)) {
      bad('modeRuns pointsMax must be an integer from 1 to 999999 or null');
    }
    if (!names(levels)) bad('modeRuns levels must be a list of names up to 60 characters');
    if (!Array.isArray(stages) || !stages.every(s => text(s?.id) && text(s.name))) bad('modeRuns stages need an id and a name');
  }
}

function validateGear(gear, bad) {
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const text = v => typeof v === 'string' && v.trim().length > 0;
  if (!object(gear)) bad('gear needs a configuration');
  if (!text(gear.piece) || !text(gear.pieces)) bad('gear.piece and gear.pieces need names');
  if (!['builds', 'manual'].includes(gear.source)) bad('gear.source must be builds or manual');
  if (!Number.isInteger(gear.maxLevel) || gear.maxLevel < 0) bad('gear.maxLevel must be a non-negative integer');
  for (const [key, limit] of [['slots', 12], ['props', 40]]) {
    const rows = gear[key];
    if (!Array.isArray(rows) || !rows.length || rows.length > limit) bad(`gear.${key} needs 1 to ${limit} entries`);
    const ids = new Set();
    for (const row of rows) {
      if (!object(row) || !text(row.id) || row.id.length > 80 || row.id === '__proto__' || ids.has(row.id) || !text(row.label)) {
        bad(`gear.${key} needs unique ids and non-empty labels`);
      }
      ids.add(row.id);
      if (key === 'props' && !['percent', 'crit', 'sub'].every(flag => typeof row[flag] === 'boolean')) {
        bad('gear.props needs boolean percent, crit and sub flags');
      }
    }
  }
  if (!Array.isArray(gear.sets) || !gear.sets.every(s => text(s) && s.length <= 60)) bad('gear.sets needs names of 1 to 60 characters');
  if (gear.steps === null) return;
  if (!object(gear.steps)) bad('gear.steps must be null or a table by rarity');
  for (const [rarity, stats] of Object.entries(gear.steps)) {
    if (!/^[1-9]\d*$/.test(rarity) || !object(stats)) bad('gear.steps needs a stat table per rarity');
    for (const [id, values] of Object.entries(stats)) {
      if (!gear.props.some(p => p.id === id && p.sub)) bad('gear.steps needs known substat ids');
      if (!Array.isArray(values) || !values.length || !values.every((v, i) => Number.isFinite(v) && v > 0 && (!i || v >= values[i - 1]))) {
        bad('gear.steps needs positive values, lowest first');
      }
    }
  }
}

function validate(g) {
  const bad = (why) => { throw new Error(`games/${g?.id ?? '?'}: ${why}`); };
  if (!g || typeof g !== 'object') bad('not an object');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(g.id || '')) bad('id must be lowercase letters, digits and dashes');
  if (!g.name || typeof g.name !== 'string') bad('name is missing');
  if (!Array.isArray(g.processes) || !g.processes.length || !g.processes.every((p) => /^[^\\/]+\.exe$/i.test(p))) bad('processes must be .exe file names');
  if (!/^#[0-9a-f]{6}$/i.test(g.accent || '')) bad('accent must be #RRGGBB');
  if (!Array.isArray(g.features) || g.features.some((f) => !FEATURES.includes(f))) bad(`features must be among ${FEATURES.join(', ')}`);
  if (g.modeRuns !== undefined || g.features.includes('mode-runs')) validateModeRuns(g.modeRuns, bad);
  if (g.gear !== undefined || g.features.includes('rolls')) validateGear(g.gear, bad);
  if (g.ranks !== undefined || g.features.includes('ranks')) {
    const r = g.ranks;
    if (!r || typeof r !== 'object' || Array.isArray(r)) bad('ranks needs a configuration');
    for (const key of ['word', 'plural', 'short']) {
      if (typeof r[key] !== 'string' || !r[key].trim() || r[key].length > 20) bad(`ranks.${key} needs a name of at most 20 characters`);
    }
    if (!Number.isInteger(r.max) || r.max < 1 || r.max > 12) bad('ranks.max must be an integer from 1 to 12');
  }
  if (g.genre !== undefined && !GENRES.includes(g.genre)) bad(`genre must be one of ${GENRES.join(', ')}`);
  if (g.sources !== undefined) {
    const src = g.sources;
    if (!src || typeof src !== 'object' || Array.isArray(src)) bad('sources must be an object');
    for (const [k, v] of Object.entries(src)) {
      if (!v || typeof v.from !== 'string' || !v.from.trim() || v.from.length > 200) bad(`sources.${k}.from must be 1 to 200 characters`);
      if (!DAY.test(v.read || '') || new Date(`${v.read}T00:00:00Z`).toISOString().slice(0, 10) !== v.read) bad(`sources.${k}.read must be a day like 2026-12-20`);
    }
    for (const k of ['processes', 'patches', 'checklist', 'stamina', 'pulls', 'resets']) if (g[k] !== undefined && !src[k]) bad(`sources.${k} is missing`);
  }
  const ex = g.exploration;
  if (ex !== undefined) {
    if (!ex || typeof ex.area !== 'string' || !ex.area || typeof ex.areas !== 'string' || !ex.areas) bad('exploration.area and exploration.areas are missing');
    const kinds = ex.kinds;
    if (!Array.isArray(kinds) || !kinds.length || kinds.length > 10 || kinds.some((k) => !/^[a-z0-9-]+$/.test(k?.id || '') || typeof k.label !== 'string' || !k.label)
      || new Set(kinds.map((k) => k.id)).size !== kinds.length) bad('exploration.kinds must be 1 to 10 { id, label } with different ids');
  }
  const dl = g.daily;
  if (dl !== undefined) {
    if (!dl || typeof dl !== 'object' || Array.isArray(dl)) bad('daily must be an object');
    if (dl.reader !== undefined && dl.reader !== false) bad('daily.reader can only be false');
    for (const k of ['commissions', 'pass']) {
      const d = dl[k];
      if (!d || typeof d.name !== 'string' || !d.name.trim() || typeof d.label !== 'string' || !d.label.trim()) bad(`daily.${k} needs a name and a label`);
    }
    if (dl.commissions.check !== undefined && !(g.checklist?.daily || []).some((i) => i.id === dl.commissions.check)) bad('daily.commissions.check must be the id of a daily checklist item');
  }
  const wb = g.weeklyBosses;
  if (wb !== undefined) {
    if (!wb || typeof wb !== 'object' || Array.isArray(wb)) bad('weeklyBosses must be an object');
    if (typeof wb.name !== 'string' || !wb.name.trim()) bad('weeklyBosses.name is missing');
    if (typeof wb.unit !== 'string' || !wb.unit.trim() || wb.unit.length > 20) bad('weeklyBosses.unit must be 1 to 20 characters');
    const whole = (v, min, max) => v === null || (Number.isInteger(v) && v >= min && v <= max);
    if (!whole(wb.runs, 1, 10)) bad('weeklyBosses.runs must be null or a whole number from 1 to 10');
    if (!whole(wb.cost, 1, 999)) bad('weeklyBosses.cost must be null or a whole number from 1 to 999');
    if (!whole(wb.after, 0, 999)) bad('weeklyBosses.after must be null or a whole number from 0 to 999');
    if (wb.bosses !== null && !(Array.isArray(wb.bosses) && wb.bosses.length <= 40 && wb.bosses.every((b) => b && typeof b === 'object' && validBoss(b.id) && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.id) && typeof b.name === 'string' && b.name.trim())
      && new Set(wb.bosses.map((b) => b.id)).size === wb.bosses.length)) bad('weeklyBosses.bosses must be null or at most 40 { id, name } with different lowercase ids');
  }
  const st = g.stamina;
  if (st !== undefined) {
    if (!st || typeof st.name !== 'string' || !st.name) bad('stamina.name is missing');
    if (!(Number.isInteger(st.max) && st.max > 0 && st.max <= 10000)) bad('stamina.max must be a whole number');
    if (!(Number.isInteger(st.minutes) && st.minutes > 0 && st.minutes <= 600)) bad('stamina.minutes must be a whole number of minutes per point');
    if (st.checklist !== undefined && !(g.checklist?.daily || []).some((i) => i.id === st.checklist)) bad('stamina.checklist must be the id of a daily checklist item');
    const rs = st.reserve;
    if (rs !== undefined) {
      if (!rs || typeof rs !== 'object' || typeof rs.name !== 'string' || !rs.name) bad('stamina.reserve.name is missing');
      const unknown = rs.max === null && rs.minutes === null;
      const known = Number.isInteger(rs.max) && rs.max >= 1 && rs.max <= 100000 && Number.isInteger(rs.minutes) && rs.minutes >= 1 && rs.minutes <= 600;
      if (!unknown && !known) bad('stamina.reserve.max and minutes must both be null, or a whole cap (1 to 100000) and whole minutes per point (1 to 600)');
    }
  }
  const er = g.endgameRead;
  if (er !== undefined) {
    const names = (g.resets || []).map((r) => r.name);
    if (!er || typeof er !== 'object' || Array.isArray(er) || !Object.keys(er).length) bad('endgameRead must be an object keyed by a resets name');
    for (const [name, c] of Object.entries(er)) {
      if (!names.includes(name)) bad(`endgameRead.${name} is not a resets name`);
      if (!c || typeof c !== 'object' || Array.isArray(c)) bad(`endgameRead.${name} must be an object`);
      for (const key of ['label', 'scoreLabel', 'cyclesLabel']) {
        if (key !== 'label' && c[key] === undefined) continue;
        if (c[key] !== null && (typeof c[key] !== 'string' || !c[key].trim())) bad(`endgameRead.${name}.${key} must be text or null`);
      }
      if (c.value !== undefined && !['score', 'stars'].includes(c.value)) bad(`endgameRead.${name}.value must be score or stars`);
      if (!['floor-chamber', 'act', 'stage'].includes(c.depth)) bad(`endgameRead.${name}.depth must be floor-chamber, act or stage`);
      if (c.starsMax !== null && !(Number.isInteger(c.starsMax) && c.starsMax >= 1 && c.starsMax <= 99)) bad(`endgameRead.${name}.starsMax must be null or 1 to 99`);
      if (c.slots !== undefined && !(Array.isArray(c.slots) && c.slots.length <= 4 && c.slots.every((x) => typeof x === 'string' && /^[A-Za-z][A-Za-z0-9]{0,23}$/.test(x)))) bad(`endgameRead.${name}.slots must be up to 4 slot names`);
    }
  }
  const rm = g.realm;
  if (rm !== undefined) {
    if (!rm || typeof rm.ranks !== 'object' || rm.ranks === null || Array.isArray(rm.ranks)) bad('realm.ranks must be an object');
    for (const [k, v] of Object.entries(rm.ranks)) {
      if (!/^[1-9]\d?$/.test(k) || !v || typeof v !== 'object' || !(v.perHour === null || (Number.isFinite(v.perHour) && v.perHour > 0))) bad(`realm.ranks.${k} must be { perHour: number or null }`);
    }
  }
  const p = g.patches;
  if (p) {
    if (!Array.isArray(p.known) || !p.known.length) bad('patches.known needs at least one version');
    let prev = '';
    for (const k of p.known) {
      if (!Array.isArray(k) || typeof k[0] !== 'string' || !DAY.test(k[1] || '')) bad(`bad patch ${JSON.stringify(k)}`);
      if (k.length > 3) bad(`bad patch ${JSON.stringify(k)}`);
      if (k.length === 3) validateExtra(k[0], k[2], bad);
      if (k[1] <= prev) bad('patches.known must be in date order');
      prev = k[1];
    }
    if (p.cycle !== undefined && !(Number.isInteger(p.cycle) && p.cycle > 0)) bad('patches.cycle must be a whole number of days');
    for (const key of ['open', 'phase2At']) if (p[key] !== undefined && !TIME.test(p[key])) bad(`patches.${key} must look like "11:00 UTC+8"`);
  }
  if (g.livestream !== undefined) {
    if (!p) bad('livestream needs patches');
    validateLivestream(g.livestream, bad);
  }
  const ul = g.uidLength;
  if (ul !== undefined && !(Array.isArray(ul) && ul.length === 2 && Number.isInteger(ul[0]) && Number.isInteger(ul[1]) && ul[0] > 0 && ul[0] <= ul[1] && ul[1] <= 20)) bad('uidLength must be [min, max] digits');
  if (g.pulls !== undefined) {
    const u = g.pulls;
    if (!u || typeof u !== 'object' || !u.currency || !u.item || typeof u.currency !== 'string' || typeof u.item !== 'string') bad('pulls needs currency and item names');
    if (u.ranks !== undefined && ![5, 4].every((n) => typeof u.ranks?.[n] === 'string' && u.ranks[n].trim())) bad('pulls.ranks needs both rank labels');
    if (u.rate !== undefined && !(Number.isInteger(u.rate) && u.rate > 0)) bad('pulls.rate must be a whole number');
    if (!Array.isArray(u.banners) || !u.banners.length) bad('pulls.banners needs at least one banner');
    const ids = new Set();
    for (const b of u.banners) {
      if (!b || !/^[a-z0-9-]+$/.test(b.id || '') || !b.name || ids.has(b.id)) bad(`bad pulls banner ${JSON.stringify(b)}`);
      ids.add(b.id);
      if (!Number.isInteger(b.hard) || b.hard < 2 || !Number.isInteger(b.soft) || b.soft < 1 || b.soft >= b.hard) bad(`pulls banner ${b.id} needs whole numbers with soft < hard`);
      if (b.item !== undefined && !(typeof b.item === 'string' && b.item.trim())) bad(`pulls banner ${b.id} item must be a non-empty string`);
      if (b.path !== undefined) {
        const p = b.path;
        const text = (s) => typeof s === 'string' && !!s.trim();
        if (!p || !text(p.name) || !text(p.points) || !(p.max === null || (Number.isInteger(p.max) && p.max >= 1))) bad(`pulls banner ${b.id} path needs name, points and max (null or 1 or more)`);
      }
      if (b.carry !== undefined && !(b.carry && typeof b.carry === 'object' && ['pity', 'guarantee', 'path'].every((k) => [true, false, null].includes(b.carry[k])))) bad(`pulls banner ${b.id} carry needs pity, guarantee and path as true, false or null`);
    }
    if (u.radiance !== undefined) {
      const r = u.radiance;
      if (!r || typeof r.name !== 'string' || !r.name.trim() || !ids.has(r.banner)) bad('pulls.radiance needs a name and a banner id from pulls.banners');
    }
    if (u.pair !== undefined) {
      const { first, second } = u.pair || {};
      const pick = (id) => u.banners.find((b) => b.id === id);
      if (!pick(first) || !pick(second) || first === second) bad('pulls.pair needs two different banner ids from pulls.banners');
      else if (pick(first).item || pick(second).item) bad('pulls.pair cannot use a banner with its own pull item');
    }
  }
  if (g.tags !== undefined && (!Array.isArray(g.tags) || !g.tags.length || g.tags.length > 12 || new Set(g.tags).size !== g.tags.length
    || g.tags.some((t) => typeof t !== 'string' || !t.trim() || t.length > 20))) bad('tags must be 1-12 unique names of at most 20 characters');
  if (g.savings !== undefined) validateModel(g.savings, bad);
  if (g.spending !== undefined) {
    if (!g.pulls) bad('spending needs pulls');
    validatePresets(g.spending, bad);
  }
  if (g.features.includes('savings') && !(g.pulls && g.savings && g.patches)) bad("feature 'savings' needs pulls, savings and patches");
  if (g.features.includes('pair') && !g.pulls?.pair) bad("feature 'pair' needs pulls.pair");
  if (g.features.includes('prep') && !(g.pulls && g.patches && g.features.includes('plan'))) bad("feature 'prep' needs pulls, patches and the plan feature");
  if (g.servers !== undefined || g.checklist !== undefined || g.resets !== undefined) {
    const sv = g.servers;
    if (!Array.isArray(sv) || sv.length < 1 || sv.length > 6) bad('servers needs 1 to 6 entries');
    const seen = new Set();
    for (const s of sv) {
      if (!s || typeof s !== 'object' || !SERVER_ID.test(s.id || '') || s.id !== s.id.toLowerCase() || seen.has(s.id)) bad('servers need different lowercase ids');
      seen.add(s.id);
      if (typeof s.name !== 'string' || !s.name.trim() || s.name.length > 20) bad('servers.name must be 1 to 20 characters');
      if (!Number.isInteger(s.utcOffset) || s.utcOffset < -12 || s.utcOffset > 14) bad('servers.utcOffset must be a whole number from -12 to 14');
    }
    if (g.checklist?.reset && sv[0].utcOffset !== g.checklist.reset.utcOffset) bad('servers[0].utcOffset must equal checklist.reset.utcOffset');
  }
  if (g.checklist !== undefined) validateChecklist(g.checklist, bad);
  if (g.doubleDrops !== undefined) {
    if (!g.checklist?.reset) bad('doubleDrops requires checklist.reset');
    DoubleDrops.validateConfig(g.doubleDrops, bad);
  }
  if (g.weeklyCaps !== undefined) {
    if (!g.checklist) bad('weeklyCaps needs a checklist');
    validateWeeklyCaps(g.weeklyCaps, g.checklist, bad);
  }
  if (g.passes !== undefined) validatePasses(g.passes, g, bad);
  if (g.checkin !== undefined) validateCheckin(g.checkin, bad);
  if (g.expiring !== undefined) validateExpiring(g.expiring, bad);
  if (g.cooldownsText !== undefined && !['title', 'sub'].every(k => typeof g.cooldownsText?.[k] === 'string' && g.cooldownsText[k].trim())) bad('cooldownsText needs a title and sub');
  if (g.cooldowns !== undefined) validateCooldowns(g.cooldowns, (g.checklist?.weekly || []).map((i) => i.id), bad);
  if (g.collections !== undefined) {
    const c = g.collections;
    const okText = (v) => typeof v === 'string' && v.length > 0 && v.length <= 60;
    if (!c || typeof c !== 'object' || !okText(c.source) || !okText(c.window) || typeof c.reader !== 'boolean') bad('collections needs source, window and reader');
    if (!Array.isArray(c.categories) || !c.categories.length || c.categories.length > 12) bad('collections.categories must be a list of 1 to 12');
    const seen = new Set();
    for (const k of c.categories) {
      if (!k || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(k.id || '') || !okText(k.label) || seen.has(k.id)) bad('collections.categories need a unique id and a label');
      seen.add(k.id);
    }
  }
  if (g.features.includes('collections') && !g.collections) bad("feature 'collections' needs collections");
  if (g.features.includes('cooldowns') && !g.cooldowns) bad("feature 'cooldowns' needs cooldowns");
  for (const r of g.resets || []) {
    if (!r.name || !TIME.test(r.at || '')) bad(`reset ${JSON.stringify(r)} needs a name and "at"`);
    const monthly = Number.isInteger(r.monthly) && r.monthly >= 1 && r.monthly <= 28;
    const every = Number.isInteger(r.every) && r.every > 0 && DAY.test(r.from || '');
    if (monthly === every) bad(`reset ${r.name} needs either monthly (1–28) or every + from`);
    if (r.until !== undefined) {
      const real = (k) => { const d = new Date(`${k}T00:00:00Z`); return DAY.test(k) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === k; };
      if (typeof r.until !== 'string' || !real(r.until)) bad(`reset ${r.name} until must be a real date (YYYY-MM-DD)`);
      else if (r.from !== undefined && real(r.from) && r.until < r.from) bad(`reset ${r.name} until must not be before from`);
    }
  }
  return g;
}

// Initialer til reserveikonet: "Neverness to Everness" -> "NE", "Petit Planet" -> "PP".
const initials = (name) => {
  const words = name.split(/[\s:]+/).filter((w) => /^[A-Z0-9]/.test(w));
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : name.slice(0, 2)).toUpperCase();
};
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const svg = (body, w, h) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`;

function fallbackIcon(g) {
  return svg(`<rect width="64" height="64" rx="14" fill="#16181d"/><rect x="1" y="1" width="62" height="62" rx="13" fill="none" stroke="${g.accent}" stroke-opacity=".5" stroke-width="2"/>`
    + `<text x="32" y="41" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-size="24" font-weight="700" fill="${g.accent}">${esc(initials(g.name))}</text>`, 64, 64);
}

function fallbackArt(g) {
  return svg(`<defs><radialGradient id="a" cx="78%" cy="30%" r="80%"><stop offset="0" stop-color="${g.accent}" stop-opacity=".55"/><stop offset="1" stop-color="${g.accent}" stop-opacity="0"/></radialGradient></defs>`
    + `<rect width="1200" height="400" fill="#101216"/><rect width="1200" height="400" fill="url(#a)"/>`
    + `<text x="1140" y="330" text-anchor="end" font-family="Segoe UI,Arial,sans-serif" font-size="260" font-weight="800" fill="${g.accent}" fill-opacity=".14">${esc(initials(g.name))}</text>`, 1200, 400);
}

// Fyller inn det som er valgfritt, så resten av appen alltid kan bruke icon, art, short og features.
function withDefaults(g) {
  return { ...g, short: g.short || g.name, icon: g.icon || fallbackIcon(g), art: g.art || fallbackArt(g) };
}

function load(ids = LIST) {
  const seen = new Set();
  return ids.map((id) => {
    const g = validate(require(`./${id}.cjs`));
    if (g.id !== id) throw new Error(`games/${id}.cjs has id "${g.id}"`);
    if (seen.has(id)) throw new Error(`games: ${id} is listed twice`);
    seen.add(id);
    return withDefaults(g);
  });
}

module.exports = load();
Object.defineProperties(module.exports, {
  validate: { value: validate },
  GENRES: { value: GENRES },
  withDefaults: { value: withDefaults },
  initials: { value: initials },
  load: { value: load },
});
