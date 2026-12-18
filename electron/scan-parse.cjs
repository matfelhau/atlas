// Tolker teksten som OCR leser fra karakterskjermen i Genshin. Bare tekst inn, data ut, så alt
// kan testes uten spillet (test/scan.test.cjs). Skanneren leser aldri minnet eller nettverket.
//
// Fanene som forstås: Attributes (og Details), Weapons, Artifacts (oversikten og én relic om
// gangen), Talents og Constellation. Hver skanning gir en "patch" for én karakter som legges oppå det som er lagret.

// "Raiden  Shogun!" -> "raidenshogun"
const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');

function distance(a, b) {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = tmp;
    }
  }
  return prev[b.length];
}

// Ligner teksten på navnet? OCR bytter ofte en bokstav eller to (l/I, 0/O), så små avvik godtas.
function similar(text, name) {
  const a = norm(text);
  const b = norm(name);
  if (!a || !b) return false;
  if (a === b) return true;
  if (b.length < 5) return false;
  return distance(a, b) <= Math.floor(b.length / 6);
}

// Finn det første av navnene som står på en egen linje (eller som starten av en linje).
function findName(lines, names) {
  let best = null;
  for (const line of lines) {
    const l = norm(line);
    if (!l) continue;
    for (const n of names) {
      const k = norm(n.name);
      if (k.length < 3) continue;
      const hit = l === k || l.startsWith(k) || similar(line, n.name);
      if (hit && (!best || k.length > norm(best.name).length)) best = n;
    }
    if (best) return best;
  }
  return null;
}

const num = (s) => {
  const m = /-?\d[\d,.]*/.exec(String(s || '').replace(/(\d)[\s'](\d{3})/g, '$1$2'));
  if (!m) return null;
  const v = parseFloat(m[0].replace(/,/g, ''));
  return Number.isFinite(v) ? v : null;
};

// Stats slik spillet skriver dem, med nøkkelen Atlas bruker (samme som src/character.js viser).
const STAT_LABELS = [
  ['Max HP', 'hp'], ['ATK', 'atk'], ['DEF', 'def'], ['Elemental Mastery', 'em'], ['CRIT Rate', 'cr'], ['CRIT DMG', 'cd'],
  ['Energy Recharge', 'er'], ['Healing Bonus', 'heal'], ['Physical DMG Bonus', 'physical'], ['Pyro DMG Bonus', 'pyro'],
  ['Electro DMG Bonus', 'electro'], ['Hydro DMG Bonus', 'hydro'], ['Dendro DMG Bonus', 'dendro'], ['Anemo DMG Bonus', 'anemo'],
  ['Geo DMG Bonus', 'geo'], ['Cryo DMG Bonus', 'cryo'],
];
const FLAT_STATS = new Set(['hp', 'atk', 'def', 'em']);

// Relic- og våpenstats -> spillets FIGHT_PROP-navn, som src/character.js kan vise.
const PROP_LABELS = [
  ['CRIT Rate', 'FIGHT_PROP_CRITICAL'], ['CRIT DMG', 'FIGHT_PROP_CRITICAL_HURT'], ['Energy Recharge', 'FIGHT_PROP_CHARGE_EFFICIENCY'],
  ['Elemental Mastery', 'FIGHT_PROP_ELEMENT_MASTERY'], ['Healing Bonus', 'FIGHT_PROP_HEAL_ADD'], ['Physical DMG Bonus', 'FIGHT_PROP_PHYSICAL_ADD_HURT'],
  ['Pyro DMG Bonus', 'FIGHT_PROP_FIRE_ADD_HURT'], ['Electro DMG Bonus', 'FIGHT_PROP_ELEC_ADD_HURT'], ['Hydro DMG Bonus', 'FIGHT_PROP_WATER_ADD_HURT'],
  ['Dendro DMG Bonus', 'FIGHT_PROP_GRASS_ADD_HURT'], ['Anemo DMG Bonus', 'FIGHT_PROP_WIND_ADD_HURT'], ['Geo DMG Bonus', 'FIGHT_PROP_ROCK_ADD_HURT'],
  ['Cryo DMG Bonus', 'FIGHT_PROP_ICE_ADD_HURT'], ['HP', 'FIGHT_PROP_HP'], ['ATK', 'FIGHT_PROP_ATTACK'], ['DEF', 'FIGHT_PROP_DEFENSE'],
];
const PERCENT_OF = { FIGHT_PROP_HP: 'FIGHT_PROP_HP_PERCENT', FIGHT_PROP_ATTACK: 'FIGHT_PROP_ATTACK_PERCENT', FIGHT_PROP_DEFENSE: 'FIGHT_PROP_DEFENSE_PERCENT' };

// "CRIT Rate+10.5%" / "Energy Recharge 55.1%" / "HP 4,780" -> { prop, value }
function readProp(line) {
  const clean = String(line).replace(/^[\s•·*-]+/, '').trim();
  const m = /^(.*?)[\s+:]*([\d][\d,.\s]*)(%?)\s*$/.exec(clean);
  if (!m) return null;
  const label = m[1].trim();
  for (const [name, prop] of PROP_LABELS) {
    if (norm(label) === norm(name) || (norm(name).length > 4 && similar(label, name))) {
      const value = num(m[2]);
      if (value == null) return null;
      const pct = m[3] === '%';
      return { prop: pct && PERCENT_OF[prop] ? PERCENT_OF[prop] : prop, value };
    }
  }
  return null;
}

const SLOTS = [['Flower of Life', 'flower'], ['Plume of Death', 'plume'], ['Sands of Eon', 'sands'], ['Goblet of Eonothem', 'goblet'], ['Circlet of Logos', 'circlet']];

const RELIC_ICON = { flower: 4, plume: 2, sands: 5, goblet: 1, circlet: 3 };

// OCR leser ofte "11" som "n" og "1" som "l" eller "I" i tall ("Elemental Mastery n9" = 119).
function fixDigits(token) {
  const t = String(token || '');
  if (!/\d/.test(t)) return t;
  return t.replace(/n/g, '11').replace(/[lI|]/g, '1').replace(/[Oo]/g, '0');
}

// Finnes navnet i teksten? Godtar starten av et langt navn som er brutt over flere linjer
// ("Mualani, Going All" / "Out!") og små OCR-feil.
function lineHas(lines, name) {
  const k = norm(name);
  if (k.length < 3) return false;
  return lines.some((line) => {
    const l = norm(line);
    if (l.length < 4) return false;
    return l.includes(k) || (l.length >= 8 && k.startsWith(l)) || similar(line, name);
  });
}

const countNames = (lines, names) => names.filter((n) => lineHas(lines, n)).length;

// Navnet i toppen av skjermen: "> Hydro / Mualani |" -> Mualani.
function readHead(head, characters) {
  const text = String(head || '');
  const after = text.includes('/') ? text.slice(text.indexOf('/') + 1) : text;
  const clean = after.replace(/[^A-Za-z' .-]/g, ' ').trim();
  if (!clean) return null;
  const exact = characters.find((c) => norm(c.name) === norm(clean));
  if (exact) return exact;
  return findName([clean], characters);
}

// Hvilken fane bildet viser, ut fra teksten i panelet til høyre. names: talents og
// constellations til karakteren, så navnene deres kan kjennes igjen.
function detectScreen(text, names = {}) {
  const t = String(text || '');
  const lines = t.split('\n');
  if (/Refinement\s*Rank|Base\s*ATK/i.test(t)) return 'weapon';
  if (SLOTS.some(([s]) => new RegExp(s.replace(/ /g, '\\s*'), 'i').test(t))) return 'artifact';
  if (/Set\s*Bonus|Artifact\s*Details/i.test(t)) return 'sets';
  if ((names.cons || []).length && countNames(lines, names.cons) >= 3) return 'constellation';
  if ((names.talents || []).length && countNames(lines, names.talents) >= 2) return 'talents';
  // Nye karakterer uten talentnavn i dataene ennå: kjennes igjen på teksten nederst i fanen.
  if (!(names.talents || []).length && /Combat\s*Talent/i.test(t)) return 'talents';
  if (/Max\s*HP/i.test(t) && levelOf(t)) return 'attributes';
  if (Object.keys(readStats(t)).length >= 4) return 'attributes';
  // Profile/Details-fanen: bare gjenkjent når en lesbar vennskapsverdi står der. Aldri gjetting.
  if (FRIENDSHIP.test(t)) return 'profile';
  return null;
}

// "Level 90/90" (Attributes) og "Lv. 80/80" (Weapons). OCR leser av og til "/" som "7".
const levelOf = (text) => {
  const m = /(?:Lv\.?|Level)\s*(\d{1,2})\s*7?\s*\/\s*7?\s*(\d{2,3})\b/i.exec(text);
  return m && +m[1] <= +m[2] ? { level: +m[1], max: +m[2] } : null;
};
// Ascension ut fra maks-nivået i "Lv. 80/90": 20 -> 0, 40 -> 1 … 90 -> 6.
const ASC = { 20: 0, 40: 1, 50: 2, 60: 3, 70: 4, 80: 5, 90: 6, 95: 6, 100: 6 };

// "Friendship 9" eller "Companionship 9" (0 til 10). Større tall er OCR-støy og ignoreres.
const FRIENDSHIP = /(?:Friendship|Companionship)\s*(\d{1,2})\b/i;
function readFriendship(text) {
  const f = FRIENDSHIP.exec(String(text || ''));
  return f && +f[1] <= 10 ? +f[1] : null;
}

const LABELS_LONGEST = [...STAT_LABELS].sort((a, b) => b[0].length - a[0].length);

// Stats i Attributes-fanen (og Details): "© Max HP 38,041", "ODEF ~ ' 772", "CRIT Rate 45.2%".
function readStats(text) {
  const stats = {};
  for (const line of String(text).split('\n')) {
    if (/Base\s*ATK|\+\s*\d/i.test(line)) continue; // våpen og artefakt-totaler er ikke karakterens stats
    for (const [label, key] of LABELS_LONGEST) {
      const re = new RegExp(`${label.replace(/ /g, '\\s*')}\\b[^\\d%nlI|]*?([\\dnlI|][\\d,.nlIO|]*)\\s*(%?)\\s*\\S{0,3}\\s*$`, 'i');
      const m = re.exec(line);
      if (!m) continue;
      if (stats[key] == null) {
        const v = num(fixDigits(m[1]));
        if (v != null) stats[key] = FLAT_STATS.has(key) ? Math.round(v) : v;
      }
      break;
    }
  }
  return stats;
}

function parseAttributes(text) {
  const lv = levelOf(text);
  const stats = readStats(text);
  const f = readFriendship(text);
  if (!lv && !Object.keys(stats).length) return null;
  return {
    ...(lv ? { level: lv.level, ascension: ASC[lv.max] ?? null } : {}),
    ...(f != null ? { friendship: f } : {}),
    stats,
  };
}

// Weapons-fanen: navnet står øverst, så "Lv. 80/80", "Refinement Rank 1", "Base ATK 475" og en substat.
function parseWeapon(text, weapons) {
  const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  const w = findName(lines.slice(0, 3), weapons);
  const lv = levelOf(text);
  const r = /Refinement\s*Rank\s*(\d)/i.exec(text);
  let baseAtk = null;
  let sub = null;
  for (const line of lines) {
    const b = /Base\s*ATK\s*[:+]?\s*([\dnlI|][\d,nlIO|]*)/i.exec(line);
    if (b) { baseAtk = num(fixDigits(b[1])); continue; }
    if (!sub) {
      const p = readProp(line);
      if (p && p.prop !== 'FIGHT_PROP_ATTACK') sub = p;
    }
  }
  if (!w) return null;
  return { id: w.id, name: w.name, rarity: w.rarity || null, level: lv?.level ?? null, refinement: r ? +r[1] : null, baseAtk, sub, icon: w.icon || null };
}

function parseArtifact(text, sets) {
  const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  const slotIdx = lines.findIndex((l) => SLOTS.some(([s]) => similar(l, s) || norm(l).includes(norm(s))));
  if (slotIdx < 0) return null;
  const slot = SLOTS.find(([s]) => similar(lines[slotIdx], s) || norm(lines[slotIdx]).includes(norm(s)))[1];
  // Hovedstaten: første stat etter slot-linjen (navn og tall kan stå på hver sin linje).
  let main = null;
  for (let i = slotIdx + 1; i < Math.min(lines.length, slotIdx + 5) && !main; i++) {
    main = readProp(lines[i]) || (lines[i + 1] ? readProp(`${lines[i]} ${lines[i + 1]}`) : null);
  }
  const lvl = /\+\s*(\d{1,2})\b/.exec(lines.slice(slotIdx).find((l) => /^\+\s*\d{1,2}$/.test(l)) || '');
  const subs = [];
  for (const line of lines) {
    if (!/^[•·*-]|\+\s*\d/.test(line) || /^\+\s*\d{1,2}$/.test(line)) continue;
    const p = readProp(line.replace(/\s*\+\s*(?=\d)/, ' '));
    if (p && subs.length < 4 && !(main && p.prop === main.prop && p.value === main.value)) subs.push(p);
  }
  const set = sets.find((s) => lines.some((l) => similar(l.replace(/:$/, ''), s.name) || norm(l).startsWith(norm(s.name))));
  return { slot, set: set ? set.id : null, setName: set ? set.name : null, level: lvl ? +lvl[1] : null, rarity: 5,
    icon: set ? `UI_RelicIcon_${set.id}_${RELIC_ICON[slot]}` : null, main, subs };
}

// Artifacts-oversikten viser bare settene (ikke hver del): "Set Bonus / Obsidian Codex / 2-Piece Set: …".
// Under hvert navn står bonuslinjene: "2-Piece Set:" og, med fire deler, "4-Piece Set:". OCR ødelegger
// ofte linjene ("or 3 e Set: After the", "~ 5 PieceRScidf"), så en linje med "Piece" eller "Set:" teller.
// To ulike sett er alltid 2+2. Ett sett er 4 hvis det står "4-Piece" eller en bonuslinje nummer to under navnet.
const BONUS_LINE = /Piece|\bSet\s*:/i;
const FOUR_PIECE = /4\s*-?\s*Piece/i;

function parseSets(text, sets) {
  const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  const isName = (l, s) => norm(l) === norm(s.name) || (norm(s.name).length >= 8 && similar(l, s.name));
  const found = sets.filter((s) => lines.some((l) => isName(l, s))).slice(0, 2);
  if (!found.length) return null;
  if (found.length === 2) return found.map((s) => ({ id: s.id, pieces: 2 }));
  const s = found[0];
  const at = lines.findIndex((l) => isName(l, s));
  const after = lines.slice(at + 1);
  const four = after.some((l) => FOUR_PIECE.test(l)) || after.filter((l) => BONUS_LINE.test(l)).length >= 2;
  return [{ id: s.id, pieces: four ? 4 : 2 }];
}

const LV = /^\W{0,3}(?:Lv|lv|Iv|LV|w)\s*\.?\s*(\d{1,2})\b/;

// Talentnivåene slik spillet viser dem (med +3 fra constellations inkludert). Ser etter
// "Lv. N" rett under navnet. Uten navn (den lyse varianten mister den gylne teksten) brukes
// de tre første "Lv."-linjene i rekkefølge.
function parseTalents(text, talents) {
  const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  const all = lines.map((l) => LV.exec(l)).filter(Boolean).map((m) => +m[1]);
  // Uten navn (ny karakter) brukes bare Lv.-linjene, og bare når det er nøyaktig tre.
  if (!talents.length) return all.length === 3 ? all : null;
  const out = [];
  talents.forEach((t, i) => {
    const name = typeof t === 'string' ? t : t.name;
    const at = lines.findIndex((l) => lineHas([l], name));
    if (at < 0) return;
    for (const l of lines.slice(at + 1, at + 3)) {
      const m = LV.exec(l);
      if (m) { out[i] = +m[1]; break; }
    }
  });
  if (out.filter(Boolean).length === talents.length) return out;
  if (all.length === 3 && talents.length === 3) return all;
  return out.some(Boolean) ? out : null;
}

const okTalent = (n) => Number.isInteger(n) && n >= 1 && n <= 15;

// Leser hele bildet: hvilken karakter (fra toppen), hvilken fane og hva som står der.
// scan: { head: tekst fra toppen, passes: [tekst fra panelet til høyre, én per variant], cons: tall fra ikonene }
// data: { characters: [{ id, name, enka }], weapons: [{ id, name, rarity, icon }], sets: [{ id, name }],
//         names: { id: { talents: [navn], cons: [navn] } } }
function parseScan(scan, data) {
  const c = readHead(scan.head, data.characters);
  if (!c) return { error: 'Not a character screen' };
  const names = data.names[c.id] || { talents: [], cons: [] };
  const passes = (scan.passes || []).map(String);
  const all = passes.join('\n');
  const screen = detectScreen(all, names);
  if (!screen) return { char: c.id, error: 'Nothing to read on this screen' };
  const first = (fn) => {
    for (const p of passes) {
      const v = fn(p);
      if (v) return v;
    }
    return null;
  };
  let patch = null;
  if (screen === 'attributes') {
    // Den lyse varianten (først) har renest tall; den varme fyller inn det som mangler.
    const parts = passes.map(parseAttributes).filter(Boolean);
    if (parts.length) {
      patch = parts.reduce((a, b) => ({ ...b, ...a, stats: { ...b.stats, ...a.stats } }));
      if (patch.level == null && !Object.keys(patch.stats).length) patch = null;
    }
  } else if (screen === 'profile') {
    const f = first(readFriendship);
    patch = f != null ? { friendship: f } : null;
  } else if (screen === 'weapon') {
    const ws = passes.map((p) => parseWeapon(p, data.weapons)).filter(Boolean);
    if (ws.length) {
      const w = { ...ws[0] };
      for (const x of ws.slice(1)) for (const k of Object.keys(w)) if (w[k] == null) w[k] = x[k];
      if (w.refinement == null) w.refinement = 1;
      // Uten nivå eller Base ATK etter begge variantene er bildet lest for dårlig til å lagres
      // (ellers viser appen "Lv. null" over et våpen som var lest riktig før).
      patch = w.level != null && w.baseAtk != null ? { weapon: w } : null;
    }
  } else if (screen === 'artifact') {
    const r = first((p) => parseArtifact(p, data.sets));
    patch = r && r.main ? { relic: r } : null;
  } else if (screen === 'sets') {
    const s = first((p) => parseSets(p, data.sets));
    patch = s ? { sets: s } : null;
  } else if (screen === 'talents') {
    const parts = passes.map((p) => parseTalents(p, names.talents)).filter(Boolean);
    const t = [0, 1, 2].slice(0, names.talents.length || 3).map((i) => parts.map((x) => x[i]).find(okTalent));
    patch = t.length && t.every(okTalent) ? { talents: t } : null;
  } else if (screen === 'constellation') {
    patch = Number.isInteger(scan.cons) && scan.cons >= 0 && scan.cons <= 6 ? { cons: scan.cons } : null;
  }
  if (!patch) return { screen, char: c.id, error: 'Could not read this screen' };
  return { screen, char: c.id, enka: c.enka, patch };
}

// Hvilke trinn av en karakter som er lest, ut fra den rå skannposten (aldri fra standardverdiene i
// mergeBuilds). Verdier lagt inn for hånd (record.manual) teller som lest; hand lister dem.
const int = Number.isInteger;
function scanCoverage(record) {
  const r = record || {};
  const m = r.manual && typeof r.manual === 'object' ? r.manual : {};
  const own = {
    attributes: r.level != null,
    talents: Array.isArray(r.talents) && r.talents.length === 3,
    cons: int(r.cons),
  };
  const typed = {
    attributes: m.level != null,
    talents: Array.isArray(m.talents) && m.talents.length === 3,
    cons: int(m.cons),
  };
  return {
    attributes: own.attributes || typed.attributes,
    weapon: !!r.weapon,
    artifacts: (Array.isArray(r.relics) && r.relics.length >= 5) || (Array.isArray(r.sets) && r.sets.length > 0),
    talents: own.talents || typed.talents,
    cons: own.cons || typed.cons,
    friendship: int(r.friendship),
    hand: ['attributes', 'talents', 'cons'].filter((k) => typed[k] && !own[k]),
  };
}

const ORDER = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

// Legg en skanning oppå det som er lagret for karakteren. Relics byttes per slot.
function applyScan(record, patch, now) {
  const r = { relics: [], stats: {}, ...(record || {}) };
  if (patch.level != null) r.level = patch.level;
  if (patch.ascension != null) r.ascension = patch.ascension;
  if (patch.stats) r.stats = { ...r.stats, ...patch.stats };
  if (patch.weapon) {
    // Samme våpen som før: hull i skanningen fylles fra det som er lagret. Et nytt våpen uten
    // nivå eller Base ATK lagres ikke, så et halvt lest bilde aldri erstatter et helt.
    const old = r.weapon && r.weapon.id === patch.weapon.id ? r.weapon : null;
    const w = { ...patch.weapon };
    if (old) for (const k of Object.keys(old)) if (w[k] == null) w[k] = old[k];
    if (w.level != null && w.baseAtk != null) r.weapon = w;
  }
  if (patch.relic) r.relics = [...r.relics.filter((x) => x.slot !== patch.relic.slot), patch.relic].sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot));
  if (patch.talents) r.talents = patch.talents;
  if (patch.cons != null) r.cons = patch.cons;
  if (patch.friendship != null) r.friendship = patch.friendship;
  if (patch.sets) r.sets = patch.sets;
  r.updated = now;
  return r;
}

// Kort tekst til varselet etter en skanning: "Raiden Shogun: Flower saved".
function summary(result, name) {
  if (result.error) return result.error;
  const p = result.patch;
  const what = p.relic ? `${p.relic.slot[0].toUpperCase()}${p.relic.slot.slice(1)}` : p.weapon ? 'Weapon' : p.talents ? 'Talents'
    : p.cons != null ? 'Constellations' : p.friendship != null && p.level == null ? 'Friendship' : p.sets ? 'Artifact sets' : 'Level and stats';
  return `${name}: ${what} saved`;
}

// Idé 74: tar usikre verdier ut av en lesing før den lagres. conf: { felt: 0-100 | null } (se scan-confidence.cjs),
// stored: det som er lagret for karakteren. Et felt holdes bare når sikkerheten er under UNSURE og verdien er ulik den lagrede;
// er den lik, ignoreres den usikre lesingen uten videre (verdien er allerede riktig lagret). Våpenfelt sjekkes bare når samme
// våpen allerede er lagret (et halvt lest nytt våpen lagres ikke uansett, se applyScan).
// opts.choice(field, raw) gir { has, value }: et husket valg brukes uten å holde (value null = hold den utenfor).
// opts.alts: { felt: [verdier fra andre OCR-pass] } for alternativene. Gir { patch, held: [{ field, value, raw, conf, options }] }.
function splitUnsure(patch, conf, stored, opts = {}) {
  const C = require('./scan-confidence.cjs');
  const out = { ...patch };
  if (patch.stats) out.stats = { ...patch.stats };
  if (patch.weapon) out.weapon = { ...patch.weapon };
  const have = C.fieldValues(stored);
  const sameWeapon = !!(stored && stored.weapon && patch.weapon && stored.weapon.id === patch.weapon.id);
  const drop = (field) => {
    if (field === 'level') { delete out.level; delete out.ascension; }
    else if (field === 'cons' || field === 'talents') delete out[field];
    else if (field === 'weapon.level') out.weapon.level = null;
    else if (field === 'weapon.refinement') out.weapon.refinement = null;
    else delete out.stats[field.slice(5)];
  };
  const put = (field, v) => {
    if (field === 'level' || field === 'cons' || field === 'talents') out[field] = v;
    else if (field === 'weapon.level') out.weapon.level = v;
    else if (field === 'weapon.refinement') out.weapon.refinement = v;
    else out.stats[field.slice(5)] = v;
  };
  const held = [];
  for (const [field, value] of Object.entries(C.fieldValues(patch))) {
    const c = conf ? conf[field] : null;
    if (!Number.isFinite(c) || c >= C.UNSURE) continue;
    if (field.startsWith('weapon.') && !sameWeapon) continue;
    if (JSON.stringify(value) === JSON.stringify(have[field])) continue;
    const raw = C.rawOf(value);
    const choice = opts.choice ? opts.choice(field, raw) : null;
    if (choice && choice.has) {
      if (choice.value === null) drop(field);
      else put(field, choice.value);
      continue;
    }
    drop(field);
    held.push({ field, value, raw, conf: c, options: C.optionsFor(field, value, (opts.alts && opts.alts[field]) || []) });
  }
  return { patch: out, held };
}

module.exports = { splitUnsure, norm, similar, findName, fixDigits, lineHas, readHead, readProp, readStats, levelOf, detectScreen, parseAttributes, readFriendship, scanCoverage, parseWeapon, parseArtifact, parseSets, parseTalents, parseScan, applyScan, summary, SLOTS };
