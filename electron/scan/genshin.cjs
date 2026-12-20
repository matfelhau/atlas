// Layout for Genshin: alt skanneren vet om dette ene spillet. Regioner, ordene på skjermen, skjermgjenkjenning, tolking
// av OCR-tekst, pikseltelling og lesingene som går uten karakterskjerm (realm, inventar, resin). Delt kode ligger i
// electron/scanner.cjs, scan-parse.cjs og scan-image.cjs og kjenner ikke til noe spill. Bare tekst og piksler inn, data ut
// (test/scan.test.cjs). Skanneren leser aldri minnet eller nettverket.
//
// Fanene som forstås: Attributes (og Details), Weapons, Artifacts (oversikten og én relic om gangen), Talents og
// Constellation. Hver skanning gir en "patch" for én karakter som legges oppå det som er lagret.
const img = require('../scan-image.cjs');
const hud = require('./genshin-hud.cjs');
const ValueHist = require('../valuehist.cjs');
const Parse = require('../scan-parse.cjs');
const { norm, similar, findName, num, fixDigits, lineHas, readLevel } = Parse;
const Conf = require('../scan-confidence.cjs');

const RESIN_REPEAT = 10 * 60 * 1000; // samme resin-verdi sendes på nytt først etter så lang tid (full resin blir stående)
const DOMAIN_TTL = 30 * 60 * 1000; // domenenavnet fra inngangsskjermen huskes så lenge i minnet (idé 123)
const HUD_REST = 60 * 1000; // etter at resin er lagret, leses HUD-en ikke på nytt før det har gått så lang tid (resin øker hvert 8. minutt)

// Områdene som brøkdeler av et 16:9-bilde, målt på Genshin-skjermbilder i 2560x1440.
const REGIONS = {
  head: [0.06, 0, 0.25, 0.08], // "Hydro / Mualani" øverst til venstre
  panel: [0.74, 0.1, 0.985, 0.97], // panelet til høyre med stats, våpen, talents osv.
  // Serenitea Pot (Realm currency). Plasseringen må kontrolleres mot ekte skjermbilder (docs/specs/120.md).
  teapot: [0.55, 0.02, 0.985, 0.2], // "Realm Currency 2140/2400" og "Trust Rank 8"
  shop: [0.1, 0.12, 0.9, 0.95], // realm-butikkens vareliste
  // Bag counts (idea 99). Plasseringen må kontrolleres mot ekte 16:9-skjermbilder av inventaret (docs/specs/99.md).
  bagDetail: [0.7, 0.08, 0.985, 0.3], // navnet på valgt materiale i panelet til høyre
  bagGrid: [0.05, 0.13, 0.66, 0.95], // rutenettet; tallet står under hver rute
  // Endgame result (idea 100). Plasseringen må kontrolleres mot ekte 16:9-skjermbilder av resultatskjermen (docs/specs/100.md).
  endgame: [0.2, 0.1, 0.8, 0.9], // resultatsammendraget midt på skjermen: modusnavn, "12-3" eller "Act 8" og "36/36"
  // Daily commissions and Battle Pass (idea 101). Plasseringen er en gjetning til ekte skjermbilder finnes (docs/specs/101.md, Open questions 1).
  commissions: [0.1, 0.05, 0.45, 0.3], // "Commission 3/4" på kommisjonssiden
  pass: [0.05, 0.05, 0.6, 0.45], // "Battle Pass", nivå og fremgang
  // Artifact inventory and domain rewards (ideas 96 and 123). Må kontrolleres mot ekte 16:9-skjermbilder (docs/specs/96.md).
  invDetail: [0.7, 0.08, 0.985, 0.75], // detaljpanelet til det valgte artefaktet i inventaret
  domainTitle: [0.3, 0.02, 0.7, 0.2], // domenenavnet på inngangsskjermen før runden
  rewards: [0.2, 0.35, 0.8, 0.65], // raden med belønningsfliser etter runden
  // Collections (idea 70): the collection book's home screen with all categories. Not measured yet; check against real 16:9 screenshots (docs/specs/70.md).
  dexHome: [0.05, 0.1, 0.95, 0.95],
  hud: [0.62, 0, 0.99, 0.14], // "Original Resin 143/200" øverst til høyre (Paimon-menyen); ikke målt mot ekte skjermbilder ennå
};

// Midten av de seks constellation-ikonene (høyre side av Constellation-fanen).
const CONS_NODES = [[0.7955, 0.2566], [0.824, 0.3584], [0.843, 0.4619], [0.843, 0.5646], [0.824, 0.6681], [0.7865, 0.7699]];

function consUnlocked(bgra, W, H) {
  const f = img.frame(W, H);
  const r = Math.max(2, Math.round(0.02 * f.h));
  const locked = CONS_NODES.map((p) => {
    const [x, y] = img.at(W, H, p);
    return img.darkShare(bgra, W, H, x, y, r) > 0.2;
  });
  const n = locked.indexOf(true);
  return n < 0 ? 6 : n;
}
// Stats slik spillet skriver dem, med nøkkelen Atlas bruker (samme som src/character.js viser).
const STAT_LIST = [
  ['Max HP', 'hp'], ['ATK', 'atk'], ['DEF', 'def'], ['Elemental Mastery', 'em'], ['CRIT Rate', 'cr'], ['CRIT DMG', 'cd'],
  ['Energy Recharge', 'er'], ['Healing Bonus', 'heal'], ['Physical DMG Bonus', 'physical'], ['Pyro DMG Bonus', 'pyro'],
  ['Electro DMG Bonus', 'electro'], ['Hydro DMG Bonus', 'hydro'], ['Dendro DMG Bonus', 'dendro'], ['Anemo DMG Bonus', 'anemo'],
  ['Geo DMG Bonus', 'geo'], ['Cryo DMG Bonus', 'cryo'],
];
const FLAT_STATS = new Set(['hp', 'atk', 'def', 'em']);
const STAT_LABELS = STAT_LIST.map(([label, key]) => [label, key, FLAT_STATS.has(key)]);

// Relic- og våpenstats -> spillets FIGHT_PROP-navn, som src/character.js kan vise.
const PROP_LABELS = [
  ['CRIT Rate', 'FIGHT_PROP_CRITICAL'], ['CRIT DMG', 'FIGHT_PROP_CRITICAL_HURT'], ['Energy Recharge', 'FIGHT_PROP_CHARGE_EFFICIENCY'],
  ['Elemental Mastery', 'FIGHT_PROP_ELEMENT_MASTERY'], ['Healing Bonus', 'FIGHT_PROP_HEAL_ADD'], ['Physical DMG Bonus', 'FIGHT_PROP_PHYSICAL_ADD_HURT'],
  ['Pyro DMG Bonus', 'FIGHT_PROP_FIRE_ADD_HURT'], ['Electro DMG Bonus', 'FIGHT_PROP_ELEC_ADD_HURT'], ['Hydro DMG Bonus', 'FIGHT_PROP_WATER_ADD_HURT'],
  ['Dendro DMG Bonus', 'FIGHT_PROP_GRASS_ADD_HURT'], ['Anemo DMG Bonus', 'FIGHT_PROP_WIND_ADD_HURT'], ['Geo DMG Bonus', 'FIGHT_PROP_ROCK_ADD_HURT'],
  ['Cryo DMG Bonus', 'FIGHT_PROP_ICE_ADD_HURT'], ['HP', 'FIGHT_PROP_HP'], ['ATK', 'FIGHT_PROP_ATTACK'], ['DEF', 'FIGHT_PROP_DEFENSE'],
];
const PERCENT_OF = { FIGHT_PROP_HP: 'FIGHT_PROP_HP_PERCENT', FIGHT_PROP_ATTACK: 'FIGHT_PROP_ATTACK_PERCENT', FIGHT_PROP_DEFENSE: 'FIGHT_PROP_DEFENSE_PERCENT' };
const PROPS = PROP_LABELS.map(([label, id]) => ({ id, label, percent: PERCENT_OF[id] }));
const readProp = (line) => Parse.readProp(line, PROPS);
const STATS_SKIP = /Base\s*ATK|\+\s*\d/i; // våpen og artefakt-totaler er ikke karakterens stats
const readStats = (text, onNumber) => Parse.readStats(text, STAT_LABELS, STATS_SKIP, { groupedKey: 'hp', onNumber });

const SLOTS = [['Flower of Life', 'flower'], ['Plume of Death', 'plume'], ['Sands of Eon', 'sands'], ['Goblet of Eonothem', 'goblet'], ['Circlet of Logos', 'circlet']];

const RELIC_ICON = { flower: 4, plume: 2, sands: 5, goblet: 1, circlet: 3 };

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


// "Level 90/90" (Attributes) og "Lv. 80/80" (Weapons).
const levelOf = (text) => readLevel(text);
// Ascension ut fra maks-nivået i "Lv. 80/90": 20 -> 0, 40 -> 1 … 90 -> 6.
const ASC = { 20: 0, 40: 1, 50: 2, 60: 3, 70: 4, 80: 5, 90: 6, 95: 6, 100: 6 };

// "Friendship 9" eller "Companionship 9" (0 til 10). Større tall er OCR-støy og ignoreres.
const FRIENDSHIP = /(?:Friendship|Companionship)\s*(\d{1,2})\b/i;
function readFriendship(text) {
  const f = FRIENDSHIP.exec(String(text || ''));
  return f && +f[1] <= 10 ? +f[1] : null;
}


function parseAttributes(text) {
  const lv = levelOf(text);
  let hpSource;
  const stats = readStats(text, (raw, value) => { hpSource = { raw, value }; });
  if (hpSource) Conf.statSources.set(stats, { hp: hpSource });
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

const SLOT_ORDER = SLOTS.map(([, id]) => id);

// Skjermene som har en leser, i rekkefølgen de sjekkes. profile er ikke målt mot skjermbilder av Friendship-fanen ennå.
const SCREENS = ['attributes', 'weapon', 'artifact', 'sets', 'talents', 'constellation', 'profile'];

// Navnet i toppen av skjermen gir karakteren: { id, name, enka } eller null.
function anchor(head, data) {
  const c = readHead(head, data.characters);
  return c ? { id: c.id, name: c.name, enka: c.enka } : null;
}

function detect(text, ctx) {
  const names = ctx.data.names[ctx.char.id] || { talents: [], cons: [] };
  return detectScreen(text, names);
}

// Verdier telt fra piksler: antall opplåste constellations.
function pixels(frame) {
  return { cons: consUnlocked(frame.bgra, frame.width, frame.height) };
}

// Tolker panelet for én skjerm til en patch, eller null. passes: teksten fra hvert OCR-pass, den lyse varianten først.
// ctx: { data, char, pixels }. data: { characters, weapons: [{ id, name, rarity, icon }], sets: [{ id, name }],
// names: { id: { talents: [navn], cons: [navn] } } }
function parse(screen, passes, ctx) {
  const { data } = ctx;
  const names = data.names[ctx.char.id] || { talents: [], cons: [] };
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
      const hpPass = parts.find((p) => p.stats.hp != null);
      if (hpPass) Conf.statSources.set(patch.stats, Conf.statSources.get(hpPass.stats));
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
    patch = Number.isInteger(ctx.pixels.cons) && ctx.pixels.cons >= 0 && ctx.pixels.cons <= 6 ? { cons: ctx.pixels.cons } : null;
  }
  return patch;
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

// Kort tekst til varselet etter en skanning: "Raiden Shogun: Flower saved".
// Kort tekst til varselet etter en skanning: "Raiden Shogun: Flower saved".
function summary(result, name) {
  if (result.error) return result.error;
  const p = result.patch;
  const what = p.relic ? `${p.relic.slot[0].toUpperCase()}${p.relic.slot.slice(1)}` : p.weapon ? 'Weapon' : p.talents ? 'Talents'
    : p.cons != null ? 'Constellations' : p.friendship != null && p.level == null ? 'Friendship' : p.sets ? 'Artifact sets' : 'Level and stats';
  return `${name}: ${what} saved`;
}

// Sjekker verdier lagt inn for hånd. Gir { level?, cons?, talents? }, null når alt er tomt,
// eller false når noe er ugyldig.
function cleanManual(values) {
  if (values == null) return null;
  if (typeof values !== 'object') return false;
  const out = {};
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (values.level != null) {
    if (!int(values.level, 1, 100)) return false;
    out.level = values.level;
  }
  if (values.cons != null) {
    if (!int(values.cons, 0, 6)) return false;
    out.cons = values.cons;
  }
  if (values.talents != null) {
    if (!Array.isArray(values.talents) || values.talents.length !== 3 || !values.talents.every((t) => int(t, 1, 15))) return false;
    out.talents = [...values.talents];
  }
  // Lås (liste med felt) og "Keep mine" (felt -> skannet verdi) hører til feltene som er satt.
  const fields = ['level', 'cons', 'talents'];
  if (values.locked != null) {
    if (!Array.isArray(values.locked) || !values.locked.every((f) => fields.includes(f))) return false;
    const locked = [...new Set(values.locked)].filter((f) => out[f] != null);
    if (locked.length) out.locked = locked;
  }
  if (values.keep != null) {
    const k = values.keep;
    if (typeof k !== 'object' || Array.isArray(k) || !Object.entries(k).every(([f, v]) => fields.includes(f) && Conf.validValue(f, v))) return false;
    const keep = Object.fromEntries(Object.entries(k).filter(([f]) => out[f] != null));
    if (Object.keys(keep).length) out.keep = keep;
  }
  return fields.some((f) => out[f] != null) ? out : null;
}

// Det som er lagt inn for hånd legges øverst, uansett hvor resten kom fra.
function withManual(b, m) {
  if (!m) return b;
  return {
    ...b,
    ...(m.level != null ? { level: m.level, ascension: ascensionFor(m.level, b.ascension) } : {}),
    ...(m.cons != null ? { cons: m.cons } : {}),
    ...(m.talents ? { talents: m.talents } : {}),
    manual: m.at || true,
  };
}

// Ascension kan ikke være lavere enn nivået tillater (nivå 81–90 betyr minst ascension 6 osv.).
const ASC_CAP = [20, 40, 50, 60, 70, 80, 90];
function ascensionFor(level, current = 0) {
  const min = ASC_CAP.findIndex((cap) => level <= cap);
  const need = min < 0 ? 6 : min;
  return Math.max(need, Math.min(current || 0, 6));
}

// Skannede karakterer som builds for karaktersiden, nøklet på spillets karakter-id (feltet
// `enka` i genshin-details.json). base er builds som ligger under (bare demo-builds); skanningen
// og det som er lagt inn for hånd legges oppå, og det som mangler hentes fra base.
function mergeBuilds(base, scans) {
  const out = { ...(base || {}) };
  for (const s of Object.values(scans || {})) {
    if (!s || !s.enka) continue;
    const e = out[s.enka] || {};
    out[s.enka] = {
      id: s.enka,
      level: s.level ?? e.level ?? 1,
      ascension: s.ascension ?? e.ascension ?? 0,
      cons: s.cons ?? e.cons ?? 0,
      friendship: s.friendship ?? e.friendship ?? null,
      skills: e.skills || {},
      extra: e.extra || {},
      ...(s.talents ? { talents: s.talents } : {}),
      weapon: s.weapon || e.weapon || null,
      relics: mergeRelics(e.relics, s.relics),
      ...(s.sets ? { sets: s.sets } : {}),
      stats: { ...(e.stats || {}), ...(s.stats || {}) },
      scanned: ValueHist.readTime(s),
      cover: scanCoverage(s),
    };
    out[s.enka] = withManual(out[s.enka], s.manual);
  }
  return out;
}

function mergeRelics(a = [], b = []) {
  const bySlot = new Map(a.map((r) => [r.slot, r]));
  for (const r of b) bySlot.set(r.slot, r);
  const order = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
  return [...bySlot.values()].sort((x, y) => order.indexOf(x.slot) - order.indexOf(y.slot));
}

// Navnelistene skanneren kjenner igjen, laget fra karakterdataene i src/data.
function namesFrom(characters, details) {
  const chars = characters.filter((c) => !c.name.includes('(') && details.characters[c.id])
    .map((c) => ({ id: c.id, name: c.name, enka: details.characters[c.id].enka || null }));
  return {
    characters: chars,
    weapons: Object.entries(details.weapons).map(([id, w]) => ({ id: +id, name: w.name, rarity: w.rarity, icon: w.icon || null })),
    sets: Object.entries(details.sets).map(([id, s]) => ({ id: +id, name: s.name })),
    materials: Object.entries(details.materials || {}).filter(([id]) => id !== '202').map(([id, m]) => ({ id: String(id), name: m.name })),
    names: Object.fromEntries(Object.entries(details.characters).map(([id, d]) => [id, {
      talents: d.talents.map((t) => t.name),
      cons: d.cons.map((c) => c.name),
    }])),
  };
}

// Verdien i en lesing som tekst for testresultatet.
function show(field, v, data) {
  if (v == null) return '';
  if (field === 'weapon.id') return data.weapons.find((w) => w.id === v)?.name || String(v);
  if (field === 'talents') return v.join(' / ');
  if (field === 'sets') return v.map((x) => `${x.name || data.sets.find((s) => s.id === x.id)?.name || x.id}${x.pieces ? ` ${x.pieces}` : ''}`).join(', ');
  if (field === 'stats') return `${Object.keys(v).length} stats`;
  if (field.startsWith('relic.')) return [v.setName, v.main ? 'main stat' : ''].filter(Boolean).join(', ') || 'artifact';
  return String(v);
}

// --- Lesinger uten karakterskjerm. Hver tar skanneren (area, text, collect, emit, data), bildene fra siste sjekk og tidspunktet. ---

// Er teapot eller realm-butikken åpen? Teksten må også gi tall (parseTeapot/parseShop), ellers skjer ingenting.
async function realm(s, frames, now) {
  for (const frame of frames) {
    for (const key of ['teapot', 'shop']) {
      const a = await s.area(key, frame, now, 'bright', '6');
      if (!a) continue;
      const out = {};
      if (key === 'teapot') {
        const t = hud.parseTeapot(a.text);
        if (t) Object.assign(out, { coins: t.coins, rank: t.rank });
      } else {
        const items = hud.parseShop(a.text);
        if (items.length) out.shop = items;
      }
      if (Object.keys(out).length) s.emit('realm', out, now);
    }
  }
}

// Inventaret (idé 99): navnet i detaljpanelet må være et kjent materiale, så leses tallet under den valgte ruten i rutenettet.
// Ingenting lagres her; handleren bag får { id, count, conf } og gir tilbake hva som skjedde, som føres i skannerloggen.
async function bagOne(s, frame, now) {
  const t0 = Date.now();
  const d = await s.area('bagDetail', frame, now, 'warm', '6');
  if (!d || !s.data.materials?.length) return null;
  const lines = d.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!findName(lines, s.data.materials)) return null;
  const gr = img.rect(frame.width, frame.height, REGIONS.bagGrid);
  const grid = s.crop(frame, gr);
  const cell = img.selectedCell(grid, gr.width, gr.height);
  if (!cell) return null;
  const words = [];
  s.collect = words;
  try {
    await s.text(grid, gr.width, gr.height, 'bright', '6');
  } finally {
    s.collect = null;
  }
  const reading = hud.parseBag(d.text, words, cell, s.data.materials);
  if (!reading) return null;
  const status = s.emit('bag', reading, now) || null;
  if (status) {
    s.onRead?.({
      at: now, char: null, screen: 'bag', status: status === 'held' ? 'unsure' : status, changed: status === 'saved' ? 1 : 0,
      fields: [`bag.${reading.id}`], ms: Date.now() - t0, size: [frame.width, frame.height], error: '',
    });
  }
  return reading;
}

async function bag(s, frames, now) {
  for (const frame of frames) await bagOne(s, frame, now);
}

// Resultatsammendraget etter en Abyss- eller Theater-runde (idé 100): stå-stille-sjekk, så parseEndgame på teksten.
// Ingenting lagres her; handleren endgame får lesingen og gir tilbake hva som skjedde, som føres i skannerloggen. Bare bilder fra spillvinduet leses.
// Spillets config (endgameRead) må finnes, ellers leses ikke skjermen.
async function endgameOne(s, frame, now) {
  const t0 = Date.now();
  const a = await s.area('endgame', frame, now, 'bright', '6');
  if (!a) return null;
  const reading = hud.parseEndgame(a.text, a.words, s.game.endgameRead);
  if (!reading) return null;
  const status = s.emit('endgame', reading, now) || null;
  if (status) {
    s.onRead?.({
      at: now, char: null, screen: 'endgame', status, changed: status === 'saved' ? 1 : 0,
      fields: [reading.stars !== null && 'endgame.stars', reading.depth && 'endgame.depth'].filter(Boolean),
      ms: Date.now() - t0, size: [frame.width, frame.height], error: '',
    });
  }
  return reading;
}

async function endgame(s, frames, now) {
  if (!s.game?.endgameRead) return;
  for (const frame of frames) await endgameOne(s, frame, now);
}

// Kommisjonene og Battle Pass (idé 101): hver skjerm leses én gang per uendret bilde, og bare når teksten har merkelappen fra spillfilen
// (game.daily.<kind>.label). Ingenting lagres her; handleren daily gir tilbake hva som skjedde, som føres i skannerloggen (screen 'daily').
async function daily(s, frames, now) {
  for (const frame of frames) {
    for (const kind of ['commissions', 'pass']) {
      const label = s.game?.daily?.[kind]?.label;
      if (!label) continue;
      const t0 = Date.now();
      const a = await s.area(kind, frame, now, 'bright', '6');
      if (!a) continue;
      const reading = kind === 'commissions' ? hud.parseCommissions(a.text, a.words, label) : hud.parsePass(a.text, a.words, label);
      if (!reading) continue;
      const status = s.emit('daily', kind, reading, now) || null;
      if (status) {
        s.onRead?.({
          at: now, char: null, screen: 'daily', status, changed: status === 'saved' ? 1 : 0,
          fields: [`daily.${kind}`], ms: Date.now() - t0, size: [frame.width, frame.height], error: '',
        });
      }
    }
  }
}

// Artefakt-inventaret (idé 96): detaljpanelet til ett valgt artefakt: samme tekst som karakterskjermen gir, pluss en linje
// "Equipped: {navn}" når en karakter har det på seg. Gir { relic, char } (char er null uten linje, eller når navnet ikke finnes; unknownOwner er true når linjen finnes uten treff),
// eller null når teksten ikke er et artefakt. Ordlyden "Equipped:" må kontrolleres mot ekte skjermbilder.
const EQUIPPED = /^equipped\s*[:\uff1a]\s*(.*)$/i;
function parseInventoryPiece(text, data) {
  const relic = parseArtifact(String(text ?? ''), data?.sets || []);
  if (!relic || !relic.main) return null;
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const eq = lines.map((l) => EQUIPPED.exec(l)).find(Boolean);
  const hit = eq ? findName([eq[1]], data?.characters || []) : null;
  // unknownOwner: an Equipped line whose name did not match. Different from no line at all (confirmed unused).
  return { relic, char: hit ? hit.id : null, unknownOwner: !!eq && !hit };
}

// Går gjennom handleren relic som en lesing på karakterskjermen, så Gear.recordScan oppdaterer både "Just scanned" og listen.
async function inventory(s, frames, now) {
  for (const frame of frames) {
    const t0 = Date.now();
    const a = await s.area('invDetail', frame, now, 'warm', '6');
    if (!a) continue;
    const read = parseInventoryPiece(a.text, s.data);
    if (!read) continue;
    s.emit('inventory', { char: read.char, unknownOwner: read.unknownOwner, patch: { relic: read.relic }, screen: 'inventory' });
    s.onRead?.({
      at: now, char: read.char, screen: 'inventory', status: 'saved', changed: 1, fields: ['relic'],
      ms: Date.now() - t0, size: [frame.width, frame.height], error: '',
    });
  }
}

// Belønningsskjermen etter et domene (idé 123). Domenenavnet leses som tekst fra inngangsskjermen og huskes i 30 minutter;
// selve runden telles på flisefarger (rewardTiles), siden flisene ikke har tekst. Uten fliser skjer ingenting.
async function rewards(s, frames, now) {
  for (const frame of frames) {
    const t0 = Date.now();
    const d = await s.area('domainTitle', frame, now, 'warm', '6');
    const entry = d && hud.parseDomainEntry(d.text);
    if (entry) s.state.domain = { name: entry.name, at: now };
    const rect = img.rect(frame.width, frame.height, REGIONS.rewards);
    const part = s.crop(frame, rect);
    const sig = img.signature(part, rect.width, rect.height);
    const seen = (s.state.rewards = s.state.rewards || {});
    if (!seen.sig || !img.same(sig, seen.sig)) { Object.assign(seen, { sig, read: false }); continue; }
    if (seen.read) continue;
    seen.read = true;
    const tiles = img.rewardTiles(part, rect.width, rect.height);
    if (!tiles) continue;
    const dom = s.state.domain;
    const fresh = dom && now - dom.at >= 0 && now - dom.at <= DOMAIN_TTL;
    s.emit('run', { at: now, domain: fresh ? dom.name : null, ...tiles }, now);
    s.onRead?.({
      at: now, char: null, screen: 'rewards', status: 'saved', changed: 1, fields: ['domain.run'],
      ms: Date.now() - t0, size: [frame.width, frame.height], error: '',
    });
  }
}

// Se etter resin-tallet. Samme verdi må leses to sjekker på rad før den lagres,
// og en verdi som allerede er sendt sendes ikke igjen før det har gått ti minutter.
async function resin(s, frames, now) {
  const h = (s.state.hud = s.state.hud || { pending: null, sent: null });
  // Nettopp lagret: ingen grunn til å kjøre OCR på HUD-en hver sjekk det neste minuttet.
  if (h.sent && h.pending === null && now - h.sent.at >= 0 && now - h.sent.at < HUD_REST) return;
  for (const frame of frames) {
    const r = img.rect(frame.width, frame.height, REGIONS.hud);
    const { resin: found } = hud.parseHud(await s.text(s.crop(frame, r), r.width, r.height, 'bright', '6'));
    if (!found) continue;
    if (h.pending !== found.value) { h.pending = found.value; return; }
    if (h.sent && h.sent.value === found.value && now - h.sent.at < RESIN_REPEAT) return;
    h.sent = { value: found.value, at: now };
    h.pending = null;
    s.emit('resin', found.value, now);
    return;
  }
  h.pending = null;
}

module.exports = {
  id: 'genshin',
  measured: { size: [2560, 1440], version: null, date: null },
  // Leserne som er slått på. artifact (ingen skjermbilde-fixture for én enkelt del), profile, realm, bag, endgame og resin er ikke målt mot skjermbilder ennå (se unmeasured).
  confirmed: ['attributes', 'weapon', 'sets', 'talents', 'constellation'],
  unmeasured: ['artifact', 'profile', 'realm', 'bag', 'endgame', 'daily', 'resin', 'inventory', 'rewards'],
  fixture: 'scan-mualani.json',
  regions: REGIONS,
  ocr: { head: ['warm', '6'], panel: [['bright', '6'], ['warm', '3']] },
  screens: SCREENS,
  sink: 'record',
  slots: SLOT_ORDER,
  WORDS: [],
  anchor,
  detect,
  parse,
  pixels,
  idle: [
    { id: 'realm', handler: 'realm', run: realm },
    { id: 'bag', handler: 'bag', run: bag },
    { id: 'endgame', handler: 'endgame', run: endgame },
    { id: 'daily', handler: 'daily', run: daily },
    { id: 'inventory', handler: 'inventory', run: inventory },
    { id: 'rewards', handler: 'run', run: rewards },
    { id: 'resin', handler: 'resin', run: resin },
  ],
  summary,
  show,
  cleanManual,
  ascensionFor,
  REGIONS,
  CONS_NODES,
  HUD_REST,
  DOMAIN_TTL,
  parseInventoryPiece,
  STAT_LABELS,
  PROP_LABELS,
  SLOTS,
  readHead,
  readStats,
  readProp,
  detectScreen,
  levelOf,
  parseAttributes,
  readFriendship,
  parseWeapon,
  parseArtifact,
  parseSets,
  parseTalents,
  consUnlocked,
  scanCoverage,
  namesFrom,
  mergeBuilds,
  applyScan: (record, patch, now) => Parse.applyScan(record, patch, now, SLOT_ORDER),
};
