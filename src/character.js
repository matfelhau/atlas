// Ren logikk for karaktersiden (testes i test/character.test.mjs): talentnivåer, relic-verdier,
// tallformat og hvor mye materialer som gjenstår. Dataene kommer fra genshin-details.json
// (fast) og Enka-builden (per spiller, se electron/enka.cjs).

import { ago } from './time.js';

export const ENKA_UI = 'https://enka.network/ui/';
export const enkaIcon = (name) => (name ? `${ENKA_UI}${name}.png` : null);

// Fanene på karaktersiden, i rekkefølge.
export const CHAR_TABS = [['build', 'Build'], ['talents', 'Talents'], ['constellations', 'Constellations'], ['materials', 'Materials'], ['about', 'About']];
export const charTab = (t) => (CHAR_TABS.some(([k]) => k === t) ? t : 'build');

const PAIMON = 'https://raw.githubusercontent.com/MadeBaruna/paimon-moe/main/static/images';
const paimonId = (c) => (c?.id && c.id !== 'traveler' ? c.id.replace(/-/g, '_') : null);

// Bilder i prioritert rekkefølge: høy figur fra paimon.moe, så Enka sin gacha-splash, så portrettet.
export function artSources(c, details) {
  const out = [];
  if (paimonId(c)) out.push(`${PAIMON}/characters/full/${paimonId(c)}.png`);
  if (details?.splash) out.push(enkaIcon(details.splash));
  if (c) out.push(c.icon || c.remote);
  return out.filter(Boolean);
}

// Stjernebildet til karakteren (samme tegning som i Constellation-fanen i spillet).
export function consArtSources(details) {
  const n = details?.consArt;
  return n ? [enkaIcon(n), `https://gi.yatta.moe/assets/UI/${n}.png`] : [];
}

// Ikonet til constellation nr. i (0–5): paimon.moe på GitHub først, så Enka.
export function consIconSources(c, details, i) {
  const id = paimonId(c);
  return [id && `${PAIMON}/skills/${id}/constellation_${i + 1}.png`, enkaIcon(details?.cons?.[i]?.icon)].filter(Boolean);
}

// Hvor de seks ikonene står i stjernehimmelen, i prosent av flaten: en bue på høyre side, som i
// spillet (målt på et skjermbilde i 2560x1440 og skalert til flaten).
export const CONS_ARC = [[60, 12], [69, 27], [74, 42], [74, 57], [69, 72], [60, 87]];

// Hvilken constellation som vises først: den neste som mangler, ellers C1.
// Buen som går gjennom de seks ikonene (som stripen i spillet), som en jevn SVG-sti i et 0–100-rutenett.
// Catmull-Rom gjennom punktene, med et ekstra stykke i hver ende så linjen fortsetter forbi C1 og C6.
export function consArcPath(points = CONS_ARC) {
  if (points.length < 2) return '';
  const ext = (a, b) => [2 * a[0] - b[0], 2 * a[1] - b[1]];
  const p = [ext(points[0], points[1]), ...points, ext(points[points.length - 1], points[points.length - 2])];
  const r = (v) => Math.round(v * 100) / 100;
  let d = `M${r(p[0][0])} ${r(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += ` C${r(b[0] + (c[0] - a[0]) / 6)} ${r(b[1] + (c[1] - a[1]) / 6)} ${r(c[0] - (e[0] - b[0]) / 6)} ${r(c[1] - (e[1] - b[1]) / 6)} ${r(c[0])} ${r(c[1])}`;
  }
  return d;
}
export const firstCons = (have) => (have > 0 && have < 6 ? have : 0);

// Navn på stats slik de vises i spillmiljøet.
const PROPS = {
  FIGHT_PROP_HP: ['HP', false], FIGHT_PROP_HP_PERCENT: ['HP', true],
  FIGHT_PROP_ATTACK: ['ATK', false], FIGHT_PROP_ATTACK_PERCENT: ['ATK', true],
  FIGHT_PROP_DEFENSE: ['DEF', false], FIGHT_PROP_DEFENSE_PERCENT: ['DEF', true],
  FIGHT_PROP_CRITICAL: ['CRIT Rate', true], FIGHT_PROP_CRITICAL_HURT: ['CRIT DMG', true],
  FIGHT_PROP_CHARGE_EFFICIENCY: ['ER', true], FIGHT_PROP_ELEMENT_MASTERY: ['EM', false],
  FIGHT_PROP_HEAL_ADD: ['Healing', true], FIGHT_PROP_PHYSICAL_ADD_HURT: ['Physical DMG', true],
  FIGHT_PROP_FIRE_ADD_HURT: ['Pyro DMG', true], FIGHT_PROP_ELEC_ADD_HURT: ['Electro DMG', true],
  FIGHT_PROP_WATER_ADD_HURT: ['Hydro DMG', true], FIGHT_PROP_WIND_ADD_HURT: ['Anemo DMG', true],
  FIGHT_PROP_ICE_ADD_HURT: ['Cryo DMG', true], FIGHT_PROP_ROCK_ADD_HURT: ['Geo DMG', true],
  FIGHT_PROP_GRASS_ADD_HURT: ['Dendro DMG', true],
};
export const propName = (prop) => PROPS[prop]?.[0] || 'Unknown';

// Hovedstatene som avgjør en build: sands, goblet og circlet. HP%/ATK%/DEF% får % så de ikke forveksles med flate tall.
export const MAIN_SLOTS = [['sands', 'Sands'], ['goblet', 'Goblet'], ['circlet', 'Circlet']];
const FLAT_TOO = ['FIGHT_PROP_HP_PERCENT', 'FIGHT_PROP_ATTACK_PERCENT', 'FIGHT_PROP_DEFENSE_PERCENT'];
export function mainStats(relics) {
  return MAIN_SLOTS.map(([slot, label]) => {
    const r = (relics || []).find((x) => x.slot === slot);
    const prop = r?.main?.prop;
    const stat = !prop ? '–' : FLAT_TOO.includes(prop) ? `${propName(prop)}%` : propName(prop);
    return { slot, label, stat, icon: r?.icon || null };
  });
}
export const isPercent = (prop) => !!PROPS[prop]?.[1];
export const isCrit = (prop) => prop === 'FIGHT_PROP_CRITICAL' || prop === 'FIGHT_PROP_CRITICAL_HURT';

export const thousands = (v) => Math.round(v).toLocaleString('en-US');
export const formatProp = (prop, value) => (isPercent(prop) ? `${(+value).toFixed(1)}%` : thousands(value));

// Crit value = 2 × CRIT Rate + CRIT DMG fra substats (hovedstat teller ikke).
export function critValue(relic) {
  let cv = 0;
  for (const s of relic?.subs || []) {
    if (s.prop === 'FIGHT_PROP_CRITICAL') cv += 2 * s.value;
    else if (s.prop === 'FIGHT_PROP_CRITICAL_HURT') cv += s.value;
  }
  return Math.round(cv * 10) / 10;
}
export const totalCrit = (relics) => Math.round((relics || []).reduce((s, r) => s + critValue(r), 0) * 10) / 10;

// Settbonus: sett med minst 2 deler, flest først.
// scanned: [{ id, pieces }] lest fra Artifacts-oversikten i spillet (uten de enkelte delene).
// Brukes når relics ikke gir noe sett med minst 2 deler, så én skannet del ikke skjuler oversikten.
export function setBonuses(relics, sets = {}, scanned = null) {
  let count = {};
  for (const r of relics || []) if (r.set) count[r.set] = (count[r.set] || 0) + 1;
  if (!Object.values(count).some((n) => n >= 2) && scanned?.length) {
    count = {};
    for (const s of scanned) if (s?.id && s.pieces >= 2) count[s.id] = Math.max(count[s.id] || 0, s.pieces);
  }
  return Object.entries(count).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1])
    .map(([id, n]) => ({ id: +id, pieces: n >= 4 ? 4 : 2, name: sets[id]?.name || 'Unknown set', two: sets[id]?.two || null, four: n >= 4 ? sets[id]?.four || null : null }));
}

// Talentet som C3 eller C5 gir +3 på ("Increases the Level of Surfshark Wavebreaker by 3").
function boosted(details, cons, name) {
  return [2, 4].filter((i) => cons > i && name && String(details?.cons?.[i]?.desc || '').includes(name)).length * 3;
}

// Normal, skill, burst: grunnnivå fra Enka pluss ekstra nivåer fra constellations. Skannede
// nivåer (build.talents) er slik spillet viser dem, med +3 inkludert, så grunnnivået regnes ut.
export function talentLevels(build, details) {
  if (Array.isArray(build?.talents)) {
    return [0, 1, 2].map((i) => {
      const level = build.talents[i] || 0;
      const extra = level ? Math.min(level - 1, boosted(details, build.cons || 0, details?.talents?.[i]?.name)) : 0;
      return { base: level - extra, extra, level };
    });
  }
  const order = details?.skillOrder || [];
  return [0, 1, 2].map((i) => {
    const id = order[i];
    const base = build?.skills?.[id] || 0;
    const group = details?.proud?.[id];
    const extra = group != null ? build?.extra?.[group] || 0 : 0;
    return { base, extra, level: base + extra };
  });
}

// "1-Hit DMG|{param1:F1P}" + verdier -> ['1-Hit DMG', '72.8%'] på et gitt nivå (1-basert).
export function formatAttr(label, params, level) {
  const [name, tpl = ''] = String(label).split('|');
  const value = tpl.replace(/\{(param\d+):(\w+)\}/g, (_, key, f) => {
    const list = params?.[key];
    const raw = Array.isArray(list) ? list[Math.min(level, list.length) - 1] : list;
    if (raw == null) return '?';
    const d = +(/F(\d)/.exec(f)?.[1] ?? 0);
    if (f === 'I') return String(Math.round(raw));
    return f.endsWith('P') ? `${(raw * 100).toFixed(d)}%` : (+raw).toFixed(d);
  });
  return [name, value];
}

// Legg sammen materiallister ([[id, antall], ...]) og behold rekkefølgen de først dukker opp i.
function add(into, list) {
  for (const [id, n] of list || []) into.set(id, (into.get(id) || 0) + n);
  return into;
}

// Materialer for å ta talentene fra nåværende grunnnivå til `to` (lvl2 = fra 1 til 2).
export function talentCost(costs, levels, to = 10) {
  const sum = new Map();
  for (const from of levels) for (let l = Math.max(1, from) + 1; l <= to; l++) add(sum, costs?.[`lvl${l}`]);
  return [...sum];
}

// Materialer for resten av ascension (0–6).
export function ascensionCost(costs, ascension = 0) {
  const sum = new Map();
  for (let a = Math.max(0, ascension) + 1; a <= 6; a++) add(sum, costs?.[`ascend${a}`]);
  return [...sum];
}

// Mora først, så resten i samme rekkefølge.
export const MORA = 202;
export const moraFirst = (list) => [...list.filter(([id]) => id === MORA), ...list.filter(([id]) => id !== MORA)];

// "Wednesday, Saturday, Sunday" -> "Wed · Sat · Sun". Alle dager: "Any day".
export function farmDays(days) {
  if (!days?.length) return null;
  if (days.length >= 7) return 'Any day';
  return days.map((d) => d.slice(0, 3)).join(' · ');
}

// Elementskaden som passer karakteren, for stats-oversikten.
const ELEMENT_STAT = { Pyro: 'pyro', Hydro: 'hydro', Anemo: 'anemo', Electro: 'electro', Dendro: 'dendro', Cryo: 'cryo', Geo: 'geo' };
export function statList(stats, element) {
  if (!stats) return [];
  const key = ELEMENT_STAT[element];
  // Stats som ikke er lest (en skannet karakter har bare det skjermen viste) vises som –.
  const pct = (v) => (v == null ? '–' : `${(+v || 0).toFixed(1)}%`);
  const flat = (v) => (v == null ? '–' : thousands(v));
  return [
    ['Max HP', flat(stats.hp)], ['ATK', flat(stats.atk)], ['DEF', flat(stats.def)], ['Elemental Mastery', flat(stats.em)],
    ['CRIT Rate', pct(stats.cr)], ['CRIT DMG', pct(stats.cd)], ['Energy Recharge', pct(stats.er)],
    key ? [`${element} DMG`, pct(stats[key])] : ['Physical DMG', pct(stats.physical)],
  ];
}

// Builden til en karakter, ut fra Enka-id-en i genshin-details.json.
export function buildFor(builds, details) {
  if (!details?.enka || !builds?.chars) return null;
  for (const id of [details.enka, ...(details.alt || [])]) if (builds.chars[id]) return builds.chars[id];
  return null;
}

// Tekst fra UID-feltet -> UID som kan lagres ('' = fjern), eller null hvis den ikke er gyldig.
export function cleanUid(text) {
  const t = String(text ?? '').replace(/\s/g, '');
  if (!t) return '';
  return /^\d{9,10}$/.test(t) ? t : null;
}

// Tekst når karakteren ikke har en build: viser den faktiske grunnen (ingen UID, henter, feil fra
// Enka, eller at karakteren ikke er i showcase), så feil ikke skjules bak et generelt råd.
// scannerOn: om "Read character screens" er på; ellers pekes det ikke til skanneren.
export function emptyBuild(builds, scannerOn = false) {
  if (!builds?.uid) return ['No build yet', scannerOn ? SCAN_HINT : NO_SOURCE_HINT];
  if (builds.busy) return ['Syncing with Enka…', 'This takes a few seconds.'];
  if (builds.error) return [builds.error, SHOWCASE_HINT];
  if (!builds.updated) return ['Not synced yet', 'Press Refresh to load your showcase from Enka.'];
  return ['Not in your showcase', scannerOn ? `${SCAN_HINT} ${SHOWCASE_SHORT}` : SHOWCASE_HINT];
}
export const SCAN_HINT = 'Open this character in Genshin while Atlas is running. Attributes, Weapons, Talents and Constellation are read from your screen.';
export const NO_SOURCE_HINT = 'Turn on Read character screens in Settings, or add your UID to load your showcase from Enka.';
export const SHOWCASE_SHORT = 'Or put the character in your Character Showcase and press Refresh.';
export const SHOWCASE_HINT = 'In Genshin, open your profile, put the character in your Character Showcase and turn on Show Character Details. Then press Refresh.';

// Teksten under "Read character screens" i innstillingene. scan: { count, last: { at, text } }.
export function scanText(on, scan) {
  if (!on) return 'Off. Turn on to read level, weapon, talents and constellations from the character screens in Genshin.';
  const base = 'While Genshin is open, the character screens you open are read automatically. Only what is on screen is read, and no images are saved.';
  if (!scan?.count) return base;
  const last = scan.last ? ` Last: ${scan.last.text}, ${ago(scan.last.at).toLowerCase()}.` : '';
  return `${base} ${scan.count} ${scan.count === 1 ? 'character' : 'characters'} scanned.${last}`;
}

// Feltene i "Edit"-skjemaet på karaktersiden -> verdier som kan lagres for hånd. Tomme felt
// betyr "ikke satt". Gir { values } eller { error } med en kort tekst.
export const MANUAL_FIELDS = [['level', 'Level', 1, 100], ['cons', 'Constellation', 0, 6], ['t0', 'Normal', 1, 15], ['t1', 'Skill', 1, 15], ['t2', 'Burst', 1, 15]];
export function manualValues(form) {
  const v = {};
  for (const [key, label, lo, hi] of MANUAL_FIELDS) {
    const raw = String(form?.[key] ?? '').trim();
    if (!raw) { v[key] = null; continue; }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < lo || n > hi) return { error: `${label} must be ${lo}–${hi}` };
    v[key] = n;
  }
  const t = [v.t0, v.t1, v.t2];
  if (t.some((x) => x != null) && t.some((x) => x == null)) return { error: 'Fill in all three talents' };
  return { values: { level: v.level, cons: v.cons, talents: t[0] == null ? null : t } };
}

// Startverdiene i skjemaet: det som vises nå (talents slik spillet viser dem).
export function manualForm(build, levels) {
  if (!build) return { level: '', cons: '', t0: '', t1: '', t2: '' };
  const t = (i) => (levels?.[i]?.level ? String(levels[i].level) : '');
  return { level: String(build.level ?? ''), cons: String(build.cons ?? ''), t0: t(0), t1: t(1), t2: t(2) };
}

// Karakterbytteren øverst på karaktersiden: dine karakterer (i samme rekkefølge som listen), eller alle
// når du står på en du ikke har eller har færre enn to.
export function switchList(all, owned, currentId) {
  const have = new Set(owned || []);
  const mine = (all || []).filter((c) => have.has(c.id));
  return mine.length > 1 && have.has(currentId) ? mine : all || [];
}

// Forrige og neste i listen, rundt i ring. null når listen ikke har karakteren eller bare har én.
export function neighbours(list, id) {
  const i = (list || []).findIndex((c) => c.id === id);
  if (i < 0 || list.length < 2) return { prev: null, next: null };
  return { prev: list[(i - 1 + list.length) % list.length], next: list[(i + 1) % list.length] };
}

// Lenke til en karakter på samme fane som nå (Build har ingen egen del i adressen).
export const charHref = (gameId, id, tab = 'build') => `#/game/${gameId}/characters/${encodeURIComponent(id)}${tab && tab !== 'build' ? `/${tab}` : ''}`;

// Piltastene bytter karakter, men ikke når du skriver i et felt eller har Edit-skjemaet åpent
// (da ville det du har skrevet forsvinne).
export function switchKey(e, editing = false) {
  if (editing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return 0;
  const t = e.target?.tagName;
  if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || e.target?.isContentEditable) return 0;
  return e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
}

// Nyere figurer i genshin-db har **uthevet** tekst i beskrivelsene. Deler teksten i biter
// så siden kan vise uthevingen som fet skrift i stedet for stjernene.
export function boldParts(text) {
  const out = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0, m;
  while ((m = re.exec(text || ''))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), bold: false });
    out.push({ text: m[1], bold: true });
    last = re.lastIndex;
  }
  if (last < (text || '').length) out.push({ text: text.slice(last), bold: false });
  return out;
}
